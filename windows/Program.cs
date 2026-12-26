using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Hexstead")]
[assembly: AssemblyProduct("Hexstead")]
[assembly: AssemblyVersion("1.0.0.0")]

// Hexstead: a small native window around the bundled game. The network is used only for games with friends (app/net.js).
// Windows counterpart of mac/main.swift. Built by build.ps1 with the C# 5 compiler that is part of Windows,
// so newer language features ($"", ?., out var) do not work here.
static class Program
{
    static readonly Dictionary<string, Assembly> loaded = new Dictionary<string, Assembly>();

    [STAThread]
    static void Main()
    {
        // The WebView2 libraries are embedded, so that Hexstead.exe is a single file. App must not be touched before this.
        AppDomain.CurrentDomain.AssemblyResolve += (s, e) =>
        {
            string name = new AssemblyName(e.Name).Name + ".dll";
            Assembly a;
            if (loaded.TryGetValue(name, out a)) return a;
            byte[] b = Resource(name);
            return b == null ? null : loaded[name] = Assembly.Load(b);
        };
        // Two windows would overwrite each other's progress: a second start shows the first window instead.
        using (var mutex = new Mutex(false, @"Local\Hexstead"))
        {
            for (int i = 0; !Take(mutex); i++) if (ShowOther() || i > 50) return;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Run();
            mutex.ReleaseMutex();
        }
    }
    static void Run() { Application.Run(new App()); }

    static bool Take(Mutex m) { try { return m.WaitOne(100); } catch (AbandonedMutexException) { return true; } }

    static bool ShowOther()
    {
        var me = Process.GetCurrentProcess();
        foreach (var p in Process.GetProcessesByName(me.ProcessName))
        {
            if (p.Id == me.Id || p.SessionId != me.SessionId || p.MainWindowHandle == IntPtr.Zero) continue;
            if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9);
            return SetForegroundWindow(p.MainWindowHandle);
        }
        return false; // still starting or just closing
    }

    public static byte[] Resource(string name)
    {
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        {
            if (s == null) return null;
            using (var m = new MemoryStream()) { s.CopyTo(m); return m.ToArray(); }
        }
    }

    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
}

sealed class App : Form
{
    const string Host = "hexstead.invalid"; // reserved name that never exists on the internet; answered from the exe
    static readonly string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Hexstead");
    static readonly string Local = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Hexstead");
    static readonly string SaveFile = Path.Combine(Folder, "save.json"), PlaceFile = Path.Combine(Local, "window.txt");
    static readonly Encoding Utf8 = new UTF8Encoding(false);

    // Gives the page the same interface as the Mac app. Messages arrive in Received().
    const string Bridge = @"window.webkit = { messageHandlers: {
        save: { postMessage: t => chrome.webview.postMessage('save\n' + t) },
        exportFile: { postMessage: f => chrome.webview.postMessage('export\n' + f.name + '\n' + f.text) } } };";

    readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill, AllowExternalDrop = false };
    bool closing, done, warned;

    public App()
    {
        Text = "Hexstead";
        AutoScaleMode = AutoScaleMode.None;
        BackColor = Color.FromArgb(0xB1, 0xCF, 0xD7);
        using (var s = new MemoryStream(Program.Resource("hexstead.ico"))) Icon = new Icon(s);
        StartPosition = FormStartPosition.Manual;
        Controls.Add(web);
    }

    protected override void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        Place();
        Start();
    }

    async void Start()
    {
        try
        {
            Directory.CreateDirectory(Folder);
            Directory.CreateDirectory(Local);
            string save = ReadSave();

            string version = typeof(CoreWebView2).Assembly.GetName().Version.ToString();
            string lib = Path.Combine(Local, "lib-" + version), dll = Path.Combine(lib, "WebView2Loader.dll");
            byte[] loader = Program.Resource("WebView2Loader.dll");
            if (!File.Exists(dll) || !File.ReadAllBytes(dll).SequenceEqual(loader)) { Directory.CreateDirectory(lib); File.WriteAllBytes(dll, loader); }
            CoreWebView2Environment.SetLoaderDllFolderPath(lib);

            // No background traffic, and no name can be looked up except the two address helpers of app/net.js, which are asked only when
            // the player wants it, and the friends server of app/hub.js (always a workers.dev name), if one was entered. Games with friends link the computers directly: their invites need the real address of this
            // computer, which the web view would otherwise replace by a made-up name. (WebRTC looks names up with a dot at the end, hence the dots.)
            var options = new CoreWebView2EnvironmentOptions("--host-resolver-rules=\"MAP * ~NOTFOUND , EXCLUDE stun.l.google.com. , EXCLUDE stun.cloudflare.com. , EXCLUDE *.workers.dev\" --disable-features=WebRtcHideLocalIpsWithMdns --disable-background-networking --disable-component-update --disable-domain-reliability --no-pings "
                + Environment.GetEnvironmentVariable("HEXSTEAD_BROWSER_ARGS")); // for tools/test-windows.js
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Local, "WebView2"), options);
            await web.EnsureCoreWebView2Async(env);

            var core = web.CoreWebView2;
            var set = core.Settings;
            set.AreDevToolsEnabled = set.AreDefaultContextMenusEnabled = set.IsStatusBarEnabled = set.IsZoomControlEnabled = false;
            set.AreBrowserAcceleratorKeysEnabled = false; // no F5: a reload would bring back the save from the start of the session
            set.IsGeneralAutofillEnabled = set.IsPasswordAutosaveEnabled = set.IsReputationCheckingRequired = false;

            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += (s, a) => a.Response = Answer(env, new Uri(a.Request.Uri));
            core.NavigationStarting += (s, a) => a.Cancel = new Uri(a.Uri).Host != Host; // stay offline
            core.PermissionRequested += (s, a) => a.State = a.PermissionKind == CoreWebView2PermissionKind.ClipboardRead // "Paste" for invites
                ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
            core.NewWindowRequested += (s, a) => a.Handled = true;
            core.WebMessageReceived += Received;
            core.NavigationCompleted += (s, a) => web.Focus();

            string js = Bridge;
            if (save != null) js += "window.__SAVE__ = new TextDecoder().decode(Uint8Array.from(atob('" + Convert.ToBase64String(Utf8.GetBytes(save)) + "'), c => c.charCodeAt(0)));";
            await core.AddScriptToExecuteOnDocumentCreatedAsync(js);
            core.Navigate("https://" + Host + "/index.html");
        }
        catch (WebView2RuntimeNotFoundException)
        {
            Fail("Hexstead needs the Microsoft Edge WebView2 Runtime. It is part of Windows 11 and of up-to-date Windows 10, but missing here.\n\nInstall the \"Evergreen Bootstrapper\" from\nhttps://developer.microsoft.com/microsoft-edge/webview2/\nand start Hexstead again.");
        }
        catch (Exception x) { Fail("Hexstead could not start.\n\n" + x.Message); }
    }
    void Fail(string text)
    {
        if (IsDisposed) return; // closed while starting
        MessageBox.Show(this, text, "Hexstead", MessageBoxButtons.OK, MessageBoxIcon.Error);
        done = true; Close();
    }

    // The files of app/ are embedded as "app/<name>". Everything else does not exist.
    static CoreWebView2WebResourceResponse Answer(CoreWebView2Environment env, Uri u)
    {
        byte[] b = u.Host == Host ? Program.Resource("app" + u.AbsolutePath) : null;
        if (b == null) return env.CreateWebResourceResponse(null, 404, "Not Found", "");
        string ext = Path.GetExtension(u.AbsolutePath), type = ext == ".js" ? "text/javascript" : ext == ".css" ? "text/css" : "text/html";
        return env.CreateWebResourceResponse(new MemoryStream(b), 200, "OK", "Content-Type: " + type + "; charset=utf-8\r\nCache-Control: no-store");
    }

    /* ---------- progress and files ---------- */
    static string ReadSave()
    {
        if (!File.Exists(SaveFile)) return null;
        string text = File.ReadAllText(SaveFile); // if this fails, do not start: the game would overwrite the file
        try
        {
            if (new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 1000 }.DeserializeObject(text) != null) return text;
        }
        catch (ArgumentException) { }
        catch (InvalidOperationException) { }
        // keep an unreadable save instead of overwriting it
        File.Move(SaveFile, Path.Combine(Folder, "save-damaged-" + DateTime.UtcNow.ToString("yyyyMMdd-HHmmss-fff") + ".json"));
        return null;
    }

    // Writes next to the target first, so that a crash never leaves half a file.
    static void Write(string file, string text)
    {
        string tmp = file + ".tmp";
        File.WriteAllText(tmp, text, Utf8);
        try { if (File.Exists(file)) File.Replace(tmp, file, null); else File.Move(tmp, file); }
        catch (IOException) { File.Copy(tmp, file, true); File.Delete(tmp); } // e.g. a virus scanner or a network drive
    }

    void Received(object sender, CoreWebView2WebMessageReceivedEventArgs a)
    {
        string m = a.TryGetWebMessageAsString();
        int i = m.IndexOf('\n');
        string kind = i < 0 ? m : m.Substring(0, i), body = m.Substring(i + 1);
        if (kind == "save")
        {
            try { Write(SaveFile, body); }
            catch (Exception x)
            {
                if (warned) return;
                warned = true;
                Later(() => MessageBox.Show(this, "Your progress could not be saved.\n\n" + x.Message, "Hexstead", MessageBoxButtons.OK, MessageBoxIcon.Warning));
            }
        }
        else if (kind == "export") { int j = body.IndexOf('\n'); Later(() => Export(body.Substring(0, j), body.Substring(j + 1))); }
        else if (kind == "closed") { done = true; Later(Close); }
    }
    // Dialogs and closing must not run inside a WebView2 event.
    void Later(Action f) { BeginInvoke(f); }

    void Export(string name, string text)
    {
        using (var d = new SaveFileDialog { FileName = name, DefaultExt = "json", Filter = "JSON (*.json)|*.json|*.*|*.*" })
        {
            if (d.ShowDialog(this) != DialogResult.OK) return;
            bool ok = true;
            try { Write(d.FileName, text); } catch (Exception) { ok = false; }
            web.CoreWebView2.ExecuteScriptAsync("hexsteadExported(" + (ok ? "true" : "false") + ")");
        }
    }
    // Import needs no code: the page's <input type="file"> opens the Windows dialog.

    /* ---------- window ---------- */
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        if (!done && web.CoreWebView2 != null)
        {
            bool shutdown = e.CloseReason == CloseReason.WindowsShutDown;
            if (!closing)
            {
                closing = true;
                web.CoreWebView2.ExecuteScriptAsync("try { hexsteadClosing(); Progress.save(true) } finally { chrome.webview.postMessage('closed') }");
                var t = new System.Windows.Forms.Timer { Interval = 2000 }; // the page does not answer
                t.Tick += (s, a) => { t.Stop(); done = true; Close(); };
                t.Start();
            }
            if (!shutdown) { e.Cancel = true; return; }
            for (var w = Stopwatch.StartNew(); !done && w.ElapsedMilliseconds < 2000; Thread.Sleep(5)) Application.DoEvents();
        }
        var b = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        try { File.WriteAllText(PlaceFile, string.Join(" ", b.X, b.Y, b.Width, b.Height, WindowState == FormWindowState.Maximized ? 1 : 0)); }
        catch (Exception) { } // only the window position
    }

    void Place()
    {
        int dpi = GetDpiForWindow(Handle);
        SetMinimum(dpi);
        try
        {
            int[] v = File.ReadAllText(PlaceFile).Split(' ').Select(int.Parse).ToArray();
            var old = new Rectangle(v[0], v[1], v[2], v[3]);
            var title = new Rectangle(old.X, old.Y, old.Width, 30); // must be reachable: the monitor may be gone
            if (Screen.AllScreens.Any(s => { var r = Rectangle.Intersect(s.WorkingArea, title); return r.Width > 100 && r.Height > 10; }))
            {
                Bounds = old;
                if (v[4] == 1) WindowState = FormWindowState.Maximized;
                return;
            }
        }
        catch (Exception) { } // first start
        var area = Screen.PrimaryScreen.WorkingArea;
        ClientSize = new Size(1360 * dpi / 96, 860 * dpi / 96);
        Size = new Size(Math.Min(Width, area.Width), Math.Min(Height, area.Height));
        Location = new Point(area.X + (area.Width - Width) / 2, area.Y + (area.Height - Height) / 2);
    }
    void SetMinimum(int dpi)
    {
        var area = Screen.FromHandle(Handle).WorkingArea;
        MinimumSize = new Size(Math.Min(1040 * dpi / 96, area.Width), Math.Min(680 * dpi / 96, area.Height));
    }

    protected override void WndProc(ref Message m)
    {
        base.WndProc(ref m);
        if (m.Msg != 0x02E0) return; // WM_DPICHANGED: moved to a monitor with another scale
        var r = (RECT)Marshal.PtrToStructure(m.LParam, typeof(RECT));
        SetMinimum((int)((long)m.WParam & 0xFFFF));
        Bounds = Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom);
    }
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern int GetDpiForWindow(IntPtr h);
}
