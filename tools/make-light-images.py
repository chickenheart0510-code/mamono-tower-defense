# 顔の絵とタイトルの絵の軽い版を作る（余白を切って小さくする）。使い方: python3 tools/make-light-images.py
# images/face-*.png → face-*-s.png（WebP、拡張子は.pngのまま）/ title-bg.png → title-bg-s.png
from PIL import Image
import glob, os
for f in sorted(glob.glob('images/face-*.png')):
    if f.endswith('-s.png'): continue
    im = Image.open(f).convert('RGBA'); box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    im = im.crop(box); h = 360
    im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    out = f[:-4] + '-s.png'; im.save(out, 'WEBP', quality=85, method=6); print(out, im.size, os.path.getsize(out))
im = Image.open('images/title-bg.png').convert('RGB').resize((1152, 648), Image.LANCZOS)
im.save('images/title-bg-s.png', 'WEBP', quality=82, method=6); print('title', os.path.getsize('images/title-bg-s.png'))
# 挿絵 scene-*.png（1344x756）→ scene-*-s.png（1152x648のWebP、拡張子は.pngのまま）
for f in sorted(glob.glob('images/scene-*.png')):
    if f.endswith('-s.png'): continue
    im = Image.open(f).convert('RGB').resize((1152, 648), Image.LANCZOS)
    out = f[:-4] + '-s.png'; im.save(out, 'WEBP', quality=80, method=6); print(out, im.size, os.path.getsize(out))
