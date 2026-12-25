# Builds Hexstead.exe from app/ and windows/. Needs nothing but Windows 10 or 11 (64 bit):
# the C# compiler is part of Windows. The first build downloads Microsoft's WebView2 library (about 9 MB) into build/.
#   powershell -ExecutionPolicy Bypass -File build.ps1
$ErrorActionPreference = 'Stop'
$version = '1.0.4443.33'
$sha256 = 'A570CB0767DB31C525040C4F889AA32CEDBD71FF92D5FC2E0E98B85F9530D44B'

$root = $PSScriptRoot
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { throw "The C# compiler of .NET Framework 4.8 is missing ($csc). Install '.NET Framework 4.8' from https://dotnet.microsoft.com/download/dotnet-framework/net48" }

$lib = "$root\build\webview2-$version"
if (-not (Test-Path "$lib\ok")) {
    New-Item -ItemType Directory -Force "$root\build" | Out-Null
    $zip = "$lib.zip"
    Write-Host "Downloading WebView2 $version ..."
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -UseBasicParsing "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $zip
    if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $sha256) { Remove-Item $zip; throw 'The WebView2 download is damaged. Please run build.ps1 again.' }
    Expand-Archive $zip $lib -Force
    Remove-Item $zip
    New-Item -ItemType File "$lib\ok" | Out-Null
}

$core = "$lib\lib\net462\Microsoft.Web.WebView2.Core.dll"
$forms = "$lib\lib\net462\Microsoft.Web.WebView2.WinForms.dll"
$out = "$root\build\Hexstead.exe"
$options = @('/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warnaserror+', "/out:$out",
    "/win32icon:$root\windows\hexstead.ico", "/win32manifest:$root\windows\app.manifest",
    '/r:System.dll', '/r:System.Core.dll', '/r:System.Drawing.dll', '/r:System.Windows.Forms.dll', '/r:System.Web.Extensions.dll', "/r:$core", "/r:$forms",
    "/resource:$core,Microsoft.Web.WebView2.Core.dll", "/resource:$forms,Microsoft.Web.WebView2.WinForms.dll",
    "/resource:$lib\runtimes\win-x64\native\WebView2Loader.dll,WebView2Loader.dll", "/resource:$lib\LICENSE.txt,WebView2-LICENSE.txt",
    "/resource:$root\windows\hexstead.ico,hexstead.ico")
$options += Get-ChildItem "$root\app\*" -Include *.html, *.css, *.js | ForEach-Object { "/resource:$($_.FullName),app/$($_.Name)" }
& $csc $options "$root\windows\Program.cs"
if ($LASTEXITCODE -ne 0) { throw 'The build failed, see the messages above.' }

try { Copy-Item $out "$root\Hexstead.exe" -Force } catch { throw 'Hexstead.exe cannot be replaced. Close Hexstead and run build.ps1 again.' }
Write-Host "Built $root\Hexstead.exe"
