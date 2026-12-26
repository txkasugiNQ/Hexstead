import Cocoa
import WebKit

// Hexstead: a small native window around the bundled game. The network is used only for games with friends (app/net.js).
final class App: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    var window: NSWindow!, web: WKWebView!
    let folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Hexstead")
    var file: URL { folder.appendingPathComponent("save.json") }

    func applicationDidFinishLaunching(_ n: Notification) {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let c = WKWebViewConfiguration()
        c.userContentController.add(self, name: "save")
        c.userContentController.add(self, name: "exportFile")
        if let d = try? Data(contentsOf: file) {
            if (try? JSONSerialization.jsonObject(with: d)) != nil {
                let js = "window.__SAVE__ = new TextDecoder().decode(Uint8Array.from(atob('\(d.base64EncodedString())'), c => c.charCodeAt(0)));"
                c.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            } else { // keep an unreadable save instead of overwriting it
                try? FileManager.default.moveItem(at: file, to: folder.appendingPathComponent("save-damaged-\(Int(Date().timeIntervalSince1970)).json"))
            }
        }
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self; web.uiDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1360, height: 860), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Hexstead"; window.minSize = NSSize(width: 1040, height: 680); window.contentView = web
        window.appearance = NSAppearance(named: .aqua)
        window.center(); window.setFrameAutosaveName("main"); window.isReleasedWhenClosed = false
        menu()
        let root = Bundle.main.resourceURL!.appendingPathComponent("app")
        web.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)
        window.makeKeyAndOrderFront(nil); window.makeFirstResponder(web); NSApp.activate(ignoringOtherApps: true)
    }
    func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
        if m.name == "exportFile" {
            guard let b = m.body as? [String: String], let name = b["name"], let text = b["text"] else { return }
            let p = NSSavePanel(); p.nameFieldStringValue = name; p.canCreateDirectories = true
            p.beginSheetModal(for: window) { r in
                guard r == .OK, let u = p.url else { return }
                let ok = (try? text.data(using: .utf8)!.write(to: u, options: .atomic)) != nil
                self.web.evaluateJavaScript("hexsteadExported(\(ok))")
            }
            return
        }
        if let s = m.body as? String, let d = s.data(using: .utf8) { try? d.write(to: file, options: .atomic) }
    }
    func webView(_ w: WKWebView, runOpenPanelWith o: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let p = NSOpenPanel(); p.allowsMultipleSelection = false; p.canChooseDirectories = false
        p.beginSheetModal(for: window) { r in completionHandler(r == .OK ? p.urls : nil) }
    }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(a.request.url?.isFileURL == true ? .allow : .cancel) // stay offline
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationShouldTerminate(_ s: NSApplication) -> NSApplication.TerminateReply {
        web.evaluateJavaScript("Progress.save(true)") { _, _ in DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { s.reply(toApplicationShouldTerminate: true) } }
        return .terminateLater
    }
    func menu() {
        let bar = NSMenu(), a = NSMenu(), e = NSMenu(title: "Edit"), w = NSMenu(title: "Window")
        a.addItem(withTitle: "About Hexstead", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        a.addItem(.separator())
        a.addItem(withTitle: "Hide Hexstead", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        a.addItem(withTitle: "Quit Hexstead", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        e.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        e.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        e.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        e.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        w.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        w.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        let f = w.addItem(withTitle: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f"); f.keyEquivalentModifierMask = [.command, .control]
        for m in [a, e, w] { let i = NSMenuItem(); i.submenu = m; bar.addItem(i) }
        NSApp.mainMenu = bar
    }
}
let app = NSApplication.shared, delegate = App()
app.setActivationPolicy(.regular); app.delegate = delegate; app.run()
