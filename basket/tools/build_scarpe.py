"""Scarpa da basket bassa, ricostruita dalle quattro viste dell'utente: suola scolpita a triangoli, graffi bianchi che scendono
nella suola, rete a maglia, collarino imbottito, linguetta e lacci veri. Coordinate: z 0 tacco .. 1 punta, y altezza, x + esterno.
uso da solo: python3 build_scarpe.py <uscita>   -> scarpa_graffio.webp, scarpa_classica.webp (maschere) e scarpa_n.webp (rilievo)"""
import sys, numpy as np
from scipy.interpolate import CubicSpline
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
# tau, suola x z, apertura x y z  (0 tacco, 1 punta, 2 tacco passando dall'interno)
TAB = np.array([
 [0.00, .000, .008, .000, .455, .048], [0.08, .062, .020, .046, .452, .056], [0.17, .105, .060, .090, .425, .082], [0.27, .126, .140, .117, .374, .135],
 [0.37, .127, .235, .124, .340, .205], [0.47, .124, .335, .119, .348, .285], [0.56, .130, .435, .103, .385, .365], [0.635, .142, .520, .079, .426, .430],
 [0.70, .154, .605, .062, .392, .492], [0.765, .162, .695, .054, .340, .575], [0.83, .158, .785, .049, .292, .655], [0.89, .138, .868, .043, .260, .722], [0.945, .092, .940, .027, .243, .768],
 [1.00, -.012, .985, .000, .238, .782], [1.055, -.098, .948, -.027, .243, .768], [1.11, -.146, .878, -.043, .260, .722], [1.17, -.168, .790, -.049, .292, .655], [1.235, -.170, .700, -.054, .340, .575],
 [1.30, -.152, .610, -.063, .392, .492], [1.365, -.126, .520, -.083, .426, .430], [1.44, -.108, .430, -.111, .385, .365], [1.53, -.102, .330, -.130, .348, .285], [1.63, -.108, .230, -.135, .340, .205],
 [1.73, -.110, .138, -.125, .374, .135], [1.83, -.094, .060, -.095, .425, .082], [1.92, -.056, .020, -.048, .452, .056], [2.00, .000, .008, .000, .455, .048]])
CS = CubicSpline(TAB[:, 0], TAB[:, 1:], bc_type='periodic')
ytop = lambda z: .150 + .020 * ss(z, .1, .9)
ybot = lambda z: .060 * np.clip((z - .76) / .24, 0, 1) ** 2 + .020 * np.clip((.07 - z) / .07, 0, 1) ** 2
norm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def loft(tau, t):
    """Tomaia: curva da bordo suola ad apertura, gonfia ai lati e tonda in punta."""
    q = CS(tau); d = CS(tau, 1); n = norm(np.stack([d[..., 1], -d[..., 0]], -1)); n = -n if np.ndim(tau) and False else n
    Bx, Bz = q[..., 0], q[..., 1]; n = np.stack([n[..., 0], n[..., 1]], -1); B = np.stack([Bx - .016 * n[..., 0], ytop(Bz) - .004, Bz - .016 * n[..., 1]], -1); O = q[..., 2:5]
    dy = (O - B)[..., 1]; w = ss(Bz, .72, .95); hv = O - B; up = np.zeros_like(B); up[..., 1] = 1; out = np.stack([n[..., 0], 0 * Bx, n[..., 1]], -1)
    c1 = (.40 + .28 * w)[..., None]; P1 = B + up * dy[..., None] * c1 + out * (.012 - .004 * w)[..., None]
    a = (.34 + .16 * w)[..., None]; b = (.34 - .14 * ss(Bz, .45, .70) - .12 * w)[..., None]; P2 = O - hv * np.array([1, 0, 1]) * a - up * dy[..., None] * b; t = np.asarray(t)[..., None]
    return (1 - t) ** 3 * B + 3 * (1 - t) ** 2 * t * P1 + 3 * (1 - t) * t * t * P2 + t ** 3 * O
# riquadri della texture: [u0, v0, u1, v1]
R_SOLE, R_UP, R_RIM, R_BOT, R_TON, R_LAC = (0, 0, 1, .22), (0, .225, 1, .625), (0, .632, 1, .684), (.004, .694, .60, .996), (.612, .694, .80, .996), (.812, .694, .996, .76)
class B:
    def __init__(s): s.P, s.T, s.U, s.I, s.n = [], [], [], [], 0
    def grid(s, P, UV, part, flip=False):
        r, c = P.shape[:2]; i = np.arange(r * c).reshape(r, c) + s.n; a, b, d, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
        t = np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, e], 1)]); t = t if flip else t[:, ::-1]; s.P.append(P.reshape(-1, 3)); s.U.append(UV.reshape(-1, 2)); s.T.append(t); s.I.append(np.full(len(t), part)); s.n += r * c
def cell(R, a, b): return np.stack([R[0] + (R[2] - R[0]) * a, R[1] + (R[3] - R[1]) * b], -1)
TON = CubicSpline(np.linspace(0, 1, 8), np.array([[.232, .770, .046], [.262, .705, .052], [.303, .628, .058], [.349, .550, .064], [.398, .484, .070], [.456, .436, .077], [.520, .404, .076], [.562, .396, .066]]))
def ton(u, v, off=0.):
    """Linguetta: v lungo, u da -1 a 1 di traverso."""
    q = TON(v); d = TON(v, 1); n = norm(np.stack([0 * q[..., 0], -d[..., 1], d[..., 0]], -1)); w = q[..., 2]; drop = .026 * u * u + .014 * u ** 4
    return np.stack([u * w - .004, q[..., 0], q[..., 1]], -1) + n * (off - drop)[..., None], n
def mesh(N=52, M=8):
    """Punti, triangoli, uv per angolo, parte di ogni triangolo, quota di gamba (linguetta)."""
    m = B(); tau = np.linspace(0, 2, N + 1); q = CS(tau); d = CS(tau, 1); n = norm(np.stack([d[:, 1], -d[:, 0]], 1)); x, z = q[:, 0], q[:, 1]; yt, yb = ytop(z), ybot(z)
    prof = [(-.034, 0., 0), (-.008, .10, 0), (.007, .30, 0), (.010, .55, 0), (.006, .80, 0), (-.001, .965, 0), (-.010, 1.0, 0), (-.018, .975, 0)]
    S = np.stack([np.stack([x + n[:, 0] * o, yb + (yt - yb) * k, z + n[:, 1] * o], 1) for o, k, _ in prof]); S[:, -1] = S[:, 0]; l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S[:, ::4], axis=0), axis=2).mean(1))]); l /= l[-1]
    u = tau / 2; m.grid(S, cell(R_SOLE, np.broadcast_to(u, (len(prof), N + 1)), np.broadcast_to(l[:, None], (len(prof), N + 1))), 0)
    # battistrada: anelli che si chiudono sull'asse
    e = S[0]; o = e[::-1]; ax = np.stack([(e[:, 0] + o[:, 0]) / 2, 0 * x, np.clip((e[:, 2] + o[:, 2]) / 2, .10, .88)], 1); K = [1, .72, .36, 0]; D = np.stack([ax + (e - ax) * np.array([k, 0, k]) for k in K]); D[..., 1] = ybot(D[..., 2]); D[0, :, 1] = e[:, 1]
    m.grid(D[::-1], cell(R_BOT, D[::-1][..., 2] * .98 + .01, (D[::-1][..., 0] + .19) / .38), 1)
    t = np.linspace(0, 1, M + 1); U = np.stack([loft(tau, np.full(N + 1, k)) for k in t]); U[:, -1] = U[:, 0]; m.grid(U, cell(R_UP, np.broadcast_to(u, U.shape[:2]), np.broadcast_to(t[:, None], U.shape[:2])), 2)
    # bordo imbottito e fodera, sottile lungo gli occhielli
    O = U[-1]; c = np.array([-.006, 0, .24]); od = O - c; od[:, 1] = 0; od = norm(od); fr = (ss(tau, .60, .72) * (1 - ss(tau, 1.28, 1.40)))[:, None]; side = np.stack([np.sign(O[:, 0] + 1e-9), 0 * x, 0 * x], 1); od = norm(od * (1 - fr) + side * fr * .9 + np.array([0, 0, 1]) * fr * ss(np.abs(tau - 1), .10, .0)[:, None]); k = 1.22 - .80 * fr
    ring = [(0, 0), (.008, .006), (.007, .019), (-.006, .028), (-.021, .025), (-.029, .010), (-.031, -.03), (-.026, -.15)]; Rr = np.stack([O + od * a * k + np.array([0, 1, 0]) * (b if b > 0 else b * np.where(fr[:, 0] > .5, .25, 1)[:, None]) * k for a, b in ring]); Rr[:, -1] = Rr[:, 0]; l = np.array([0, .10, .24, .40, .55, .68, .80, 1.])
    m.grid(Rr, cell(R_RIM, np.broadcast_to(u, Rr.shape[:2]), np.broadcast_to(l[:, None], Rr.shape[:2])), 3)
    # linguetta: davanti, dietro, e il bordo in cima
    vv = np.array([0, .14, .28, .42, .55, .67, .78, .88, .95, 1.]); uu = np.array([-1, -.84, -.45, 0, .45, .84, 1.]); G = list(np.meshgrid(uu, vv)); G[1] = G[1] - .055 * np.abs(G[0]) ** 2.4 * ss(G[1], .55, 1.); rt = lambda U_, V_: U_ * np.where(V_ > .88, np.sqrt(np.clip(1 - ((V_ - .88) / .135) ** 2, .0, 1)) * .30 + .70, 1); f, _ = ton(rt(*G), G[1]); g, _ = ton(rt(*G) * .94, G[1] * .99, -.017 * (1 - .55 * ss(G[1], .86, 1.)) * (1 - .5 * np.abs(G[0]) ** 3))
    m.grid(f, cell(R_TON, (G[0] + 1) / 2, G[1]), 4, True); m.grid(g, cell(R_RIM, .02 + .1 * (G[0] + 1) / 2, .55 + .12 * (1 - G[1])), 5)
    ed = np.concatenate([np.stack([f[:, 0], g[:, 0]])[:, :-1], np.stack([f[-1], g[-1]])[:, :-1], np.stack([f[::-1, -1], g[::-1, -1]])], 1); nn = ed.shape[1]; m.grid(ed[::-1], cell(R_RIM, np.broadcast_to(np.linspace(.02, .28, nn), (2, nn)), np.array([[.3], [.45]]) * np.ones((1, nn))), 5)
    for (P, V) in laces(): m.grid(P, V, 6)
    P, T, UV, I = np.concatenate(m.P), np.concatenate(m.T), np.concatenate(m.U), np.concatenate(m.I); leg = .34 * ss(P[:, 1], .33, .46) * ss(P[:, 2], .22, .36); tv = np.unique(T[(I == 4) | (I == 5)]); leg[tv] = .92 * ss(P[tv, 1], .35, .52)
    A = P[T]; ok = np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1) > 1e-9; T, I = T[ok], I[ok]; TU = UV[T]; vp = np.zeros(len(P), int); vp[T] = np.where(I == 5, 4, I)[:, None]; _, fi, inv = np.unique(np.concatenate([np.round(P * 2e4).astype(int), vp[:, None]], 1), axis=0, return_index=True, return_inverse=True); return P[fi], inv.ravel()[T], TU, I, leg[fi]
EY = np.linspace(.668, .925, 6)
def eyelet(k, side, t=.885): return loft(np.array([EY[k] if side > 0 else 2 - EY[k]]), np.array([t]))[0]
def laces():
    """Lacci piatti incrociati: ogni tratto esce da un occhiello, scavalca la linguetta e rientra in quello opposto."""
    L = []; W = .0155; H = .0060
    def strap(a, b, lift, n=7):
        s = np.linspace(0, 1, n + 1); p = a + (b - a) * s[:, None]; za = p[:, 2]; vg = np.linspace(0, 1, 60); cy, _ = ton(np.zeros(60), vg); o = np.argsort(cy[:, 2]); yc = np.interp(za, cy[o, 2], cy[o, 1]); arc = np.sin(np.pi * s); xm = 1 - (2 * s - 1) ** 2
        y = np.maximum(p[:, 1] + .010, (p[:, 1] + .010) * (1 - xm) + (yc + .008 + lift) * xm); y = np.maximum(y, (yc + .006 + lift) * ss(xm, .2, .6)); y[0] -= .018; y[-1] -= .018; c = np.stack([p[:, 0], y, za], 1)
        tg = norm(np.gradient(c, axis=0)); up = norm(np.array([0, .80, .60]) + np.stack([p[:, 0] * 5.5, 0 * s, 0 * s], 1)); w = norm(np.cross(tg, up)); up = np.cross(w, tg); pr = [(-1, -.1), (-.86, .8), (0, 1.12), (.86, .8), (1, -.1)]; w_ = np.where((s < .01) | (s > .99), .7, 1)[:, None]
        P = np.stack([c + w * W * i * w_ + up * H * j for i, j in pr]); ln = np.cumsum(np.concatenate([[0], np.linalg.norm(np.diff(c, axis=0), axis=1)])); ln = ln / .34
        L.append((P, cell(R_LAC, np.broadcast_to(ln, (5, n + 1)).clip(0, 1), np.broadcast_to(np.linspace(0, 1, 5)[:, None], (5, n + 1)))))
    strap(eyelet(5, 1), eyelet(5, -1), .002)
    for k in range(5, 0, -1): a = k % 2; strap(eyelet(k, 1), eyelet(k - 1, -1), .004 + .009 * a); strap(eyelet(k, -1), eyelet(k - 1, 1), .004 + .009 * (1 - a))
    return L

# ---------------------------------------------------------------- texture
def raster(P, T, UV, I, W, H):
    """Per ogni punto della texture: posizione sulla scarpa, parte, posizione dentro la parte."""
    pos = np.zeros((H, W, 3), np.float32); part = np.full((H, W), -1, np.int8); uvp = np.stack([UV[..., 0] * W, (1 - UV[..., 1]) * H], -1)
    for t in np.where(I != 5)[0]:
        a, b, c = uvp[t]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - 1.5).astype(int).clip(0); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + 1.5).astype(int); x1, y1 = min(x1, W), min(y1, H)
        if x1 <= x0 or y1 <= y0: continue
        D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(D) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); v = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / D; w = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / D; u = 1 - v - w; e = np.array([np.hypot(*(c - b)), np.hypot(*(c - a)), np.hypot(*(b - a))]) / abs(D); ins = (u > -e[0] * 1.5) & (v > -e[1] * 1.5) & (w > -e[2] * 1.5); core = (u >= 0) & (v >= 0) & (w >= 0)
        s = (slice(y0, y1), slice(x0, x1)); m = ins & ((part[s] < 0) | core); q = u[..., None] * P[T[t, 0]] + v[..., None] * P[T[t, 1]] + w[..., None] * P[T[t, 2]]; pos[s][m] = q[m]; part[s][m] = I[t]
    return pos, part
def claw(z, y, T, M, E, w0, w1, n=40):
    """Graffio: punta in T, passa per M (bordo della suola) e finisce in E. Torna distanza con segno (positiva dentro) e quanto si e' saliti."""
    T, M, E = map(np.array, (T, M, E)); C = 2 * M - (T + E) / 2; s = np.linspace(0, 1, n); c = (1 - s)[:, None] ** 2 * T + 2 * (s * (1 - s))[:, None] * C + s[:, None] ** 2 * E; best = np.full(z.shape, 9.); bs = np.zeros(z.shape); sm = ((M - T) @ (M - T)) ** .5 / (((M - T) @ (M - T)) ** .5 + ((E - M) @ (E - M)) ** .5)
    for i in range(n - 1):
        d = c[i + 1] - c[i]; k = np.clip(((z - c[i, 0]) * d[0] + (y - c[i, 1]) * d[1]) / (d @ d), 0, 1); r = np.hypot(z - c[i, 0] - k * d[0], y - c[i, 1] - k * d[1]); q = r < best; best = np.where(q, r, best); bs = np.where(q, s[i] + k * (s[i + 1] - s[i]), bs)
    w = np.where(bs < sm, w0 * np.clip(bs / sm, 0, 1) ** .85, w0 + (w1 - w0) * ss(bs, sm, 1)); return w - best, bs
LAT = [((.035, .150), (.085, .225), (.150, .330), .012, .020), ((.103, .076), (.190, .180), (.370, .330), .025, .034), ((.258, .047), (.325, .165), (.415, .345), .026, .030), ((.538, .041), (.503, .165), (.455, .345), .024, .024), ((.677, .053), (.632, .165), (.535, .320), .023, .017), ((.787, .070), (.735, .168), (.615, .300), .021, .014), ((.867, .078), (.822, .172), (.690, .270), .019, .012), ((.925, .165), (.875, .205), (.770, .250), .009, .010)]
MED = [((.100, .068), (.055, .160), (.030, .290), .020, .024), ((.310, .058), (.235, .160), (.110, .300), .024, .030), ((.408, .073), (.365, .165), (.245, .340), .024, .032), ((.500, .065), (.503, .165), (.470, .345), .024, .030), ((.570, .047), (.612, .162), (.585, .300), .023, .017), ((.663, .038), (.718, .160), (.680, .270), .022, .014), ((.765, .120), (.815, .180), (.775, .250), .015, .011)]
def tri(a, b, s):
    """Reticolo di triangoli: indice del triangolo e coordinate baricentriche."""
    u = a / s; v = b / (s * .8660254); u = u - v * .5; i, j = np.floor(u), np.floor(v); fu, fv = u - i, v - j; up = fu + fv < 1; p = np.where(up, fu, 1 - fu); q = np.where(up, fv, 1 - fv); return i, j, up, p, q, 1 - p - q
def facets(a, b, s):
    """Rilievo della suola: piramidi a tre facce inclinate a caso, con solchi tra l'una e l'altra."""
    i, j, up, p, q, r = tri(a, b, s); h = np.abs(np.sin(i * 12.9898 + j * 78.233 + up * 37.7) * 43758.5453) % 1; k = (h * 3).astype(int); m = np.minimum(np.minimum(p, q), r); t = np.choose(k, [p, q, r]); return np.minimum(m * 3.2, 1) ** .9 * .45 + t * .75 * ss(m, .0, .07), m
def paint(P, T, UV, I, model, W=2048, H=1024):
    pos, part = raster(P, T, UV, I, W, H); x, y, z = [pos[..., i].astype(np.float64) for i in range(3)]; lat = x + .006 > 0; ve = (1 - (np.arange(H)[:, None] + .5) / H) * np.ones((1, W)); ue = ((np.arange(W)[None] + .5) / W) * np.ones((H, 1)); px = 1 / 860
    R = np.zeros((H, W)); G = np.zeros((H, W)); S = np.ones((H, W)); h = np.zeros((H, W)); aa = lambda d, k=1.2: np.clip(d / (px * k) + .5, 0, 1); tau = ue * 2; tk = (ve - R_UP[1]) / (R_UP[3] - R_UP[1]); per = np.interp(tau, np.linspace(0, 2, 400), np.concatenate([[0], np.cumsum(np.hypot(*np.diff(CS(np.linspace(0, 2, 400))[:, :2], axis=0).T))]))
    d = np.full((H, W), -9.); ds = np.zeros((H, W)); side = (part == 0) | (part == 2)
    for L, q in ((LAT, side & lat), (MED, side & ~lat)):
        for c in L: a, b = claw(z[q], y[q], *c); o = d[q]; m = a > o; o[m] = a[m]; d[q] = o; e = ds[q]; e[m] = b[m]; ds[q] = e
    claws = aa(d)
    # ---- suola: fascia alta quasi liscia, sotto triangoli scolpiti
    so = part == 0; yt, yb = ytop(z), ybot(z); rel = np.clip((y - yb) / (yt - yb), 0, 1.02); f, m = facets(per, y - .004, .058); low = 1 - ss(rel, .60, .63); hi = .16 * (1 - low); hs = f * (low + hi) + .75 * ss(rel, .60, .64) * (1 - ss(rel, .985, 1.0)); win = np.zeros((H, W)); q = so & lat
    wz, wy = z - .406, y; bd = np.minimum(np.minimum(wy - .034, .122 - wy), (.068 - (wy - .034) * .62 - np.abs(wz)) * .85); bd = bd - .006 * np.abs(np.sin(wz * 120)) * ss(wy, .05, .09); win[q] = aa(bd[q]); ring = np.exp(-(np.maximum(-bd, 0) / .006) ** 2) * (bd < 0)
    if model == 'graffio': cs = claws * ss(ds, .0, .02); w = np.maximum(cs, win); G[so] = (1 - w)[so]; R[so] = 0; hs = hs * (1 - np.maximum(cs, win)) + cs * .55 + win * .18
    else: w = np.maximum(ss(rel, .60, .625), win); G[so] = (1 - w)[so]; hs = hs * (1 - win) + win * .18
    gr = ss(m, .0, .10) * low + (1 - low) * (.9 + .1 * ss(m, 0, .08)); shade = (.54 + .46 * gr) * (1 - .35 * np.exp(-((rel - .615) / .018) ** 2)) * (1 - .30 * ss(rel, .97, 1.0)) * (.80 + .20 * ss(rel, .0, .14)); shade = np.where(w > .5, np.maximum(shade, .90 - .25 * ss(rel, .97, 1)), shade) * (1 - .30 * ring * (so & lat)); S[so] = shade[so]; h[so] = (hs * .0095)[so]
    # ---- battistrada
    b = part == 1; f, m = facets(z + .002 * np.sin(x * 60), x, .070); nz = lambda a, s: np.abs(np.sin(a * s)) * .5 + np.abs(np.sin(a * s * 2.3 + 1)) * .3; pz = np.array([.10, .16, .22, .28, .33, .40, .46, .52, .58, .66, .70, .74]); c0 = np.interp(z, pz, [.012, .010, .004, .000, .004, -.004, -.006, -.006, -.010, -.018, -.020, -.010]); w0 = np.interp(z, pz, [.0, .022, .026, .022, .018, .050, .050, .046, .080, .088, .070, .0]); pd = w0 - np.abs(x - c0) + .012 * (nz(z, 55) - .4); pt = aa(pd) * (z > .10) * (z < .74); flat = ss(z, .345, .36) * (1 - ss(z, .535, .55)) * pt; G[b] = (1 - pt)[b]; hb = f * (1 - flat) + .25 * flat; S[b] = ((.50 + .50 * ss(m, 0, .10)) * (1 - flat) + .92 * flat)[b] * (1 - .45 * np.exp(-(pd / .0035) ** 2))[b]; h[b] = (hb * .011)[b]
    # ---- tomaia
    u = part == 2; kn = .5 + .5 * np.sin(per * 2 * np.pi * 150) * np.sin(tk * 2 * np.pi * 52 + (np.floor(per * 150) % 2) * np.pi); hh = np.clip((y - yt) / .24, 0, 1); toe = ss(z, .80, .95)
    # scaglie: archetti sfalsati, piu' scuri dentro
    sa, sb = .0215, .0135; rb = np.floor((y + toe * (z - .8) * -.35) / sb); ca = per / sa + .5 * (rb % 2); fa = ca - np.floor(ca) - .5; fb = (y + toe * (z - .8) * -.35) / sb - rb; rn = np.abs(np.sin(rb * 91.7 + np.floor(ca) * 47.3) * 9153.1) % 1; arc = fb - .30 - 1.1 * fa * fa * 1.6; sc = ss(arc, -.16, .02) * (1 - ss(arc, .10, .46)) * (1 - ss(np.abs(fa), .38, .5))
    fade = 1 - ss(hh, .30, 1.10); fade = fade * (1 - ss(tk, .58, .92) * ss(z, .55, .72)); fade = np.maximum(fade, .9 * toe * (1 - ss(tk, .40, .72))); heel = 1 - .45 * (1 - ss(z, .02, .12)); band = ss(-d, -.002, .010 + .012 * hh) * fade * heel; tip = ss(np.abs(tau - 1), .0, .02)
    if model == 'graffio': col = band * (.44 + .54 * sc + .08 * rn) * (1 - .25 * ss(hh, .3, .9)); hk = band * sc * -.9
    else:
        cap = ss(z - .30 * tk, .735, .740) * (1 - ss(tk, .50, .505)); cou = (1 - ss(z + .10 * np.sin(tk * 3), .165, .170)) * (1 - ss(tk, .80, .81)); sl = z + .30 * (y - .15); wv = ss(sl, .385, .390) * (1 - ss(sl, .585, .590)) * (1 - ss(tk, .955, .965)); gap = np.exp(-(np.minimum(np.abs(sl - .375), np.abs(sl - .600)) / .0022) ** 2); col = np.maximum(np.maximum(cap, cou), np.maximum(wv, .8 * gap)); hk = col * .35
    R[u] = col[u]; sh = (.93 + .07 * kn) * (1 - .42 * np.exp(-tk / .030)); sh = sh * (1 - .10 * band * sc)
    # cucitura e pannello del tallone
    hz = np.minimum(tau, 2 - tau) * np.interp(.0, [0, 1], [1, 1]); hx = np.abs(x); se = (np.minimum(tau, 2 - tau) < .25) & u; l1 = np.exp(-(hx / .0016) ** 2) * (y > .17); arcp = np.abs(y - (.335 + 9.5 * hx * hx)); l2 = np.exp(-(arcp / .0017) ** 2) * (hx < .098); ln = np.maximum(l1, l2) * se; R[u] = (R * (1 - .9 * se * ss(y, .335 + 9.5 * hx * hx - .004, .335 + 9.5 * hx * hx)))[u] if model == 'graffio' else R[u]; sh = sh * (1 - .38 * ln)
    # occhielli
    ey = np.zeros((H, W)); er = np.zeros((H, W))
    for k in range(6):
        for s in (1, -1): c = eyelet(k, s, .875); r = np.sqrt(((pos - c) ** 2).sum(-1)); ey = np.maximum(ey, aa(.0062 - r)); er = np.maximum(er, np.exp(-((r - .0098) / .0034) ** 2))
    edge = np.exp(-((1 - tk) / .035) ** 2) * (np.abs(tau - 1) < .36); R[u] = np.maximum(R, .62 * er)[u]; S[u] = (sh * (1 - .8 * ey) * (1 - .16 * edge))[u]; h[u] = (.0011 * kn + .0030 * hk + .0024 * er - .004 * ey - .0030 * ln + .0020 * edge)[u]
    # ---- bordo e fodera, linguetta, lacci
    r = part == 3; k = (ve - R_RIM[1]) / (R_RIM[3] - R_RIM[1]); fr = ss(np.abs(tau - 1), .34, .385); R[r] = (fr if model == 'graffio' else np.ones_like(fr))[r]; S[r] = (1 - .62 * ss(k, .60, 1.0) - .12 * np.exp(-(k / .05) ** 2))[r]; h[r] = (.0003 * np.sin(ue * W * .9) * np.sin(ve * H * .9))[r]
    t = part == 4; a = (ue - R_TON[0]) / (R_TON[2] - R_TON[0]) * 2 - 1; v = (ve - R_TON[1]) / (R_TON[3] - R_TON[1]); bord = np.maximum(ss(np.abs(a), .895, .905), ss(v + .055 * np.abs(a) ** 2.4, .962, .968)) * ss(v, .5, .52); kt = .5 + .5 * np.sin(a * 190) * np.sin(v * 260); lx, ly = a * .070, (v - .825) * .36; rr = np.hypot(lx, ly); ln_ = lambda q: np.exp(-(q / .0022) ** 2); logo = np.maximum(ln_(rr - .024), np.maximum.reduce([ln_(lx), ln_(ly), ln_(np.hypot(lx - .036, ly) - .024), ln_(np.hypot(lx + .036, ly) - .024)]) * (rr < .024)); R[t] = bord[t]; S[t] = ((.93 + .07 * kt) * (.62 + .38 * ss(v, .42, .72)) * (1 - .16 * logo) * (1 - .25 * np.exp(-((np.abs(a) - .90) / .02) ** 2) * (v > .5)))[t]; h[t] = (.0008 * kt + .0022 * bord + .0026 * logo)[t]
    l = part == 6; a = (ue - R_LAC[0]) / (R_LAC[2] - R_LAC[0]); v = (ve - R_LAC[1]) / (R_LAC[3] - R_LAC[1]); we = .5 + .5 * np.sin(a * 420 + np.abs(v - .5) * 9); S[l] = ((.86 + .14 * we) * (.72 + .28 * ss(.5 - np.abs(v - .5), .0, .16)))[l]; h[l] = (.0009 * we)[l]
    return pos, part, R, G, S, h
def normals(pos, part, h, k=1.):
    from scipy import ndimage as nd
    bad = part < 0; gx = np.zeros_like(h); gy = np.zeros_like(h); e = lambda a, ax: (np.roll(a, -1, ax) - np.roll(a, 1, ax)) / 2; du = np.linalg.norm(e(pos, 1), axis=-1); dv = np.linalg.norm(e(pos, 0), axis=-1); ok = (part == np.roll(part, 1, 0)) & (part == np.roll(part, -1, 0)) & (part == np.roll(part, 1, 1)) & (part == np.roll(part, -1, 1)) & ~bad; gx = np.where(ok, e(h, 1) / np.clip(du, 2e-4, None), 0); gy = np.where(ok, -e(h, 0) / np.clip(dv, 2e-4, None), 0); n = np.stack([-gx * k, -gy * k, np.ones_like(h)], -1); n[..., :2] = np.clip(n[..., :2], -1.6, 1.6); return norm(n)
def pad(a, part):
    from scipy import ndimage as nd
    i = nd.distance_transform_edt(part < 0, return_distances=False, return_indices=True); return a[i[0], i[1]]
def bake1(a):
    from PIL import Image
    out, model = a; g = mesh(128, 24)[:4]; pos, part, R, G, S, h = paint(*g, model); save = lambda A, n, q: (lambda im: (im.save(f'{out}/{n}.webp', quality=q, method=6), im.resize((1024, 512), Image.LANCZOS).save(f'{out}/{n}_m.webp', quality=q - 2, method=6)))(Image.fromarray((A * 255).round().astype(np.uint8)))
    save(pad(np.clip(np.stack([R, G, S / 1.05], -1), 0, 1), part), 'scarpa_' + model, 90)
    if model == 'graffio': save(pad(normals(pos, part, h), part) * .5 + .5, 'scarpa_n', 86)
def bake(out):
    from multiprocessing import Pool
    with Pool(2) as p: p.map(bake1, [(out, 'graffio'), (out, 'classica')])
if __name__ == '__main__': bake(sys.argv[1])
