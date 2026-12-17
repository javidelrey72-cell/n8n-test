"""Genera las ilustraciones y la lista de ejercicios a partir de Everkinetic (CC BY-SA 4.0).

Uso: python3 tools/build-everkinetic.py RUTA_AL_REPO_EVERKINETIC
Une la posición inicial y final de cada ejercicio en una sola imagen WebP reducida.
"""
import json, os, sys
from PIL import Image, ImageOps

SRC = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'img', 'ex')
os.makedirs(OUT, exist_ok=True)
H = 200  # alto final en px (se muestra a ~100 px en pantalla, nítido en retina)

def load(path):
    im = Image.open(path).convert('L')
    bbox = ImageOps.invert(im).getbbox()  # recorta el blanco sobrante
    if bbox:
        im = im.crop(bbox)
    return im.resize((max(1, round(im.width * H / im.height)), H), Image.LANCZOS)

rows = [l.rstrip('\n').split('|') for l in open(os.path.join(HERE, 'everkinetic-map.txt'), encoding='utf-8') if l.strip() and not l.startswith('#')]
img_for_existing, new = {}, []
total = 0
for ek, existing, name, muscle, equip, typ in rows:
    a = load(os.path.join(SRC, 'dist', 'png', f'{ek}-relaxation.png'))
    b = load(os.path.join(SRC, 'dist', 'png', f'{ek}-tension.png'))
    gap = 24
    canvas = Image.new('L', (a.width + b.width + gap * 3, H + gap * 2), 255)
    canvas.paste(a, (gap, gap))
    canvas.paste(b, (a.width + gap * 2, gap))
    path = os.path.join(OUT, f'{ek}.webp')
    canvas.save(path, 'WEBP', quality=55, method=6)
    total += os.path.getsize(path)
    rel = f'img/ex/{ek}.webp'
    if existing:
        img_for_existing[existing] = rel
    else:
        new.append({'id': f'ek-{ek}', 'name': name, 'muscle': muscle, 'equipment': equip,
                    'type': 'compuesto' if typ == 'c' else 'aislamiento', 'img': rel})

with open(os.path.join(ROOT, 'exercises-ek.js'), 'w', encoding='utf-8') as f:
    f.write('// Generado por tools/build-everkinetic.py. No editar a mano.\n')
    f.write('// Ilustraciones: Everkinetic (everkinetic.com, Greg Priday), CC BY-SA 4.0, adaptadas.\n')
    f.write('export const EK_IMG = ' + json.dumps(img_for_existing, ensure_ascii=False, indent=1) + ';\n')
    f.write('export const EK_NEW = ' + json.dumps(new, ensure_ascii=False, indent=1) + ';\n')
with open(os.path.join(ROOT, 'img', 'ex', 'list.js'), 'w', encoding='utf-8') as f:
    f.write('// Generado por tools/build-everkinetic.py. Lista de fotos para el service worker.\n')
    f.write('self.FORJA_IMAGES = ' + json.dumps(sorted(f'./img/ex/{r[0]}.webp' for r in rows)) + ';\n')
print(f'{len(rows)} imágenes, {total/1024/1024:.2f} MB; {len(img_for_existing)} existentes con foto, {len(new)} nuevos')
