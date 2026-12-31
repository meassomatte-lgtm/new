"""Immagini del campetto: asfalto dipinto e consumato, cielo al tramonto, facciate, graffiti e alberi compressi.
Uso: python3 -I tools/build_campetto.py <cartella con pal.png graf.png alb.png> <cartella di uscita>"""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
R = np.random.default_rng(11)
HL, HW, HOOP, ARC, CX = 14.325, 7.62, 12.75, 7.24, 6.71
X, Z = 10.3, 17.2                       # rete di recinzione
W = 2048; S = W / (2 * X); H = int(round(2 * Z * S))


def noise(w, h, cell, seed):
    """Rumore morbido: griglia casuale ingrandita con interpolazione cubica."""
    r = np.random.default_rng(seed); gw, gh = max(2, int(w / cell) + 3), max(2, int(h / cell) + 3)
    im = Image.fromarray((r.random((gh, gw)) * 65535).astype(np.uint16).astype(np.int32)).convert('F')
    k = im.resize((int(gw * cell), int(gh * cell)), Image.BICUBIC); return np.asarray(k)[:h, :w] / 65535


def fbm(w, h, cell, seed, n=5, g=.5):
    s = np.zeros((h, w), np.float32); a, t = 1., 0.
    for i in range(n):
        if cell < 1.5: break
        s += a * noise(w, h, cell, seed + i * 7); t += a; a *= g; cell /= 2
    return s / t


def sm(a, b, v): v = np.clip((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v)
def blur(m, r): return np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))) / 255.


def box(m, r, n=1):
    """Media mobile su float, ripetuta n volte (3 = quasi gaussiana)."""
    for _ in range(n):
        for ax in (0, 1):
            p = np.pad(m, [(r + 1, r) if i == ax else (0, 0) for i in range(2)], mode='edge').cumsum(ax, dtype=np.float64); a, b = [slice(None)] * 2, [slice(None)] * 2; a[ax] = slice(2 * r + 1, None); b[ax] = slice(None, -2 * r - 1); m = ((p[tuple(a)] - p[tuple(b)]) / (2 * r + 1)).astype(np.float32)
    return m


def shape(draw_fn, k=2):
    """Disegna forme in metri con bordi morbidi (k volte piu' grande e poi ridotta)."""
    im = Image.new('L', (W * k, H * k), 0); d = ImageDraw.Draw(im); s = S * k
    P = lambda x, z: ((x + X) * s, (z + Z) * s); draw_fn(d, P, s); return np.asarray(im.resize((W, H), Image.LANCZOS)) / 255.


def court():
    zz, xx = np.mgrid[0:H, 0:W].astype(np.float32); xx = xx / S - X; zz = zz / S - Z
    big, mid, fin = fbm(W, H, 420, 1), fbm(W, H, 90, 2), fbm(W, H, 16, 3, 3)
    grain = R.normal(0, 1, (H, W)).astype(np.float32); grain = grain * .6 + box(grain, 1) * 1.9
    asph = np.stack([np.full((H, W), v, np.float32) for v in (112, 108, 101)], -1) * (.72 + .56 * (big * .4 + mid * .4 + fin * .2))[..., None]
    # vernice
    blue = np.array([80, 110, 136], np.float32); red = np.array([160, 90, 70], np.float32); white = np.array([232, 227, 212], np.float32)
    def area(d, P, s): d.rectangle([P(-8.75, -15.45), P(8.75, 15.45)], fill=255)
    A = shape(area)
    def key(d, P, s):
        for q in (-1, 1): d.rectangle([P(-2.44, min(q * HL, q * (HL - 5.79))), P(2.44, max(q * HL, q * (HL - 5.79)))], fill=255)
        d.ellipse([P(-1.83, -1.83), P(1.83, 1.83)], fill=255)
    K = shape(key)
    def lines(d, P, s):
        w = max(1, round(.055 * s)); a0 = math.degrees(math.asin(math.sqrt(1 - (CX / ARC) ** 2)))
        d.rectangle([P(-HW, -HL), P(HW, HL)], outline=255, width=w); d.line([P(-HW, 0), P(HW, 0)], fill=255, width=w); d.ellipse([P(-1.83, -1.83), P(1.83, 1.83)], outline=255, width=w)
        for q in (-1, 1):
            b, h = q * HL, q * HOOP; yc = h - q * math.sqrt(ARC ** 2 - CX ** 2); d.rectangle([P(-2.44, min(b, b - q * 5.79)), P(2.44, max(b, b - q * 5.79))], outline=255, width=w)
            for x in (-CX, CX): d.line([P(x, b), P(x, yc)], fill=255, width=w)
            bb = lambda cz, r: [P(-r, cz - r), P(r, cz + r)]; up = (180, 360) if q > 0 else (0, 180)
            d.arc(bb(h, ARC + .027), up[0] + a0, up[1] - a0, fill=255, width=w); d.arc(bb(b - q * 5.79, 1.83), *up, fill=255, width=w); d.arc(bb(h, 1.22), *up, fill=255, width=w)
            dn = 0 if q > 0 else 180
            for i in range(8): d.arc(bb(b - q * 5.79, 1.83), dn + i * 22.5 + 4, dn + i * 22.5 + 16, fill=255, width=w)
            for k in (2.13, 3.0, 3.9, 4.75):
                for e in (-1, 1): d.line([P(e * 2.44, b - q * k), P(e * 2.62, b - q * k)], fill=255, width=w)
    L = shape(lines)
    # crepe: percorsi che si ramificano, piu' qualche riparazione di catrame
    ck = Image.new('L', (W, H), 0); dc = ImageDraw.Draw(ck); tar = Image.new('L', (W, H), 0); dt = ImageDraw.Draw(tar)
    def crack(x, y, a, n, w, depth=0):
        for i in range(n):
            a += R.normal(0, .17) + (R.normal(0, .7) if R.random() < .06 else 0); l = R.uniform(5, 16); nx, ny = x + math.cos(a) * l, y + math.sin(a) * l; dc.line([(x, y), (nx, ny)], fill=255, width=max(1, int(round(w * R.uniform(.6, 1.3))))); x, y = nx, ny
            if depth < 2 and R.random() < .035: crack(x, y, a + R.choice([-1, 1]) * R.uniform(.5, 1.3), int(n * R.uniform(.2, .5)), max(1, w * .6), depth + 1)
    for _ in range(17): crack(R.uniform(0, W), R.uniform(0, H), R.uniform(0, 6.28), int(R.uniform(30, 120)), R.uniform(1, 2.4))
    for _ in range(5):
        x, y, a = R.uniform(0, W), R.uniform(0, H), R.choice([0, 1.57]) + R.normal(0, .12); pts = [(x, y)]
        for i in range(int(R.uniform(25, 60))): a += R.normal(0, .05); x += math.cos(a) * 14; y += math.sin(a) * 14; pts.append((x, y))
        dt.line(pts, fill=255, width=int(R.uniform(5, 9)), joint='curve')
    ck = np.asarray(ck.filter(ImageFilter.GaussianBlur(.55))) / 255.; tar = np.asarray(tar.filter(ImageFilter.GaussianBlur(1.2))) / 255.
    near = blur(ck, 9) * 2.4
    # consumo: area sotto canestro, lunetta, centro e lungo le crepe
    use = np.zeros((H, W), np.float32)
    for cz, r, k in ((HOOP - 1.4, 1.6, .060), (-HOOP + 1.4, 1.6, .060), (HL - 5.79, 1.1, .045), (-HL + 5.79, 1.1, .045), (5.3, 1.6, .03), (-5.3, 1.6, .03)): use += k * np.exp(-((xx / 1.25) ** 2 + (zz - cz) ** 2) / r ** 2)
    n = fbm(W, H, 230, 21, 7, .62) + (fbm(W, H, 34, 31, 4, .6) - .5) * .35
    wear = sm(.615, .70, n + use + near * .10); wear = np.clip(wear + sm(.64, .74, fbm(W, H, 9, 41, 3) + (n - .5) * .55 + use * .6) * .6, 0, 1)
    pa = A * (1 - wear * .93); tone = (.80 + .40 * (mid * .5 + big * .3 + fin * .2))[..., None]
    paint = blue * (1 - K[..., None]) + red * K[..., None]; paint = paint * tone; dust = (sm(.45, .8, fbm(W, H, 300, 51)) * .22)[..., None]; paint = paint * (1 - dust) + np.array([150, 146, 134]) * dust
    c = asph * (1 - pa[..., None]) + paint * pa[..., None]
    lw = L * (1 - sm(.56, .70, n + use * .8 + (fin - .5) * .35) * .88) * .93; c = c * (1 - lw[..., None]) + white * tone * lw[..., None]
    c *= (1 - tar * .62)[..., None]; c *= (1 - ck * .74)[..., None]; c += (np.roll(ck, 1, 0) * (1 - ck) * 16)[..., None]
    c *= 1 + (grain * .055)[..., None]                                                       # granulato
    st = np.ones((H, W), np.float32)
    for _ in range(46): x, z, r = R.uniform(-X, X), R.uniform(-Z, Z), R.uniform(.05, .5); st -= np.exp(-((xx - x) ** 2 + (zz - z) ** 2) / r ** 2) * R.uniform(.05, .20)
    c *= np.clip(st, .55, 1)[..., None]
    edge = np.minimum(X - np.abs(xx), Z - np.abs(zz)); c *= (1 - .38 * np.exp(-edge / .35))[..., None]   # sporco lungo la rete
    # ombre lunghe degli alberi e dei pali (sole basso da +x, un po' da +z)
    al = np.asarray(Image.open(os.path.join(SRC, 'alb.png')).convert('RGBA').resize((1024, 512), Image.LANCZOS))[..., 3] / 255.; k4 = 4; w4, h4 = W // k4, H // k4; z4, x4 = np.mgrid[0:h4, 0:w4].astype(np.float32); x4 = (x4 + .5) * k4 / S - X; z4 = (z4 + .5) * k4 / S - Z; ux, uz = -.95, -.31; sh = np.zeros((h4, w4), np.float32)
    for tx, tz, tree, hgt in ((12.6, -12.6, 0, 7.6), (12.4, -3.4, 1, 8.2), (12.5, 13.6, 2, 7.8), (12.8, 19.5, 0, 8.0)):
        a = (x4 - tx) * ux + (z4 - tz) * uz; b = (x4 - tx) * -uz + (z4 - tz) * ux; v = 1 - a / (hgt * 2.0); u = b / hgt * .72 + .5; ok = (v > .01) & (v < .995) & (u > .02) & (u < .98); q = np.zeros_like(sh); q[ok] = al[(v[ok] * 511).astype(int), ((tree + u[ok]) * 341).astype(int)]; soft, hard = box(q, 5, 3), box(q, 1, 2); f = np.clip(1 - v, 0, 1); sh = np.maximum(sh, hard * (1 - f) + soft * f)
    im = Image.new('L', (w4 * 2, h4 * 2), 0); d = ImageDraw.Draw(im); s2 = S / 2
    for i in range(12): z = -Z + i * 3.127; d.line([((X + X) * s2, (z + Z) * s2), ((X + ux * 7.5 + X) * s2, (z + uz * 7.5 + Z) * s2)], fill=95, width=max(1, int(.07 * s2)))
    d.line([((X + ux * 7.5 + X) * s2, 0), ((X + ux * 7.5 + X) * s2, H)], fill=70, width=max(1, int(.06 * s2)))
    po = np.asarray(im.filter(ImageFilter.GaussianBlur(2)).resize((w4, h4), Image.BOX)) / 255.; sh = np.maximum(sh * .92, po); sh = np.asarray(Image.fromarray((np.clip(sh, 0, 1) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)) / 255.; c *= (1 - sh[..., None] * np.array([.42, .37, .29]))
    # foglie cadute, vicino alla rete
    im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    for _ in range(260):
        q = R.random(); x = R.choice([-1, 1]) * (X - abs(R.normal(0, .55))) if q < .6 else R.uniform(-X, X); z = R.uniform(-Z, Z) if q < .6 else R.choice([-1, 1]) * (Z - abs(R.normal(0, .7))); a = R.uniform(0, 6.28); l = R.uniform(2.5, 5); u, v = (x + X) * S, (z + Z) * S; col = [(196, 142, 48), (168, 104, 38), (120, 122, 52), (208, 168, 74)][int(R.integers(4))]
        d.polygon([(u + math.cos(a) * l, v + math.sin(a) * l), (u + math.cos(a + 1.6) * l * .5, v + math.sin(a + 1.6) * l * .5), (u - math.cos(a) * l, v - math.sin(a) * l), (u + math.cos(a - 1.6) * l * .5, v + math.sin(a - 1.6) * l * .5)], fill=col)
    im.save(os.path.join(OUT, 'campo.webp'), quality=74, method=6)
    print('campo', im.size)


def sky():
    """Cielo a 360 gradi: u = giro completo, v = da 80 gradi (alto) a -4 gradi (basso). Il sole basso e' a +x, un po' verso +z."""
    w, h = 2048, 768; v, u = np.mgrid[0:h, 0:w].astype(np.float32); el = np.radians(80 - v / h * 84); az = u / w * 2 * math.pi   # az 0 = +x, 90 = +z
    sa = math.atan2(.31, .95); cd = np.cos(el) * np.cos(az - sa); e = np.degrees(el)
    top, mid, low, gold = [np.array(k, np.float32) for k in ((112, 150, 196), (176, 190, 204), (246, 206, 158), (255, 196, 116))]
    t1, t2 = sm(4, 24, e)[..., None], sm(18, 62, e)[..., None]; c = low * (1 - t1) + mid * t1; c = c * (1 - t2) + top * t2
    g = (np.clip(cd, 0, 1) ** 5 * (1 - sm(2, 44, e)))[..., None]; c = c * (1 - g * .75) + gold * g * .75 + (np.clip(cd, 0, 1) ** 60 * np.exp(-((e - 12) / 11) ** 2))[..., None] * np.array([90, 78, 48])
    # nuvole: rumore su un piano alto, visto in prospettiva
    N = 1536; F = fbm(N, N, 300, 77, 8, .56); W2 = fbm(N, N, 420, 90, 3); hh = 1 / np.clip(np.sin(el), .055, 1); px = np.cos(az) * np.cos(el) * hh * 88 + N / 2; pz = np.sin(az) * np.cos(el) * hh * 88 + N / 2; wx = (W2[(pz % N).astype(int), (px % N).astype(int)] - .5) * 160
    def mir(a): a = np.abs(a) % (2 * N - 2); return np.where(a >= N, 2 * N - 2 - a, a)
    def tap(a, b): a, b = mir(a), mir(b); i, j = np.floor(a).astype(int), np.floor(b).astype(int); fa, fb = a - i, b - j; i1, j1 = np.minimum(i + 1, N - 1), np.minimum(j + 1, N - 1); return (F[j, i] * (1 - fa) + F[j, i1] * fa) * (1 - fb) + (F[j1, i] * (1 - fa) + F[j1, i1] * fa) * fb
    n0 = tap(px + wx, pz * 1.5 + wx); n1 = tap(px + wx + 13, pz * 1.5 + wx + 6); den = sm(.50, .70, n0) * sm(1.5, 12, e) * .9; lit = np.clip(.5 + (n0 - n1) * 9, 0, 1)[..., None]
    cl = np.array([172, 158, 172]) * (1 - lit) + np.array([255, 226, 184]) * lit; warm = (1 - sm(8, 40, e))[..., None] * .5; cl = cl * (1 - warm) + np.array([255, 190, 132]) * warm * (.7 + .5 * lit); c = c * (1 - den[..., None]) + cl * den[..., None]
    # profilo della citta' in lontananza, nella foschia
    for k, (amp, base, col, sd) in enumerate(((6.4, 1.6, (226, 186, 150), 3), (4.4, 1.0, (190, 152, 130), 4), (2.6, .7, (146, 118, 110), 5))):
        r = np.random.default_rng(sd); hgt = np.zeros(w); x = 0
        while x < w:
            b = int(r.uniform(9, 34)); y = base + amp * r.random() ** 2.2; hgt[x:x + b] = y
            if r.random() < .22: hgt[x + b // 3:x + b // 3 + 3] = y + r.uniform(.5, 1.4)
            x += b
        m = sm(-.12, .12, hgt[None, :] - e)[..., None]; cc = np.array(col, np.float32) * (1 + .22 * np.clip(cd, 0, 1)[..., None]); c = c * (1 - m) + cc * m
    c = np.clip(c + R.normal(0, .8, c.shape), 0, 255).astype(np.uint8); Image.fromarray(c).save(os.path.join(OUT, 'cielo.webp'), quality=84, method=6); print('cielo', w, h)


def cutout(name, out, size, q, lo=0., hi=1.):
    im = Image.open(os.path.join(SRC, name)).convert('RGBA'); a = np.asarray(im).astype(np.float32); al = sm(lo, hi, a[..., 3] / 255) if hi > lo and lo > 0 else a[..., 3] / 255
    pre = a[..., :3] * al[..., None]; f = box; bg = np.zeros_like(pre); w = f(al, 6) + 1e-3   # il colore continua oltre il bordo: niente aloni scuri
    for i in range(3): bg[..., i] = f(pre[..., i], 6) / w
    rgb = np.where(al[..., None] > .6, a[..., :3], bg); o = np.dstack([rgb, al * 255]); Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA').resize(size, Image.LANCZOS).save(os.path.join(OUT, out), quality=q, method=6, exact=True); print(out, size)


if __name__ == '__main__':
    what = sys.argv[3] if len(sys.argv) > 3 else 'tutto'
    if what in ('tutto', 'campo'): court()
    if what in ('tutto', 'cielo'): sky()
    if what in ('tutto', 'foto'):
        cutout('pal.png', 'palazzi.webp', (2048, 683), 80); cutout('alb.png', 'alberi.webp', (1536, 768), 78, .55, .95)
        Image.open(os.path.join(SRC, 'graf.png')).convert('RGB').resize((2048, 683), Image.LANCZOS).save(os.path.join(OUT, 'graffiti.webp'), quality=80, method=6)
