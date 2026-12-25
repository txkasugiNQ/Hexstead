import Cocoa
// Draws the app icon into an .iconset folder.
let out = CommandLine.arguments[1]
func hex(_ c: CGPoint, _ r: CGFloat) -> NSBezierPath { let p = NSBezierPath(); for i in 0..<6 { let a = CGFloat.pi / 3 * CGFloat(i) + .pi / 6, q = CGPoint(x: c.x + cos(a) * r, y: c.y + sin(a) * r); i == 0 ? p.move(to: q) : p.line(to: q) }; p.close(); p.lineJoinStyle = .round; return p }
func rgb(_ h: Int) -> NSColor { NSColor(srgbRed: CGFloat(h >> 16 & 255) / 255, green: CGFloat(h >> 8 & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1) }
for (n, s) in [(16, 1), (16, 2), (32, 1), (32, 2), (128, 1), (128, 2), (256, 1), (256, 2), (512, 1), (512, 2)] {
    let px = n * s, rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep); let t = NSAffineTransform(); t.scale(by: CGFloat(px) / 1024); t.concat()
    rgb(0xB1CFD7).setFill(); NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 186, yRadius: 186).fill()
    let c = CGPoint(x: 512, y: 512); rgb(0xF1E3BD).setFill(); hex(c, 350).fill(); rgb(0xE8C35C).setFill(); hex(c, 312).fill()
    let h = NSBezierPath(); for (i, p) in [(340, 370), (340, 545), (512, 690), (684, 545), (684, 370)].enumerated() { let q = CGPoint(x: p.0, y: p.1); i == 0 ? h.move(to: q) : h.line(to: q) }; h.close(); h.lineJoinStyle = .round; h.lineWidth = 46
    NSColor.white.setStroke(); h.stroke(); rgb(0x2B5FD9).setFill(); h.fill(); NSColor.white.setFill(); NSBezierPath(roundedRect: NSRect(x: 462, y: 370, width: 100, height: 130), xRadius: 14, yRadius: 14).fill()
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/icon_\(n)x\(n)\(s == 2 ? "@2x" : "").png"))
}
