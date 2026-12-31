#!/usr/bin/env python3
"""Genera assets/players.json + texture a partire dai dati CC0 di MakeHuman.

Uso:  python3 tools/build_characters.py <makehuman/data> <makehuman-data npm/public/data> <cartella di uscita>

Tutte le parti (corpo, canotta, pantaloncini, calze, capelli...) condividono lo
stesso scheletro e gli stessi "morph" (etnia, corporatura, altezza, viso), cosi'
il gioco puo' creare giocatori diversi sommando le differenze in fase di caricamento.
"""
import base64, json, os, sys, gzip, glob
import numpy as np
from PIL import Image, ImageFilter
from scipy import sparse
from scipy.spatial import cKDTree

MH, NPM, OUT = sys.argv[1:4]   # aggiungi --solo-geometria per saltare le texture
os.makedirs(OUT, exist_ok=True)
S = 0.1  # decimetri -> metri

# ------------------------------------------------------------------ base mesh
V, VT, faces, fuv, fgrp = [], [], [], [], []
g = None
for l in open(f'{MH}/3dobjs/base.obj'):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
    elif p[0] == 'g': g = p[1]
    elif p[0] == 'f':
        a = [q.split('/') for q in p[1:]]
        faces.append([int(q[0]) - 1 for q in a]); fuv.append([int(q[1]) - 1 for q in a]); fgrp.append(g)
V = np.array(V); VT = np.array(VT)
fgrp = np.array(fgrp)
NV = len(V)

def target(path):
    d = np.zeros((NV, 3))
    for l in open(f'{MH}/targets/{path}.target'):
        if l[0] == '#' or not l.strip(): continue
        p = l.split(); d[int(p[0])] = [float(x) for x in p[1:4]]
    return d
_tc = {}
def T(path):
    if path not in _tc:
        _tc[path] = target(path) if os.path.exists(f'{MH}/targets/{path}.target') else np.zeros((NV, 3))
    return _tc[path]

def tri(v, lo, mid, hi):
    return {hi: max(0, v * 2 - 1), lo: max(0, 1 - v * 2), mid: 1 - max(0, v * 2 - 1) - max(0, 1 - v * 2)}

def macro(gender='male', race='african', muscle=.72, weight=.45, height=.6, prop=.9):
    P = V.copy(); A = 'young'; M = 'macrodetails'
    P += T(f'{M}/{race}-{gender}-{A}')
    mu = tri(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle'); we = tri(weight, 'minweight', 'averageweight', 'maxweight')
    he = tri(height, 'minheight', '', 'maxheight'); pr = tri(prop, 'uncommonproportions', '', 'idealproportions')
    for a, x in mu.items():
        for b, y in we.items():
            if x * y == 0: continue
            P += T(f'{M}/universal-{gender}-{A}-{a}-{b}') * x * y
            for c, z in he.items():
                if c and z: P += T(f'{M}/height/{gender}-{A}-{a}-{b}-{c}') * x * y * z
            for c, z in pr.items():
                if c and z: P += T(f'{M}/proportions/{gender}-{A}-{a}-{b}-{c}') * x * y * z
    return P

base = macro()
def fm(**kw):
    return sum(T(k.replace('__', '/').replace('_', '-')) * v for k, v in kw.items())
def lr(name, v):  # target simmetrici sinistra/destra
    d, n = name.split('/'); return (T(f'{d}/l-{n}') + T(f'{d}/r-{n}')) * v

MORPHS = {
    'caucasian': macro(race='caucasian') - base,
    'asian': macro(race='asian') - base,
    'female': macro(gender='female', muscle=.68, weight=.44, height=.55) - base,
    'slim': macro(muscle=.55, weight=.3) - base,
    'strong': macro(muscle=.95, weight=.62) - base,
    'tall': macro(height=.95) - base,
    'faceLong': fm(head__head_rectangular=.5, head__head_scale_vert_incr=.25, chin__chin_height_incr=.4),
    'faceRound': fm(head__head_round=.7, head__head_fat_incr=.45) + lr('cheek/cheek-volume-incr', .5),
    'faceSquare': fm(head__head_square=.6, chin__chin_width_incr=.6, chin__chin_bones_incr=.5) + lr('cheek/cheek-bones-incr', .4),
    'noseWide': fm(nose__nose_scale_horiz_incr=.6, nose__nose_flaring_incr=.4),
    'noseLong': fm(nose__nose_scale_depth_incr=.5, nose__nose_hump_incr=.5, nose__nose_scale_vert_incr=.3),
    'lips': fm(mouth__mouth_lowerlip_volume_incr=.5, mouth__mouth_upperlip_volume_incr=.5, mouth__mouth_scale_horiz_incr=.25),
}
# correzioni: donna + etnia non e' la somma dei due morph (altrimenti il viso si deforma)
_f = dict(gender='female', muscle=.68, weight=.44, height=.55)
MORPHS['femAsian'] = macro(race='asian', **_f) - base - MORPHS['asian'] - MORPHS['female']
MORPHS['femCauc'] = macro(race='caucasian', **_f) - base - MORPHS['caucasian'] - MORPHS['female']
MN = list(MORPHS)

# --------------------------------------------------------------- scheletro
rig = json.load(open(f'{MH}/rigs/default.mhskel'))
wj = json.load(open(f'{MH}/rigs/default_weights.mhw'))['weights']
RB = [('root', None, None)]
def add(n, par, src): RB.append((n, par, src))
RB = []
add('hips', None, ['root', 'pelvis.L', 'pelvis.R', 'spine05'])
add('spine1', 'hips', ['spine04']); add('spine2', 'spine1', ['spine03'])
add('chest', 'spine2', ['spine02', 'spine01', 'breast.L', 'breast.R'])
add('neck', 'chest', ['neck01', 'neck02', 'neck03']); add('head', 'neck', ['head'])
for s in 'LR':
    add(f'clav{s}', 'chest', [f'clavicle.{s}'])
    add(f'uarm{s}', f'clav{s}', [f'shoulder01.{s}', f'upperarm01.{s}', f'upperarm02.{s}'])
    add(f'farm{s}', f'uarm{s}', [f'lowerarm01.{s}'])
    add(f'ftw{s}', f'farm{s}', [f'lowerarm02.{s}'])
    add(f'hand{s}', f'farm{s}', [f'wrist.{s}'] + [f'metacarpal{i}.{s}' for i in range(1, 5)])
    add(f'thA{s}', f'hand{s}', [f'finger1-1.{s}', ]); add(f'thB{s}', f'thA{s}', [f'finger1-2.{s}', f'finger1-3.{s}'])
    add(f'inA{s}', f'hand{s}', [f'finger2-1.{s}']); add(f'inB{s}', f'inA{s}', [f'finger2-2.{s}', f'finger2-3.{s}'])
    add(f'miA{s}', f'hand{s}', [f'finger{i}-1.{s}' for i in (3, 4, 5)])
    add(f'miB{s}', f'miA{s}', [f'finger{i}-{j}.{s}' for i in (3, 4, 5) for j in (2, 3)])
    add(f'uleg{s}', 'hips', [f'upperleg01.{s}', f'upperleg02.{s}'])
    add(f'lleg{s}', f'uleg{s}', [f'lowerleg01.{s}', f'lowerleg02.{s}'])
    add(f'foot{s}', f'lleg{s}', [f'foot.{s}'] + [f'metatarsals.{s}'])
    add(f'toe{s}', f'foot{s}', [])
BN = [b[0] for b in RB]; BI = {n: i for i, n in enumerate(BN)}
smap = {s: n for n, p, src in RB for s in src}
def red(b):
    x = b
    while x is not None:
        if x in smap: return BI[smap[x]]
        if x.startswith('toe') or x.startswith('metatarsal'):
            sd = x[-1]; return BI[('toe' if x.startswith('toe') else 'foot') + sd]
        x = rig['bones'][x]['parent']
    return 0
W = np.zeros((NV, len(BN)))
for b, l in wj.items():
    k = red(b)
    for v, x in l: W[v, k] += x
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

J = rig['joints']
HEADJ = {}
first = {'hips': 'root', 'spine1': 'spine04', 'spine2': 'spine03', 'chest': 'spine02', 'neck': 'neck01', 'head': 'head'}
for s in 'LR':
    first.update({f'clav{s}': f'clavicle.{s}', f'uarm{s}': f'upperarm01.{s}', f'farm{s}': f'lowerarm01.{s}', f'ftw{s}': f'lowerarm02.{s}',
                  f'hand{s}': f'wrist.{s}', f'thA{s}': f'finger1-1.{s}', f'thB{s}': f'finger1-2.{s}', f'inA{s}': f'finger2-1.{s}', f'inB{s}': f'finger2-2.{s}',
                  f'miA{s}': f'finger3-1.{s}', f'miB{s}': f'finger3-2.{s}', f'uleg{s}': f'upperleg01.{s}', f'lleg{s}': f'lowerleg01.{s}', f'foot{s}': f'foot.{s}', f'toe{s}': f'toe2-1.{s}'})
EXTRA = {}
for s in 'LR':
    EXTRA[f'inEnd{s}'] = rig['bones'][f'finger2-3.{s}']['tail']; EXTRA[f'miEnd{s}'] = rig['bones'][f'finger3-3.{s}']['tail']
    EXTRA[f'thEnd{s}'] = rig['bones'][f'finger1-3.{s}']['tail']; EXTRA[f'toeEnd{s}'] = rig['bones'][f'toe2-3.{s}']['tail'] if f'toe2-3.{s}' in rig['bones'] else rig['bones'][f'toe2-2.{s}']['tail']
    EXTRA[f'eye{s}'] = rig['bones'][f'eye.{s}']['head']; EXTRA[f'pinky{s}'] = rig['bones'][f'finger5-1.{s}']['head']
EXTRA['headTop'] = rig['bones']['head']['tail']
def joints(P):
    return np.array([P[J[rig['bones'][first[n]]['head']]].mean(0) for n in BN] + [P[J[e]].mean(0) for e in EXTRA.values()])

# suolo e centro comune
bodyV = np.unique(np.concatenate([faces[i] for i in np.where(fgrp == 'body')[0]]))
def norm(P):
    P = P.copy(); P[:, 1] -= P[bodyV, 1].min(); return P * S
B0 = norm(base); MD = {n: norm(base + d) - B0 for n, d in MORPHS.items()}
print('altezza base', B0[bodyV, 1].max(), {n: round((B0 + d)[bodyV, 1].max(), 3) for n, d in MD.items()})
STATES = [B0] + [B0 + MD[n] for n in MN]
JS = [joints(P) for P in STATES]
jb = {n: JS[0][i] for i, n in enumerate(BN + list(EXTRA))}
print({k: np.round(v, 3).tolist() for k, v in jb.items() if not k.endswith('R')})

# --------------------------------------------------------------- utilita' mesh
def adjacency(F, n):
    e = np.concatenate([np.stack([[f[i] for f in F for i in range(len(f))], [f[(i + 1) % len(f)] for f in F for i in range(len(f))]], 1)])
    e = np.unique(np.sort(e, 1), axis=0)
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); A = (A + A.T).tocsr()
    d = np.maximum(np.asarray(A.sum(1)).ravel(), 1); return sparse.diags(1 / d) @ A
def tris(F): return np.array([[f[0], f[i], f[i + 1]] for f in F for i in range(1, len(f) - 1)])
def vnormals(P, Tr):
    n = np.cross(P[Tr[:, 1]] - P[Tr[:, 0]], P[Tr[:, 2]] - P[Tr[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, Tr[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

bf = np.where(fgrp == 'body')[0]
BF = [faces[i] for i in bf]; BFU = [fuv[i] for i in bf]
BT = tris(BF); ADJ = adjacency(BF, NV)
N0 = vnormals(B0, BT)
def sm(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

arm = W[:, [i for i, n in enumerate(BN) if n[:-1] in ('uarm', 'farm', 'ftw', 'hand', 'thA', 'thB', 'inA', 'inB', 'miA', 'miB')]].sum(1)

# ------------------------------------------------------------ funzioni di taglio
# f>0 dentro il capo; sempre calcolate sulla posa base, quindi uguali per tutti i morph
X, Y, Z = B0.T
shY = jb['uarmL'][1]; shX = abs(jb['uarmL'][0]); nkY = jb['neck'][1]
hipY = jb['ulegL'][1]; knY = jb['llegL'][1]; anY = jb['footL'][1]
def smooth_field(f, n):
    for _ in range(n): f = .5 * f + .5 * (ADJ @ f)
    return f
def f_jersey():
    ax = np.abs(X)
    armpit = shY - .135
    edge = shX * 1.0 - .034 * sm(Y, armpit - .03, armpit + .07)      # bordo giromanica
    fa = edge - ax
    fa = np.where(Y < armpit, np.maximum(fa, (armpit - Y) * .9 - .004), fa)
    fa = np.minimum(fa, (.55 - smooth_field(arm, 3)) * .13)
    front = Z > jb['neck'][2] - .01
    cy = nkY + .035
    r = np.where(front, np.hypot(X / .084, (Y - cy) / .125), np.hypot(X / .084, (Y - cy) / .055))
    fn = np.where(Y > cy, -.05, (r - 1) * .085)
    fh = Y - (hipY + .045)
    return smooth_field(np.minimum(np.minimum(fa, fn), fh), 2)
def f_shorts():
    top = hipY + .125 - Y; hem = Y - (knY + .035)
    return np.minimum(np.minimum(top, hem), (.5 - arm) * .3)
def seg_side(P, s): return P[:, 0] * (1 if s == 'L' else -1) > 0
def limb_t(a, b):
    d = jb[b] - jb[a]; return ((B0 - jb[a]) @ d) / (d @ d), np.linalg.norm(d)
def f_sock(h):
    return (anY + h) - Y
def f_limb(a, b, t0, t1, bones, thr=.5):
    t, L = limb_t(a, b); w = W[:, [BI[x] for x in bones]].sum(1)
    return np.minimum(np.minimum(t - t0, t1 - t) * L, (w - thr) * .2)

def clip(F, FU, f, uvs):
    """Taglia i poligoni sull'isolinea f=0. Restituisce triangoli su vertici (a,b,t) nuovi."""
    vid, src = {}, []
    def key(a, b, t):
        k = (a, b) if a != b else (a, a)
        if k not in vid: vid[k] = len(src); src.append((a, b, t))
        return vid[k]
    tr, tu = [], []
    for F1, U1 in zip(F, FU):
        fv = f[F1]
        if (fv <= 0).all(): continue
        out, ou = [], []
        n = len(F1)
        for i in range(n):
            a, b = F1[i], F1[(i + 1) % n]; ua, ub = uvs[U1[i]], uvs[U1[(i + 1) % n]]
            if f[a] > 0: out.append(key(a, a, 0.)); ou.append(ua)
            if (f[a] > 0) != (f[b] > 0):
                t = f[a] / (f[a] - f[b])
                if a < b: out.append(key(a, b, t))
                else: out.append(key(b, a, 1 - t))
                ou.append(ua * (1 - t) + ub * t)
        for i in range(1, len(out) - 1):
            tr.append([out[0], out[i], out[i + 1]]); tu.append([ou[0], ou[i], ou[i + 1]])
    src = np.array(src); a, b, t = src[:, 0].astype(int), src[:, 1].astype(int), src[:, 2]
    return a, b, t, np.array(tr), np.array(tu)

# -------------------------------------------------------------- panneggio
def drape_torso(P, N, ease):
    """Canotta: segue il corpo sulle spalle, poi cade morbida dal petto."""
    Q = P + N * ease
    cx = 0; cz = np.interp(P[:, 1], [hipY, jb['spine2'][1], shY], [jb['hips'][2] + .005, jb['spine2'][2] + .03, jb['chest'][2] + .03])
    ang = np.arctan2(P[:, 0] - cx, P[:, 2] - cz); r = np.hypot(P[:, 0] - cx, P[:, 2] - cz)
    tors = (arm < .35) & (P[:, 1] > hipY - .05) & (P[:, 1] < shY - .02)
    nb = 48; hs = np.linspace(hipY - .05, shY - .02, 40); R = np.zeros((40, nb))
    idx = np.where(tors)[0]
    for i, h in enumerate(hs):
        m = idx[np.abs(P[idx, 1] - h) < .025]
        if len(m) < 8: continue
        o = np.argsort(ang[m]); a = ang[m][o]; rr = r[m][o]
        g = np.linspace(-np.pi, np.pi, nb, endpoint=False)
        R[i] = np.interp(g, np.concatenate([a - 2 * np.pi, a, a + 2 * np.pi]), np.concatenate([rr] * 3))
    H = R.copy()
    for i in range(38, -1, -1): H[i] = np.maximum(R[i], H[i + 1] * .987)
    for _ in range(3): H = (H + np.roll(H, 1, 1) + np.roll(H, -1, 1)) / 3
    gi = (ang + np.pi) / (2 * np.pi) * nb; i0 = np.floor(gi).astype(int) % nb; ft = gi - np.floor(gi)
    hi = np.clip((P[:, 1] - hs[0]) / (hs[1] - hs[0]), 0, 38.999); h0 = hi.astype(int); fh = hi - h0
    S2 = lambda h: H[h, i0] * (1 - ft) + H[h, (i0 + 1) % nb] * ft
    want = S2(h0) * (1 - fh) + S2(h0 + 1) * fh + ease
    blend = sm(shY - P[:, 1], .10, .20) * (arm < .5)
    rn = np.maximum(r, want * 1.0)
    k = np.where(r > 1e-4, rn / np.maximum(r, 1e-4), 1); k = 1 + (k - 1) * blend
    Q[:, 0] = Q[:, 0] * k; Q[:, 2] = cz + (Q[:, 2] - cz) * k
    return Q

def drape_shorts(P, N, jj):
    Q = P + N * .006
    hY, kY = jj['ulegL'][1], jj['llegL'][1]
    side = np.sign(P[:, 0]); side[side == 0] = 1
    for s, sg in (('L', 1), ('R', -1)):
        m = P[:, 0] * sg > -1e-6
        u = np.clip((hY - P[:, 1]) / (hY - kY), 0, 1.2)
        ax = jj[f'uleg{s}'][0] + (jj[f'lleg{s}'][0] - jj[f'uleg{s}'][0]) * u + sg * .006
        az = jj[f'uleg{s}'][2] + (jj[f'lleg{s}'][2] - jj[f'uleg{s}'][2]) * u + .004
        dx, dz = P[:, 0] - ax, P[:, 2] - az; r = np.hypot(dx, dz) + 1e-6
        ang = np.arctan2(dz, dx)
        fl = .112 + .017 * u + .006 * np.sin(ang * 3 + 1) + .004 * np.sin(ang * 5 + sg)
        want = np.maximum(r + .012 + .008 * u, fl)
        k = sm(hY - P[:, 1], -.02, .12)
        rn = r + (want - r) * k
        nx = ax + dx / r * rn; nz = az + dz / r * rn
        nx = np.where(sg * nx < .004, sg * (.004 + .0 * nx), nx)
        kk = k > 0
        q = m & kk
        Q[q, 0] = nx[q]; Q[q, 2] = nz[q]
        # fianchi e glutei: cade dritto
    k = 1 - sm(hY - P[:, 1], -.02, .12)
    Q += N * (.012 * k)[:, None]
    return Q

def relax(Q, F_adj, it, lam=.5, keep=None):
    for _ in range(it):
        d = (F_adj @ Q) - Q
        if keep is not None: d = d * keep[:, None]
        Q = Q + lam * d
    return Q

parts = {}
def pack_weights(w):
    o = np.argsort(-w, 1)[:, :4]; x = np.take_along_axis(w, o, 1); x /= np.maximum(x.sum(1, keepdims=True), 1e-9)
    q = np.round(x * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    return o.astype(np.uint8), q.astype(np.uint8)
def finish(name, Pstates, w, Tr, TU, attr=None, morphs=True):
    """Pstates: lista di posizioni (base + un elemento per morph). TU: uv per angolo. attr: float per vertice."""
    P = np.stack(Pstates)
    used = np.unique(Tr); re = -np.ones(P.shape[1], int); re[used] = np.arange(len(used))
    P = P[:, used]; w = w[used]; Tr = re[Tr]; attr = None if attr is None else attr[used]
    # vertici di rendering = (posizione, uv)
    k = np.concatenate([Tr.reshape(-1, 1), np.round(TU.reshape(-1, 2) * 65535)], 1).astype(np.int64)
    u, inv = np.unique(k, axis=0, return_inverse=True)
    wi, wq = pack_weights(w)
    parts[name] = dict(P=P, wi=wi, wq=wq, pidx=u[:, 0], uv=np.clip(u[:, 1:], 0, 65535), idx=inv.reshape(-1, 3), attr=attr)
    print(f'{name:12s} pos {len(used):6d}  vtx {len(u):6d}  tri {len(Tr):6d}')

def garment(name, f, state_fn, w, uvfn=None, F=BF, FU=BFU, attr=None):
    a, b, t, Tr, TU = clip(F, FU, f, VT); t = t[:, None]
    lerp = lambda A: A[a] * (1 - t) + A[b] * t
    Ps = [lerp(state_fn(P, i)) for i, P in enumerate(STATES)]
    if uvfn is not None: TU = uvfn(Ps[0], Tr)
    at = np.zeros(len(a))
    if attr is not None:
        e = np.sort(np.concatenate([Tr[:, [0, 1]], Tr[:, [1, 2]], Tr[:, [2, 0]]]), 1); eu, c = np.unique(e, axis=0, return_counts=True); eb = eu[c == 1]
        P0 = Ps[0]; tt = np.linspace(0, 1, 9)[:, None, None]; pts = (P0[eb[:, 0]] * (1 - tt) + P0[eb[:, 1]] * tt).reshape(-1, 3)
        at = cKDTree(pts).query(P0)[0]; at[np.unique(eb)] = 0
    finish(name, Ps, lerp(w), Tr, TU, at)

# nuovo peso liscio per i capi
def smooth_w(w, n):
    for _ in range(n): w = .5 * w + .5 * (ADJ @ w)
    return w

fj = f_jersey(); fs = f_shorts()
JST = [dict(zip(BN + list(EXTRA), j)) for j in JS]

def jersey_state(P, i):
    N = vnormals(P, BT)
    for _ in range(3): N = .5 * N + .5 * (ADJ @ N)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    Q = drape_torso(P, N, .0075)
    keep = sm(fj, .0, .03) * (arm < .6)
    Q = relax(Q, ADJ, 10, .5, keep)
    # non deve mai entrare nel corpo
    d = ((Q - P) * N).sum(1); Q += N * np.maximum(0, .006 - d)[:, None]
    wy = JST[i]['ulegL'][1] + .125                       # girovita: la canotta si stringe ed entra nei pantaloncini
    tuck = sm(wy + .055 - P[:, 1], 0, .06)[:, None]
    return Q * (1 - tuck) + (P + N * .003) * tuck
def cyl_uv(P, Tr):
    cz = jb['spine2'][2] + .02
    a = np.arctan2(P[:, 0], P[:, 2] - cz) / (2 * np.pi)  # 0 davanti, +-.5 dietro
    y0, y1 = hipY - .05, nkY + .04
    v = (P[:, 1] - y0) / (y1 - y0)
    U = a[Tr]; ref = U[:, :1]
    back = np.abs(U).mean(1) > .25
    # davanti: u 0..0.5 ; dietro: u 0.5..1 (proiezione piana, niente deformazioni del numero)
    fr = .25 + P[:, 0][Tr]; bk = .75 - P[:, 0][Tr]
    u = np.where(back[:, None], bk, fr)
    return np.stack([np.clip(u, .001, .999), np.clip(v[Tr], 0, 1)], -1)
garment('jersey', fj, jersey_state, smooth_w(W, 3), cyl_uv, attr=np.minimum(fj, .2))

SW = W.copy()
for s in 'LR':
    for c in ('lleg', 'foot', 'toe'): SW[:, BI['uleg' + s]] += SW[:, BI[c + s]]; SW[:, BI[c + s]] = 0
SW = smooth_w(SW, 10)
def shorts_state(P, i):
    N = vnormals(P, BT)
    for _ in range(4): N = .5 * N + .5 * (ADJ @ N)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    Q = drape_shorts(P, N, JST[i])
    keep = sm(fs, -.03, .02) * (Y < hipY + .11)
    Q = relax(Q, ADJ, 8, .5, keep)
    d = ((Q - P) * N).sum(1); Q += N * np.maximum(0, .010 - d)[:, None]
    return Q
def shorts_uv(P, Tr):
    y0, y1 = knY, hipY + .14
    v = (P[:, 1] - y0) / (y1 - y0)
    zc = jb['ulegL'][2] + .01
    side = P[:, 0][Tr].mean(1) > 0
    # svolgo ogni gamba: u=0 interno davanti ... 
    cx = np.where(side, 1, -1)[:, None] * abs(jb['llegL'][0] + jb['ulegL'][0]) / 2
    a = np.arctan2((P[:, 0][Tr] - cx) * np.where(side, 1, -1)[:, None], P[:, 2][Tr] - zc) / (2 * np.pi)  # 0 davanti, .25 esterno, .5 dietro
    am = a.mean(1, keepdims=True); a = np.where(a - a[:, :1] > .5, a - 1, np.where(a - a[:, :1] < -.5, a + 1, a))
    m = a.mean(1, keepdims=True); a = np.where(m < -.25, a + 1, a)          # intervallo -.25 .. .75
    u = (a + .25) * .5 + np.where(side, 0, .5)[:, None]
    return np.stack([np.clip(u, .001, .999), np.clip(v[Tr], 0, 1)], -1)
garment('shorts', fs, shorts_state, SW, shorts_uv, attr=np.minimum(Y - (knY + .035), hipY + .125 - Y))

def offs(d, it=0):
    def fn(P, i):
        N = vnormals(P, BT); Q = P + N * d
        return relax(Q, ADJ, it, .5) if it else Q
    return fn
# collarino alto delle scarpe da basket
fcol = np.minimum(anY + .052 + .012 * sm(-(Z - jb['footL'][2]), -.03, .05) - Y, Y - (anY - .035)); fcol = np.minimum(fcol, .075 - (Z - jb['footL'][2]))
def collar_state(P, i):
    N = vnormals(P, BT)
    for _ in range(3): N = .5 * N + .5 * (ADJ @ N)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    return relax(P, ADJ, 3, .5) + N * .0105
garment('collar', fcol, collar_state, W, attr=fcol)
fsock = f_sock(.155); garment('sockHigh', np.minimum(fsock, Y - (anY - .055)), offs(.0035, 1), W, attr=fsock)
fsock = f_sock(.06); garment('sockLow', np.minimum(fsock, Y - (anY - .055)), offs(.0035, 1), W, attr=fsock)
for s in 'LR':
    fl = f_limb('uarm' + s, 'farm' + s, .45, 9, [f'uarm{s}', f'farm{s}', f'ftw{s}'], .0); t2, L2 = limb_t('farm' + s, 'hand' + s)
    fl = np.minimum(np.where(arm > .2, fl, -1), (.93 - t2) * L2); fl = np.where(seg_side(B0, s), fl, -1)
    garment('sleeve' + s, fl, offs(.0025, 0), W, attr=fl)
    fw = np.minimum(t2 - .70, .95 - t2) * L2; fw = np.where((arm > .5) & seg_side(B0, s) & (W[:, BI['farm' + s]] + W[:, BI['ftw' + s]] + W[:, BI['hand' + s]] > .8), fw, -1)
    garment('wrist' + s, fw, offs(.0055, 1), W, attr=fw)
    t3, L3 = limb_t('uleg' + s, 'lleg' + s); t4, L4 = limb_t('lleg' + s, 'foot' + s)
    fk = np.minimum((t3 - .62) * L3, (.75 - t4) * L4); fk = np.where(seg_side(B0, s), fk, -1)
    garment('legsleeve' + s, fk, offs(.003, 1), W, attr=fk)

# fascia per capelli: anello inclinato sulla fronte
eyeY = jb['eyeL'][1]; eyeZ = jb['eyeL'][2]; htY = B0[bodyV, 1].max(); hz = jb['head'][2]
hw = W[:, BI['head']]
bandc = Y - (eyeY + .058 + (Z - eyeZ) * .22)
fb = np.where((hw > .7) & (Y > eyeY - .02), .017 - np.abs(bandc), -1)
def band_state(P, i):
    N = vnormals(P, BT)
    for _ in range(6): N = .5 * N + .5 * (ADJ @ N)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    # orecchie: spingi verso una superficie liscia
    return relax(P, ADJ, 12, .5) + N * .0105
garment('headband', fb, band_state, W, attr=fb)

# corpo: tolgo cio' che i vestiti coprono sempre
hidden = ((fj > .035) & (Y > hipY + .02)) | ((fs > .03) & (Y > knY + .10)) | ((Y < hipY + .1) & (Y > hipY - .1) & (arm < .3))
foot_h = (Y < anY + .005) & (arm < .1)
hid = hidden | foot_h
keepf = [i for i, f in enumerate(BF) if not hid[f].all()]
# interno bocca / occhi: elimina facce interne (gruppo labbra interne)
a0 = [BF[i] for i in keepf]; u0 = [BFU[i] for i in keepf]
finish('body', STATES, W, tris(a0), np.array([[VT[u[0]], VT[u[i]], VT[u[i + 1]]] for u in u0 for i in range(1, len(u) - 1)]), np.zeros(NV))

# --------------------------------------------------- proxy mhclo (capelli, scarpe...)
def proxy(name, path, bones=None, face_filter=None, post=None, trunk=False):
    j = json.load(open(path)); ref = np.array(j['ref_vIdxs']); ww = np.array(j['weights']); of = np.array(j['offsets']) * S
    F, FU, i, fa = [], [], 0, j['faces']; uv = np.array(j['uvs'][0]).reshape(-1, 2)
    while i < len(fa):
        t = fa[i]; q = 4 if t & 1 else 3; i += 1
        v = fa[i:i + q]; i += q
        if t & 2: i += 1
        u = fa[i:i + q]; i += q
        if t & 16: i += 1
        if t & 32: i += q
        if t & 64: i += 1
        if t & 128: i += q
        F.append(v); FU.append(u)
    fit = lambda P: (P[ref] * ww[:, :, None]).sum(1) + of
    w = np.clip((W[ref] * ww[:, :, None]).sum(1), 0, None)
    if bones: w = np.zeros_like(w); w[:, BI[bones]] = 1
    if trunk:                                                 # capelli lunghi: seguono testa e busto, mai le braccia
        arms = [i for n, i in BI.items() if n[:-1] in ('clav', 'uarm', 'farm', 'ftw', 'hand')]
        w[:, BI['chest']] += w[:, arms].sum(1); w[:, arms] = 0
    w /= w.sum(1, keepdims=True)
    Ps = [fit(P) for P in STATES]
    if post: Ps = [post(p, i) for i, p in enumerate(Ps)]
    if face_filter: ff = [k for k, f in enumerate(F) if face_filter(Ps[0][f], uv[FU[k]])]; F = [F[k] for k in ff]; FU = [FU[k] for k in ff]
    TU = np.array([[uv[u[0]], uv[u[k]], uv[u[k + 1]]] for u in FU for k in range(1, len(u) - 1)])
    if TU.min() < 0 or TU.max() > 1: TU = TU - np.floor(TU.min((0, 1))); TU = np.clip(TU, 0, 1)
    finish(name, Ps, w, tris(F), TU, np.zeros(len(ref)))
    return Ps[0], F, FU, uv
HAIR = {'short01': 'short01', 'short02': 'short02', 'short03': 'short03', 'short04': 'short04', 'afro01': 'afro01', 'ponytail01': 'ponytail01', 'bob02': 'bob02', 'long01': 'long01'}
P_ = f'{NPM}/proxies'
def long_post(p, i):
    """Raccoglie i capelli lunghi sulla schiena: niente mantello largo quanto le spalle, e mai dentro il corpo."""
    J = JST[i]; ny = J['neck'][1] + .03; p = p.copy()
    k = np.clip((ny + .05 - p[:, 1]) / .16, 0, 1); k = k * k * (3 - 2 * k)
    lim = .092; ax = np.abs(p[:, 0]); nx = np.where(ax > lim * .6, lim * .6 + (lim * .4) * np.tanh((ax - lim * .6) / .12), ax)
    p[:, 0] = np.sign(p[:, 0]) * (ax * (1 - k) + nx * k)
    N = vnormals(STATES[i], BT); bv = np.unique(np.concatenate([np.asarray(f) for f in BF])); tr = cKDTree(STATES[i][bv])
    for _ in range(4):
        d, q = tr.query(p); b = STATES[i][bv][q]; n = N[bv][q]; h = ((p - b) * n).sum(1)
        need = np.where(p[:, 1] < ny + .02, .022, .0); push = np.clip(need - h, 0, .06) * (need > 0); p = p + n * push[:, None]
    return p
for h in HAIR: proxy('hair_' + h, f'{P_}/hair/{h}/{h}.json', None if h in ('long01', 'bob02', 'ponytail01') else 'head', trunk=h in ('long01', 'bob02', 'ponytail01'), post=long_post if h == 'long01' else None)
for b in ('eyebrow001', 'eyebrow009', 'eyebrow012', 'eyebrow006'): proxy('brow_' + b, f'{P_}/eyebrows/{b}/{b}.json', 'head')
proxy('lashes', f'{P_}/eyelashes/Eyelashes01/Eyelashes01.json', 'head')
def shoe_post(p, i):
    """Suola piu' larga e punta piu' piena, da scarpa da basket."""
    j = JST[i]; q = p.copy(); y0 = p[:, 1].min(); sg = np.sign(p[:, 0]); fx = abs(j['footL'][0]); u = np.clip((p[:, 2] - j['footL'][2]) / (j['toeEndL'][2] - j['footL'][2]), -.4, 1.1)
    ax = fx + (j['toeEndL'][0] - fx) * np.clip(u, 0, 1); h = p[:, 1] - y0
    k = 1.12 + .11 * (1 - sm(h, .020, .034)); q[:, 0] = sg * (ax + (np.abs(p[:, 0]) - ax) * k)
    cz = j['footL'][2] + .06; q[:, 2] = cz + (p[:, 2] - cz) * (1.09 + .035 * (1 - sm(h, .02, .036)))
    q[:, 1] = y0 + h * 1.10
    return q
shoeP, shoeF, shoeFU, shoeUV = proxy('shoes', f'{P_}/clothes/shoes05/shoes05.json', None,
    lambda p, u: not (u[:, 0].mean() > .75 and u[:, 1].mean() < .16), shoe_post)  # via il calzino incluso nel modello

# occhi: centro/raggio per ogni stato dal volume helper
eyes = []
for s in 'lr':
    ev = np.unique(np.concatenate([faces[i] for i in np.where(fgrp == f'helper-{s}-eye')[0]]))
    eyes.append([[*(c := P[ev].mean(0)), float(np.linalg.norm(P[ev] - c, axis=1).mean())] for P in STATES])

# ------------------------------------------------------------------ scrittura
blob = bytearray(); head = {'bones': [[n, BI[p] if p else -1] for n, p, _ in RB], 'extra': list(EXTRA), 'morphs': MN,
        'joints': [np.round(j, 5).tolist() for j in JS], 'eyes': np.round(np.array(eyes), 5).tolist(), 'parts': {}}
def put(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return [o, int(a.size)]
for n, p in parts.items():
    P = p['P']; lo, hi = P[0].min(0), P[0].max(0)
    D = P[1:] - P[:1]; ds = np.maximum(np.abs(D).max((1, 2)), 1e-6)
    e = dict(lo=np.round(lo, 6).tolist(), hi=np.round(hi, 6).tolist(), np=P.shape[1],
             pos=put(np.round((P[0] - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype(np.uint16)),
             ds=[float(x) for x in np.round(ds, 6)], d=put(np.round(D / ds[:, None, None] * 127).astype(np.int8)),
             wi=put(p['wi']), wq=put(p['wq']), pidx=put(p['pidx'].astype(np.uint16)), uv=put(p['uv'].astype(np.uint16)), idx=put(p['idx'].astype(np.uint16)))
    # sul viso l'arrotondamento a 8 bit dei morph grandi si vede (grinze): tengo anche il resto, solo per la testa
    hd = np.where(p['wi'] == BI['head'], p['wq'], 0).sum(1) > 60
    if n == 'body':
        q = D / ds[:, None, None] * 127; r = np.round((q - np.round(q)) * 254).astype(np.int8); r[:, ~hd] = 0; r[ds < .012] = 0; e['r'] = put(r)
    if p['attr'] is not None and np.abs(p['attr']).max() > 0: e['attr'] = put(np.clip(np.round(p['attr'] * 1000), 0, 255).astype(np.uint8))
    head['parts'][n] = e
hj = json.dumps(head, separators=(',', ':')).encode()
while len(hj) % 4: hj += b' '
raw = np.uint32(len(hj)).tobytes() + hj + bytes(blob)
open(f'{OUT}/players.json', 'w').write(json.dumps({'gzip': base64.b64encode(gzip.compress(raw, 9)).decode()}))
print('players.json', os.path.getsize(f'{OUT}/players.json') // 1024, 'KB (grezzo', len(raw) // 1024, 'KB)')
if '--solo-geometria' in sys.argv: sys.exit()

# ------------------------------------------------------------------ texture
def raster(F, FU, uv, attrs, size):
    """Rasterizza attributi per vertice nello spazio UV."""
    k = attrs.shape[1]; img = np.zeros((size, size, k)); msk = np.zeros((size, size), bool)
    for f, u in zip(F, FU):
        for i in range(1, len(f) - 1):
            a = attrs[[f[0], f[i], f[i + 1]]]; p = uv[[u[0], u[i], u[i + 1]]] * [size, size]; p[:, 1] = size - p[:, 1]
            x0, y0 = np.floor(p.min(0) - 1).astype(int); x1, y1 = np.ceil(p.max(0) + 1).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, size), min(y1, size)
            if x1 <= x0 or y1 <= y0: continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
            d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
            if abs(d) < 1e-9: continue
            l0 = ((p[1, 1] - p[2, 1]) * (gx - p[2, 0]) + (p[2, 0] - p[1, 0]) * (gy - p[2, 1])) / d
            l1 = ((p[2, 1] - p[0, 1]) * (gx - p[2, 0]) + (p[0, 0] - p[2, 0]) * (gy - p[2, 1])) / d
            l2 = 1 - l0 - l1; e = -.04
            m = (l0 >= e) & (l1 >= e) & (l2 >= e)
            v = l0[..., None] * a[0] + l1[..., None] * a[1] + l2[..., None] * a[2]
            img[y0:y1, x0:x1][m] = v[m]; msk[y0:y1, x0:x1] |= m
    return img, msk
def bleed(img, msk, n=6):
    img = img.copy(); msk = msk.copy()
    for _ in range(n):
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r = np.roll(img, sh, ax); rm = np.roll(msk, sh, ax) & ~msk; img[rm] = r[rm]; msk |= rm
    return img
def noise(n, freq, seed):
    r = np.random.default_rng(seed); a = r.random((freq, freq)).astype(np.float32)
    return np.asarray(Image.fromarray(np.tile(a, (1, 1))).resize((n, n), Image.BICUBIC))

SZ = 1024
hA, hM = raster(BF, BFU, VT, np.concatenate([B0, N0, W[:, [BI['head']]]], 1), SZ)
px, py, pz, nx, ny, nz, hwm = [hA[..., i] for i in range(7)]
lipv = None
# pelle: due basi (chiara / scura) ripulite dalle zone coperte dai vestiti
def skin(path):
    im = Image.open(path).convert('RGB').resize((SZ, SZ), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255
light = skin(f'{NPM}/skins/young_caucasian_male/textures/young_lightskinned_male_diffuse2.png')
dark = skin(f'{NPM}/skins/young_african_male/textures/young_darkskinned_male_diffuse.png')
trunk = hM & (hwm < .05) & (py > knY + .06) & (py < nkY - .01) & (np.abs(px) < shX * 1.02)
cover = Image.fromarray((trunk * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))
cover = np.asarray(cover).astype(np.float32)[..., None] / 255
def scalp_fix(t, other=None):
    """Toglie i capelli dipinti dal cuoio capelluto: la pelle rasata la disegna il gioco."""
    skinc = np.median(t[hM & (hwm > .9) & (pz > eyeZ - .02) & (py > eyeY + .02) & (py < eyeY + .05)], axis=0)
    lim = eyeY + .055 - np.clip(eyeZ - pz - .02, 0, 1) * .75
    m = sm(py, lim - .012, lim + .012) * (hwm > .6) * hM
    ear = np.exp(-(((np.abs(px) - .078) / .012) ** 2 + ((py - eyeY + .02) / .035) ** 2 + ((pz - jb['head'][2] - .02) / .03) ** 2))
    m = np.clip(m - ear, 0, 1)
    back = sm(-(pz - (jb['head'][2] + .0)), 0, .03) * sm(py, nkY + .02, nkY + .06) * (hwm > .5) * hM
    m = np.maximum(m, back)
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32)[..., None] / 255
    return t * (1 - m) + (skinc * (.97 + .06 * noise(SZ, 64, 3)[..., None])) * m
def clean(t):
    med = np.median(t[hM & (hwm < .05) & (np.abs(px) > shX * 1.1) & (py > hipY)], axis=0)
    t = t * (1 - cover) + med * cover
    return scalp_fix(t)
for nm, t in (('skin_light', light), ('skin_dark', dark)):
    t = clean(t)
    n1 = noise(SZ, 512, 1) - .5; n2 = noise(SZ, 200, 2) - .5
    t = t * (1 + .05 * n1[..., None] + .035 * n2[..., None])
    t = bleed(np.clip(t, 0, 1), hM)
    Image.fromarray((np.clip(t, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{nm}.webp', quality=88, method=6)
# maschere: R=cuoio capelluto  G=barba  B=sfumatura (altezza sulla testa)  A=labbra non usata
hl = eyeY + .066 + .006 * np.cos(px * 60) - np.clip(eyeZ - .012 - pz, 0, 1) * .10      # attaccatura fronte
temple = sm(np.abs(px), .052, .066) * sm(eyeZ - pz, .02, .05)
low = np.where(pz < jb['head'][2] + .012, nkY + .045, eyeY - .012)                       # nuca / basette
line = np.where(eyeZ - pz > .038, low, hl)
line = hl * (1 - sm(eyeZ - pz, .030, .060)) + low * sm(eyeZ - pz, .030, .060)
earm = (np.abs(px) > .0745) & ((((py - eyeY + .020) / .037) ** 2 + ((pz - jb['head'][2] - .012) / .026) ** 2) < 1)
sc = sm(py, line - .004, line + .006) * (hwm > .3) * hM * ~earm
mouthY = eyeY - .073; chinY = eyeY - .118
dz = eyeZ - pz
jaw = eyeY - .050 - .012 * sm(np.abs(px), .02, .06)                                       # limite alto barba
be = sm(jaw + .010 - py, 0, .016) * sm(py, chinY - .040, chinY - .022) * sm(.088 - dz, 0, .012)
side = sm(np.abs(px), .052, .062) * sm(eyeY + .004 - py, 0, .02) * sm(.080 - dz, 0, .02) * sm(dz, .042, .055)   # basetta
be = np.maximum(be, side)
lips = np.exp(-((px / .027) ** 4 + ((py - mouthY) / .0105) ** 4))
nos = np.exp(-((px / .020) ** 4 + ((py - (eyeY - .048)) / .012) ** 4))
be = np.clip(be - 1.3 * lips - 1.2 * nos, 0, 1) * (hwm > .2) * hM * ~earm
fade = np.clip((py - (eyeY - .03)) / .115, 0, 1) * hM
M = np.stack([sc, be, fade], -1)
M = bleed(M, hM, 4)
Image.fromarray((np.clip(M, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7)).save(f'{OUT}/head_masks.webp', quality=92, method=6)

# scarpe da basket disegnate da zero: R=tomaia G=accento B=suola  (il colore lo decide il gioco)
SHZ = 512
shoeP = np.asarray(shoeP); sn = vnormals(shoeP, tris(shoeF))
uvn = shoeUV - np.floor(shoeUV.min(0)); uvn = np.clip(uvn, 0, 1)
sA, sM = raster(shoeF, shoeFU, uvn, np.concatenate([shoeP, sn], 1), SHZ)
side_s = np.sign(sA[..., 0]); cxs = abs(jb['footL'][0]); lx = np.abs(sA[..., 0]); sy, sz = sA[..., 1], sA[..., 2]
z0, z1 = shoeP[:, 2].min(), shoeP[:, 2].max(); y0 = shoeP[:, 1].min(); tz = (sz - z0) / (z1 - z0); h = sy - y0
print('scarpa: z', z0, z1, 'y', y0, shoeP[:, 1].max())
soleTop = .026 + .010 * sm(tz, .35, 0) + .006 * sm(tz, .85, 1)
sole = 1 - sm(h, soleTop - .0015, soleTop + .0015); sole = np.maximum(sole, (sA[..., 4] < -.6) * 1.)
# axis of the foot in x
ank = jb['footL'][0]; toe = jb['toeEndL'][0]
axx = ank + (toe - ank) * np.clip((sz - jb['footL'][2]) / (jb['toeEndL'][2] - jb['footL'][2]), 0, 1)
off = np.abs(lx - axx)
swp = h - (.035 + .055 * (1 - tz)); acc = np.exp(-(swp / .009) ** 4) * sm(tz, .12, .2) * sm(.72 - tz, 0, .05) * sm(off, .018, .026)
heel = sm(.13 - tz, 0, .02) * sm(h, soleTop, soleTop + .004)
toecap = sm(tz, .80, .83)
tongue = (off < .019) & (tz > .36) & (tz < .74) & (h > .045)
lace = tongue & (np.sin(tz * 170) > .15)
acc = np.clip(np.maximum(acc, heel * .9) + lace * 1., 0, 1)
det = 1 - .10 * (np.sin(sA[..., 2] * 2600) * np.sin(sA[..., 1] * 2600) > .3) - .18 * np.exp(-((tz - .815) / .006) ** 2) - .14 * np.exp(-((swp + .012) / .002) ** 2) * (tz > .12) * (tz < .72)
det = det * (1 - .25 * tongue * ~lace); det = np.where(sole > .5, 1 - .16 * (np.sin(sz * 700) > .55) * (h > .006) * (h < .016), det)
up = np.clip(1 - sole - acc, 0, 1)
st = np.stack([acc * (1 - sole), sole, np.clip(det, 0, 1)], -1); st = bleed(st, sM, 6)
Image.fromarray((np.clip(st, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/shoe_masks.webp', quality=92, method=6)

# modello "Graffio": strisce diagonali a ventaglio che partono dall'arco, colletto e linguetta chiari, suola grossa lavorata
ang = np.arctan2(h + .035, sz - (z0 + .46 * (z1 - z0))); wob = .10 * np.sin(h * 90 + tz * 7) + .05 * np.sin(h * 210 + lx * 160)
fan = np.sin(ang * 17 + wob * 3.2 + .8 * np.sin(ang * 5.3)); wid = .42 - .75 * np.clip((h - soleTop) / .07, 0, 1) + .30 * (tz > .8)
zeb = sm(fan, wid, wid + .22) * sm(h, soleTop + .004, soleTop + .012)
dots = (np.sin(sA[..., 2] * 1500) * np.sin((sA[..., 1] + sA[..., 0] * .6) * 1500)); zeb = np.clip(zeb + (dots > .72) * .55 * (1 - zeb) * (h > soleTop + .006) - (dots < -.80) * .35 * zeb, 0, 1)
coll = sm(h, .078, .086) * sm(.42 - tz, 0, .03); zeb = np.maximum(zeb, coll); zeb = np.maximum(zeb, tongue * 1.)
d2 = 1 - .05 * (dots > .5) - .30 * tongue * ~lace * (np.sin(tz * 170) < -.55) - .16 * np.exp(-((h - soleTop - .003) / .0022) ** 2)
grip = (np.sin(sz * 520 + h * 260) > .1) ^ (np.sin(sz * 520 - h * 260) > .1); d2 = np.where(sole > .5, .80 + .20 * grip * (h > .003), d2)
st2 = np.stack([zeb * (1 - sole), sole, np.clip(d2, 0, 1)], -1); st2 = bleed(st2, sM, 6)
Image.fromarray((np.clip(st2, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/shoe_masks2.webp', quality=92, method=6)

# capelli, sopracciglia, ciglia
def tex(src, dst, size=512, gray=True):
    im = Image.open(src).convert('RGBA'); a = np.asarray(im).astype(np.float32) / 255
    if gray:
        l = a[..., :3] @ [.3, .59, .11]; m = a[..., 3] > .5; lo, hi = np.percentile(l[m], [2, 98]); l = np.clip((l - lo) / max(hi - lo, 1e-3), 0, 1)
        l = bleed(l[..., None], a[..., 3] > .35, 8)[..., 0]; a[..., :3] = l[..., None]
    a[-22:, :90, 3] *= 1; Image.fromarray((a * 255).astype(np.uint8), 'RGBA').resize((size, size), Image.LANCZOS).save(f'{OUT}/{dst}.webp', quality=86, method=6, exact=True)
for h in HAIR: tex(glob.glob(f'{P_}/hair/{h}/textures/*_diffuse.png')[0], 'hair_' + h)
for b in ('eyebrow001', 'eyebrow009', 'eyebrow012', 'eyebrow006'): tex(glob.glob(f'{P_}/eyebrows/{b}/textures/*.png')[0], 'brow_' + b, 256)
tex(glob.glob(f'{P_}/eyelashes/Eyelashes01/textures/*.png')[0], 'lashes', 256)

