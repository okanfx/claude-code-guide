"""Cross-check decimal.js against mpmath at 10 digits, half-up. Run: python3 engine-vs-mpmath.py"""
import json, os, random, subprocess, sys
from decimal import Decimal, ROUND_HALF_UP, getcontext
from mpmath import mp, mpf, sin, cos, tan, asin, acos, atan, exp, log, sqrt, pi, gamma, sinh, cosh, tanh, asinh, acosh, atanh, nstr
mp.dps = 260; getcontext().prec = 120
here = os.path.dirname(os.path.abspath(__file__)); random.seed(15)
def num(lo, hi, neg=True):
    m = random.randint(1, 10 ** random.randint(1, 10) - 1); d = len(str(m))
    e = random.randint(lo, hi) - d + 1
    return ('-' if neg and random.random() < .5 else '') + f'{m}e{e}'
def r10(v):
    if v == 0: return '0'
    d = Decimal(nstr(v, 100, strip_zeros=False)); q = Decimal(1).scaleb(d.adjusted() - 9)
    d = d.quantize(q, rounding=ROUND_HALF_UP)
    if d.adjusted() > 99: return 'OVER'
    if d.adjusted() < -99: return '0'
    return f'{d.normalize():E}'
U = {'DEG': pi / 180, 'GRD': pi / 200, 'RAD': mpf(1)}
F = {'add': lambda a, b: a + b, 'sub': lambda a, b: a - b, 'mul': lambda a, b: a * b, 'div': lambda a, b: a / b,
     'pow': lambda a, b: a ** b, 'sqrt': sqrt, 'ln': log, 'exp': exp, 'log10': lambda a: log(a) / log(10),
     'pow10': lambda a: mpf(10) ** a, 'sinh': sinh, 'cosh': cosh, 'tanh': tanh, 'asinh': asinh, 'acosh': acosh,
     'atanh': atanh, 'fact': lambda a: gamma(a + 1)}
cases = []
def case(f, *a, m=None):
    x = [mpf(v) for v in a]
    if f in ('sin', 'cos', 'tan'): v = {'sin': sin, 'cos': cos, 'tan': tan}[f](x[0] * U[m])
    elif f in ('asin', 'acos', 'atan'): v = {'asin': asin, 'acos': acos, 'atan': atan}[f](x[0]) / U[m]
    else: v = F[f](*x)
    cases.append(dict(f=f, a=a, m=m, want=r10(v)))
N = 400
for _ in range(N):
    for f in ('add', 'sub'): case(f, num(-6, 6), num(-6, 6))
    case('mul', num(-60, 60), num(-60, 60)); case('div', num(-60, 60), num(-60, 60))
    case('pow', num(-3, 4, False), num(-3, 2)); case('sqrt', num(-99, 99, False)); case('ln', num(-99, 99, False))
    case('ln', '1.' + str(random.randint(1, 10**9)).zfill(9)); case('ln', '0.999999' + str(random.randint(1, 9999)).zfill(4))
    case('exp', num(-30, 2)); case('log10', num(-99, 99, False)); case('pow10', num(-30, 1))
    for m in U:
        for f in ('sin', 'cos', 'tan'):
            a = num(-40, 9)
            if m == 'RAD' or not Decimal(a) % 90 == 0 and not Decimal(a) % 100 == 0: case(f, a, m=m)
        t = '0.' + str(random.randint(1, 10**10 - 1)).zfill(10)
        case('asin', t, m=m); case('acos', '-' + t, m=m); case('acos', t, m=m); case('atan', num(-40, 40), m=m)
    case('sin', num(80, 99), m='RAD')
    for f in ('sinh', 'cosh', 'tanh', 'asinh'): case(f, num(-40, 2))
    case('acosh', '1.' + str(random.randint(1, 10**9)).zfill(9))
    case('atanh', '0.' + str(random.randint(1, 10**10 - 1)).zfill(10))
    case('fact', f'{random.randint(-8, 68)}.{random.randint(1, 9)}')
js = '''const D=require(process.argv[1]);const fs=require("fs");const cs=JSON.parse(fs.readFileSync(0));
const show=a=>{const {v,over}=D.norm(a);if(over)return"OVER";if(D.isZero(v))return"0";return (v.n)+"e"+v.e};
console.log(JSON.stringify(cs.map(c=>{const a=c.a.map(D.parse);let r;
if(c.f==="sin")r=D.sincos(a[0],c.m)[0];else if(c.f==="cos")r=D.sincos(a[0],c.m)[1];else if(c.f==="tan"){const[s,k]=D.sincos(a[0],c.m);r=D.div(s,k)}
else if(/^a(sin|cos|tan)$/.test(c.f))r=D.fromRad(D[c.f+"R"](a[0]),c.m);else r=D[c.f](...a);return show(r)})))'''
out = json.loads(subprocess.run(['node', '-e', js, os.path.join(here, '..', 'decimal.js')], input=json.dumps(cases), capture_output=True, text=True, check=True).stdout)
bad = 0; per = {}
for c, g in zip(cases, out):
    ok = g == c['want'] or (g != 'OVER' and c['want'] != 'OVER' and Decimal(g) == Decimal(c['want']))
    n, b = per.get(c['f'], (0, 0)); per[c['f']] = (n + 1, b + (not ok))
    if not ok:
        bad += 1
        if bad < 15: print('MISMATCH', c, g)
print(', '.join(f'{k} {n - b}/{n}' for k, (n, b) in per.items())); print('TOTAL', len(cases) - bad, 'of', len(cases), 'agree')
sys.exit(bool(bad))
