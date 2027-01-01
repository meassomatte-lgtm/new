"""Grafiche "TRIPLAAA!" delle dieci squadre: dal foglio dell'utente (ingrandito 4x) ricava creatura, targa e le altre parole.
uso: python3 tools/build_gridi.py <cartella con c_<squadra>.png> <font Big Shoulders Display .ttf> <cartella uscita> [squadra]
Ogni squadra esce come un solo foglio webp + le posizioni dei pezzi in gridi.json."""
import sys, json, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as ndi
SRC, FONT, OUT = sys.argv[1:4]; ONLY = sys.argv[4:] or None
WORDS = {'tripla': None, 'dunk': 'SCHIACCIATA!', 'block': 'STOPPATA!', 'time': 'TIME OUT!', 'due': 'DA FUORI!'}
# per squadra: riquadri della prima lettera (T), della riga e del punto esclamativo, parti della creatura davanti alla targa, linea al centro della I (colori), colori
T = {
 'vipers': dict(T=[(96,362),(213,340),(200,596),(110,608)], R=[(212,370),(822,268),(838,458),(196,558)], B=[(848,226),(897,219),(887,457),(842,463)], I=[(331,358),(316,532)], rim='#c6ff62', dark='#06170f', ext='#0f4a2a',
   F=[[(372,235),(376,285),(400,300),(412,306),(420,332),(441,384),(443,345),(438,312),(483,310),(490,338),(498,378),(508,330),(512,303),(540,292),(555,262),(548,232),(460,215)]]),
 'dragons': dict(T=[(103,364),(226,341),(205,596),(118,609)], R=[(222,370),(832,275),(842,462),(206,561)], B=[(855,235),(904,227),(894,466),(848,472)], I=[(342,366),(325,532)], rim='#ffc873', dark='#1b0a2c', ext='#3d1c66',
   F=[[(378,200),(385,255),(385,298),(450,320),(466,340),(478,362),(500,368),(524,352),(541,335),(537,295),(522,283),(480,250),(440,200)]]),
 'foxes': dict(T=[(106,367),(230,342),(210,595),(128,605)], R=[(222,362),(830,264),(841,447),(207,559)], B=[(858,221),(906,213),(889,440),(842,447)], I=[(341,354),(324,528)], rim='#ffffff', dark='#1c1310', ext='#5d2a10', line='#ff7a2a', F=[]),
 'eagles': dict(T=[(112,394),(229,373),(200,602),(130,616)], R=[(224,400),(822,344),(850,528),(210,582)], B=[(852,318),(894,316),(894,534),(852,534)], I=[(344,392),(334,552)], rim='#ffdf9a', dark='#12142c', ext='#8a5f22', bow=26, F=[]),
 'lions': dict(T=[(102,369),(218,346),(190,590),(118,602)], R=[(214,364),(832,266),(846,452),(200,560)], B=[(858,229),(907,221),(894,453),(852,459)], I=[(336,350),(324,532)], rim='#ffe6a8', dark='#1f0e33', ext='#3b1f5c',
   F=[[(215,250),(222,300),(240,320),(255,345),(276,359),(272,325),(290,300),(296,326),(326,337),(320,300),(335,260),(350,290),(376,321),(380,285),(385,245),(300,205)], [(505,288),(515,346),(530,320),(546,283)], [(672,512),(700,568),(710,545),(705,520),(716,483),(752,538),(752,505),(757,443),(796,511),(797,480),(802,450),(831,498),(842,520),(842,600),(700,640),(655,600)]]),
 'panthers': dict(T=[(92,379),(208,359),(185,605),(108,616)], R=[(204,382),(828,279),(840,468),(192,575)], B=[(850,248),(898,240),(890,464),(843,470)], I=[(326,372),(312,542)], rim='#62f3ff', dark='#04161d', ext='#123a4c', neon=1,
   F=[[(513,298),(522,353),(562,296)], [(624,284),(637,333),(667,278)]]),
 'rhinos': dict(T=[(86,390),(197,368),(187,607),(112,626)], R=[(192,374),(852,268),(858,482),(192,598)], B=[(864,238),(914,234),(912,478),(864,484)], I=[(322,368),(315,545)], rim='#f4f6f8', dark='#15171b', ext='#33373e', base='#23262b', F=[], S=[[(245,585),(350,698),(405,660),(625,628),(675,650),(768,575),(775,500),(780,300),(700,222),(640,192),(600,217),(440,247),(385,234),(345,257),(200,360)]]),
 'sharks': dict(T=[(106,381),(222,361),(195,616),(120,629)], R=[(214,382),(836,279),(844,470),(200,580)], B=[(861,245),(908,238),(895,468),(847,473)], I=[(340,374),(324,548)], rim='#eaffff', dark='#07222f', ext='#115066', F=[], S=[[(612,560),(650,612),(692,684),(712,640),(697,560)]]),
 'gorillas': dict(T=[(93,381),(200,361),(192,590),(118,602)], R=[(196,370),(840,288),(856,482),(196,576)], B=[(861,253),(907,249),(905,483),(864,484)], I=[(325,362),(322,545)], rim='#f2fbff', dark='#0a1526', ext='#1b3559', base='#152540',
   F=[[(392,604),(405,560),(425,535),(455,518),(500,530),(540,562),(552,620),(500,682),(380,692),(300,682),(278,600)]], S=[[(272,600),(287,660),(345,700),(430,684),(520,668),(546,620),(546,580),(604,566),(632,626),(700,594),(750,538),(740,500),(300,540)]]),
 'falcons': dict(T=[(114,399),(232,375),(210,618),(133,629)], R=[(226,396),(826,306),(842,494),(210,585)], B=[(850,273),(900,265),(886,483),(847,487)], I=[(346,380),(330,552)], rim='#fff0c4', dark='#07221a', ext='#8a6426',
   F=[[(512,330),(530,376),(562,330)]], S=[[(365,636),(400,640),(394,674),(434,672),(432,706),(470,700),(505,742),(540,700),(580,706),(575,672),(620,674),(612,640),(655,636),(590,555),(420,555)]]),
}
hx = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255.
def poly(shape, pts, ss=2):
    im = Image.new('L', (shape[1] * ss, shape[0] * ss)); ImageDraw.Draw(im).polygon([(x * ss, y * ss) for x, y in pts], fill=255)
    return np.asarray(im.resize((shape[1], shape[0]), Image.BOX)).astype(float) / 255
def grow(q, m):
    q = np.array(q, float); c = q.mean(0); u = (q[1] - q[0]) / np.linalg.norm(q[1] - q[0]); v = (q[3] - q[0]) / np.linalg.norm(q[3] - q[0]); s = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]])
    return [tuple(p + u * a * m + v * b * m) for p, (a, b) in zip(q, s)]
def matte(a, core, pieno):
    """Trasparenza: fondo scuro via, bagliori conservati, interno del disegno pieno."""
    h, w, _ = a.shape; yy, xx = np.mgrid[0:h, 0:w]; x, y = xx / w * 2 - 1, yy / h * 2 - 1
    e = (xx < 46) | (xx > w - 30) | (yy < 40) | (yy > h - 50); A = np.stack([np.ones_like(x), x, y, x * y, x * x, y * y], -1)
    bg = np.stack([A @ np.linalg.lstsq(A[e], a[e][:, c], rcond=None)[0] for c in range(3)], -1)
    dev = ((a - bg) / (1 - bg)).max(-1); al = np.clip((dev - .035) / .965, 0, 1)
    edge = (dev > .30) | core; solid = ndi.binary_fill_holes(ndi.binary_closing(np.pad(edge, 16), iterations=7) | ndi.binary_closing(np.pad((edge & ndi.binary_dilation(core, iterations=26)) | core, 16), iterations=13))[16:-16, 16:-16]; solid = ndi.binary_opening(solid, iterations=2)
    lb, n = ndi.label(solid); sz = ndi.sum(solid, lb, range(1, n + 1)); big = np.isin(lb, 1 + np.where(sz > 6000)[0]) | pieno
    s = ndi.gaussian_filter(ndi.binary_erosion(big, iterations=1).astype(float), .9); al2 = np.maximum(np.clip(al * 1.25, 0, 1), s)
    col = np.where(s[..., None] > .5, a, np.clip(bg + (a - bg) / np.maximum(al2, .02)[..., None], 0, 1)); col = np.where(al2[..., None] < .02, 0, col)
    return col, al2, big
def fill(a, M, darkthr):
    """Cancella le lettere: dentro M resta solo il fondo scuro della targa, sfumato."""
    L = a @ [.3, .59, .11]; lim = np.quantile(L[M > .5], darkthr); w = ((L < lim) & (M > .5)).astype(float); w = ndi.binary_erosion(w > 0, iterations=1).astype(float); o = np.zeros_like(a); W = np.zeros(L.shape)
    for s, k in ((10, 1.), (28, .05), (80, .002)):
        W += k * ndi.gaussian_filter(w, s); o += k * np.stack([ndi.gaussian_filter(a[..., c] * w, s) for c in range(3)], -1)
    return o / np.maximum(W, 1e-9)[..., None]
SS = 2
def glyphs(ch, H=420):
    f = ImageFont.truetype(FONT, 600); f.set_variation_by_axes([820]); m = ImageFont.Image.new('L', (900, 900)); d = ImageDraw.Draw(m); d.text((100, 700), ch, font=f, fill=255, anchor='ls')
    b = m.getbbox(); cap = f.getbbox('I', anchor='ls'); return np.asarray(m).astype(float) / 255, b, 700 + cap[1], 700 + cap[3]
def warp(src, box, q, shape, bow=0, u0=0., u1=1.):
    """Mette il rettangolo box della lettera dentro il quadrilatero q (bow = arco della targa)."""
    h, w = shape; x0, y0, x1, y1 = box; q = np.array(q, float); X0, Y0 = np.maximum(0, (q.min(0) - 20 - (0, bow)) * SS).astype(int); X1, Y1 = np.minimum((w, h), (q.max(0) + 20) * SS).astype(int); yy, xx = np.mgrid[Y0:Y1, X0:X1]; P = np.stack([(xx + .5) / SS, (yy + .5) / SS], -1).reshape(-1, 2)
    # inversa bilineare per iterazione
    u = np.full(len(P), .5); v = np.full(len(P), .5)
    for _ in range(5):
        top = q[0] + (q[1] - q[0]) * u[:, None]; bot = q[3] + (q[2] - q[3]) * u[:, None]; C = top + (bot - top) * v[:, None]
        if bow: uu = u0 + (u1 - u0) * u; C[:, 1] -= bow * 4 * uu * (1 - uu)
        e = P - C; du = (q[1] - q[0]) * (1 - v[:, None]) + (q[2] - q[3]) * v[:, None]; dv = bot - top
        if bow: du = du.copy(); du[:, 1] -= bow * 4 * (1 - 2 * uu) * (u1 - u0)
        D = du[:, 0] * dv[:, 1] - du[:, 1] * dv[:, 0]; u += (e[:, 0] * dv[:, 1] - e[:, 1] * dv[:, 0]) / D; v += (du[:, 0] * e[:, 1] - du[:, 1] * e[:, 0]) / D; u = np.clip(u, -1, 2); v = np.clip(v, -1, 2)
    m = ndi.map_coordinates(src, [y0 + v * (y1 - y0) - .5, x0 + u * (x1 - x0) - .5], order=1, cval=0); m *= (u > -.02) & (u < 1.02) & (v > -.08) & (v < 1.08)
    o = np.zeros((h, w)); O = np.zeros((h, w)); o[Y0:Y1, X0:X1] = m.reshape(yy.shape); O[Y0:Y1, X0:X1] = v.reshape(yy.shape); return o, O
def text(word, t, a, shape):
    """Lettere con riflesso metallico preso dalla I originale, filo chiaro, contorno scuro e spessore."""
    H, W = shape[0] * SS, shape[1] * SS; M = np.zeros((H, W)); V = np.zeros((H, W)); run = [c for c in word[1:-1]]; gl = {c: glyphs(c) for c in set(word) if c != ' '}
    wd = [(gl[c][1][2] - gl[c][1][0]) if c != ' ' else 110 for c in run]; gap = 26 if len(run) < 9 else 20; tot = sum(wd) + gap * (len(run) - 1); q = np.array(t['R'], float); bow = t.get('bow', 0)
    def put(c, q, bow=0, u0=0, u1=1, full=False):
        nonlocal M, V; s, b, y0, y1 = gl[c]; m, v = warp(s, (b[0], b[1] if full else y0, b[2], b[3] if full else y1), q, (H, W), bow, u0, u1); V = np.where(m > M, v, V); M = np.maximum(M, m)
    first = np.array(t['T'], float); fw = 1. if word[0] in 'TSD' else 1; put(word[0], [first[0] + (6, 0), first[1] - (10, -2), first[2] - (4, 0), first[3]], full=True)
    x = 0
    for c, w in zip(run, wd):
        if c != ' ':
            a0, a1 = x / tot, (x + w) / tot; L = lambda p, r, k: p + (r - p) * k; put(c, [L(q[0], q[1], a0), L(q[0], q[1], a1), L(q[3], q[2], a1), L(q[3], q[2], a0)], bow, a0, a1)
        x += w + gap
    put('!', t['B'], full=True)
    M = np.clip((ndi.gaussian_filter(M, 1.2) - .5) * 3 + .5, 0, 1); ins = ndi.distance_transform_edt(M > .5) / SS; out = ndi.distance_transform_edt(M <= .5) / SS
    (x0, y0), (x1, y1) = t['I']; n = 40; R = []
    for k in np.linspace(.03, .97, n): cx, cy = x0 + (x1 - x0) * k, y0 + (y1 - y0) * k; R.append(np.median(a[int(cy) - 2:int(cy) + 3, int(cx) - 9:int(cx) + 10].reshape(-1, 3), 0))
    R = ndi.gaussian_filter1d(np.array(R), 1.0, axis=0); xx = np.arange(W)[None] / SS; vv = np.clip(V + .035 * np.sin(xx / 41) + .02 * np.sin(xx / 17 + 1), 0, 1) * (n - 1); i = np.floor(vv).astype(int).clip(0, n - 2); f = (vv - i)[..., None]
    C = R[i] * (1 - f) + R[i + 1] * f; rng = np.random.default_rng(3); g = ndi.gaussian_filter(rng.random((H, W)), (3, 9)); g = (g - g.mean()) / g.std(); C = C * (1 + .018 * g[..., None])
    sd = ndi.gaussian_filter(np.minimum(ins, 9), 1.5); gy, gx = np.gradient(sd); bev = np.clip((-gx * .5 - gy * .85) * SS, -1, 1) * (ins < 9) * -1; C = C * (1 + .20 * bev[..., None]); C = np.clip(C, 0, 1)
    rim = hx(t['rim']); wr = 5.2 if t.get('neon') else 3.6; k = np.clip((wr - ins) * 1.2, 0, 1)[..., None]; C = C * (1 - k) + np.clip(rim * (1 + .10 * bev[..., None]), 0, 1) * k
    # spessore in basso a sinistra + contorno scuro
    ext = np.zeros((H, W)); N = 11
    for j in range(1, N * SS + 1, 2): ext = np.maximum(ext, np.roll(np.roll(M, j, 0), -int(j * .35), 1))
    oe = ndi.distance_transform_edt(ext <= .5) / SS; dk, ex = hx(t['dark']), hx(t['ext']); A = np.clip(5.5 - np.minimum(out, oe), 0, 1); base = np.broadcast_to(dk, (H, W, 3)).copy(); e2 = np.clip(ext * 1. - 0, 0, 1)[..., None] * .75; base = base * (1 - e2) + ex * e2
    near = np.clip(3.4 - out, 0, 1)[..., None]; base = base * (1 - near) + dk * near
    if t.get('line'): l = (np.clip(3.2 - out, 0, 1) * np.clip(out - .2, 0, 1))[..., None]; base = base * (1 - l) + hx(t['line']) * l
    col = base * (1 - M[..., None]) + C * M[..., None]; al = np.maximum(A, M)
    if t.get('neon'): gl2 = ndi.gaussian_filter(((ins < 5) * (M > .5)).astype(float), 9 * SS / 3) * 1.5; col = np.clip(col + gl2[..., None] * rim * .5, 0, 1); al = np.clip(np.maximum(al, gl2 * .8), 0, 1)
    dn = lambda z: z.reshape(shape[0], SS, shape[1], SS, -1).mean((1, 3)); al1 = dn(al)[..., 0]; return dn(col * al[..., None]) / np.maximum(al1, 1e-4)[..., None], al1
K = .70; meta = {}
def rgba(c, al): return Image.fromarray((np.clip(np.dstack([c, al]), 0, 1) * 255).round().astype(np.uint8), 'RGBA')
def small(im):  # riduzione con alfa premoltiplicata
    a = np.asarray(im).astype(np.float32) / 255; a[..., :3] *= a[..., 3:]; s = (round(im.width * K), round(im.height * K)); o = np.stack([np.asarray(Image.fromarray(a[..., c]).resize(s, Image.LANCZOS)) for c in range(4)], -1)
    o = np.clip(o, 0, 1); o[..., :3] = np.clip(o[..., :3] / np.maximum(o[..., 3:], 1 / 255), 0, 1); o[o[..., 3] < .012] = 0; return Image.fromarray((o * 255).round().astype(np.uint8), 'RGBA')
for n, t in T.items():
    if ONLY and n not in ONLY: continue
    a = np.asarray(Image.open(f'{SRC}/c_{n}.png').convert('RGB')).astype(float) / 255; sh = a.shape[:2]
    band = lambda m: np.maximum.reduce([poly(sh, grow(t[k], m)) for k in 'TRB']); bow = t.get('bow', 0)
    if bow: band0 = band; band = lambda m: np.maximum(band0(m), np.maximum(poly(sh, grow([(x, y - bow) for x, y in t['R']], m)), 0) * (np.arange(sh[1])[None] > 330) * (np.arange(sh[1])[None] < 700))
    col, al, big = matte(a, band(10) > .5, np.maximum.reduce([np.zeros(sh)] + [poly(sh, s) for s in t.get('S', [])]) > .5)
    P = band(26) > .5; P = P | np.roll(band(24) > .5, 22, 0); P = ndi.binary_closing(P, iterations=14)
    F = np.zeros(sh)
    for f in t['F']: F = np.maximum(F, poly(sh, f))
    Fs = ndi.gaussian_filter(F, .8); Ps = ndi.gaussian_filter(P.astype(float), 1.0); Pe = ndi.gaussian_filter(ndi.binary_erosion(P, iterations=7).astype(float), 1.0)
    pieces = {'dietro': rgba(col, al * (1 - Pe)), 'davanti': rgba(col, al * Fs) if t['F'] else None, 'tripla': rgba(col, al * Ps)}
    M = np.clip(band(9), 0, 1) * (1 - 0 * F); bgc = fill(a, M * (F < .05), .30 if 'base' not in t else .22)
    if 'base' in t: bgc = bgc * .35 + hx(t['base']) * .65
    Ms = ndi.gaussian_filter((M > .5).astype(float), 1.5)[..., None]; blank = col * (1 - Ms) + bgc * Ms; balpha = np.maximum(al * Ps, Ms[..., 0] * .999)
    for k, w in WORDS.items():
        if not w: continue
        tc, ta = text(w, t, a, sh); o = ta + balpha * (1 - ta); c = (tc * ta[..., None] + blank * (balpha * (1 - ta))[..., None]) / np.maximum(o, 1e-4)[..., None]; pieces[k] = rgba(c, o)
    # foglio unico
    items = [(k, small(im)) for k, im in pieces.items() if im]; X = []
    for k, im in items: b = im.getbbox(); X.append((k, im.crop(b), b))
    W = max(im.width for _, im, _ in X) + 4; y = 2; pos = {}
    for k, im, b in X: pos[k] = [2, y, im.width, im.height, b[0], b[1]]; y += im.height + 4
    S = Image.new('RGBA', (W, y)); [S.paste(im, (pos[k][0], pos[k][1])) for k, im, _ in X]; S.save(f'{OUT}/{n}.webp', quality=84, method=6, alpha_quality=88); meta[n] = pos
    import os; print(n, S.size, os.path.getsize(f'{OUT}/{n}.webp') // 1024, 'KB')
json.dump(meta, open(f'{OUT}/gridi{"_" + ONLY[0] if ONLY else ""}.json', 'w'))
