"""Packs app/ into one self-contained windows/Hexstead.html (no install, works offline)."""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
read = lambda name: (root / 'app' / name).read_text(encoding='utf-8')
html = read('index.html')
html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', lambda m: '<style>\n' + read(m[1]) + '</style>', html)
html = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>\n' + read(m[1]) + '</script>', html)
(root / 'windows' / 'Hexstead.html').write_bytes(html.encode('utf-8'))
