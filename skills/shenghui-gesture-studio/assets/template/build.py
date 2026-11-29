from base64 import b64encode
from pathlib import Path

root = Path(__file__).resolve().parent
page = (root / 'index.template.html').read_text()
for token, filename in {
    'STYLE': 'style.css', 'AUDIO': 'audio.js', 'RENDERER': 'renderer.js',
    'GESTURES': 'gestures.js', 'APP': 'app.js', 'HERO': 'hero.js',
}.items():
    marker = f'/* INLINE_{token} */'
    assert page.count(marker) == 1, marker
    page = page.replace(marker, (root / filename).read_text())
asset = root / 'christmas-night.webp'
assert asset.exists(), 'Generate and prepare the holiday photo first'
image = b64encode(asset.read_bytes()).decode()
page = page.replace('/* HERO_IMAGE */', f'url("data:image/webp;base64,{image}")')
(root / 'dist').mkdir(exist_ok=True)
(root / 'dist' / 'index.html').write_text(page)
