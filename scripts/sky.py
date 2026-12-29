"""Makes the day look's sky, reflections and sun from a Poly Haven sky (CC0): python -P scripts/sky.py [name] [sun az deg] [sun height deg] [glow az deg]
Writes assets/city/daysky.jpg, day.bin and the sun in mat.json. The bright part of the sky and the light are set apart on purpose:
the light has to rake the fronts of the buildings, and the glow has to be in the picture."""
import io, json, sys, urllib.request as U
import numpy as np
from PIL import Image
name, az, el, glow = (sys.argv[1:] + ['kloppenheim_06_puresky', '165', '17', '-125'][len(sys.argv) - 1:])[:4]
get = lambda u: U.urlopen(U.Request(u, headers={'User-Agent': 'asset-fetch'}), timeout=60).read()
def rgbe(d):
    i = d.index(b'\n\n') + 2; j = d.index(b'\n', i); _, h, _, w = d[i:j].split(); h, w = int(h), int(w); k = j + 1; o = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        k += 4
        for c in range(4):
            x = 0; row = o[y, :, c]
            while x < w:
                n = d[k]; k += 1
                if n > 128: n -= 128; row[x:x + n] = d[k]; k += 1
                else: row[x:x + n] = np.frombuffer(d, np.uint8, n, k); k += n
                x += n
    e = o[..., 3:].astype(float); return np.where(e > 0, o[..., :3] * 2.0 ** (e - 136), 0)
def enc(a):
    m = a.max(-1); e = np.where(m > 1e-30, np.ceil(np.log2(np.maximum(m, 1e-30))), -128); s = np.where(m > 1e-30, 256 / 2.0 ** e, 0); return np.dstack([np.clip(a * s[..., None], 0, 255), e + 128]).astype(np.uint8)
j = json.loads(get(f'https://api.polyhaven.com/files/{name}'))
a = rgbe(get(j['hdri']['1k']['hdr']['url'])); H, W = a.shape[:2]; L = a.sum(-1); y, x = np.unravel_index(L.argmax(), L.shape)
turn = ((float(glow) / 360 + .5) % 1) - x / W            # how far to spin the picture so its sun sits at `glow`
a = np.roll(a, round(turn * W), 1); a = np.minimum(a, 12); a *= .7 / a.mean()
a[H // 2 + 8:] = a[H // 2 - 14:H // 2].mean((0, 1)) * np.array([.42, .38, .36])   # below the horizon there is a city, not a mirror
f = W // 256; open('assets/city/day.bin', 'wb').write(enc(a.reshape(H // f, f, 256, f, 3).mean((1, 3))).tobytes())
im = np.asarray(Image.open(io.BytesIO(get(j['tonemapped']['url']))).convert('RGB').resize((4096, 2048), Image.LANCZOS)).astype(float); im = np.roll(im, round(turn * 4096), 1)
# the last few degrees melt into the haze, whose colour main.ts reads from mat.json
low = im[985:1015].mean((0, 1)); haze = low * .25 + np.array([255, 214, 172]) * .75; t = np.clip((np.arange(2048)[:, None, None] - 962) / 62, 0, 1); t = t * t * (3 - 2 * t); im = im * (1 - t) + haze * t
Image.fromarray(im.astype(np.uint8)).save('assets/city/daysky.jpg', quality=84)
m = json.load(open('assets/city/mat.json')); m['sun'] = dict(az=float(np.radians(float(az))), el=float(np.radians(float(el)))); m['haze'] = '#%02x%02x%02x' % tuple(int(v) for v in haze); m['sky'] = name; json.dump(m, open('assets/city/mat.json', 'w')); print(m['sun'], m['haze'])
