"""Draws windows/hexstead.ico, the Windows version of mac/icon.swift. Needs Pillow; only run it to change the icon."""
import io, math, pathlib, struct
from PIL import Image, ImageDraw
S = 4  # drawn larger, then scaled down
def draw():
    im = Image.new('RGBA', (1024 * S, 1024 * S)); d = ImageDraw.Draw(im)
    # Same drawing as on the Mac without its empty margin (100 of 1024); y grows downwards here.
    k = 1024 / 864; pt = lambda x, y: ((512 + (x - 512) * k) * S, (512 - (y - 512) * k) * S)
    box = lambda x, y, w, h: [pt(x, y + h), pt(x + w, y)]
    hexagon = lambda r: [pt(512 + math.cos(math.pi / 3 * i + math.pi / 6) * r, 512 + math.sin(math.pi / 3 * i + math.pi / 6) * r) for i in range(6)]
    d.rounded_rectangle(box(100, 100, 824, 824), 186 * k * S, '#B1CFD7')
    d.polygon(hexagon(350), '#F1E3BD'); d.polygon(hexagon(312), '#E8C35C')
    house = [pt(*p) for p in [(340, 370), (340, 545), (512, 690), (684, 545), (684, 370)]]; r = 23 * k * S
    d.line(house + house[:1], 'white', round(2 * r))
    for x, y in house: d.ellipse([x - r, y - r, x + r, y + r], 'white')
    d.polygon(house, '#2B5FD9'); d.rounded_rectangle(box(462, 370, 100, 130), 14 * k * S, 'white')
    return im
def entry(im, n):
    im = im.resize((n, n), Image.LANCZOS)
    if n == 256: b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()
    mask = b'\0' * ((n + 31) // 32 * 4 * n)
    return struct.pack('<IiiHHIIiiII', 40, n, 2 * n, 1, 32, 0, 0, 0, 0, 0, 0) + im.transpose(Image.FLIP_TOP_BOTTOM).tobytes('raw', 'BGRA') + mask
sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]; big = draw(); data = [entry(big, n) for n in sizes]
out = struct.pack('<HHH', 0, 1, len(sizes)); at = 6 + 16 * len(sizes)
for n, b in zip(sizes, data): out += struct.pack('<BBBBHHII', n % 256, n % 256, 0, 0, 1, 32, len(b), at); at += len(b)
(pathlib.Path(__file__).resolve().parent.parent / 'windows' / 'hexstead.ico').write_bytes(out + b''.join(data))
