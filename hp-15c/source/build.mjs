/* build.mjs — node build.mjs. Joins the sources into ../hp-15c.html and the key's specimen page. */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const here = new URL('.', import.meta.url), read = f => readFileSync(new URL(f, here), 'utf8').trimEnd();
const put = (t, mark, s) => { const [a, b] = t.split(mark); return a + s + b; };
const keyCss = read('voyager-key/voyager-key-fonts.css') + '\n' + read('voyager-key/voyager-key.css');

let page = read('shell.html');
page = put(page, '/*{{CSS}}*/', keyCss + '\n' + read('face.css'));
page = put(page, '/*{{JS}}*/', ['decimal.js', 'keymap.js', 'voyager-key/voyager-key.js', 'calculator.js', 'ui.js'].map(read).join('\n\n'));
writeFileSync(new URL('../hp-15c.html', here), page + '\n');

const voyagerKey = createRequire(import.meta.url)('./voyager-key/voyager-key.js');
const sin = voyagerKey({ primary: 'SIN', f: 'DIM', g: 'SIN<sup>−1</sup>', label: 'SIN' });
const zones = '<div class="zones"><span class="z-f">f legend: faceplate</span><span class="z-p">primary: flat top</span><span class="z-g">g legend: slope</span></div>';
const sizes = [['.5', 'Small, --vk-u: 0.5px'], ['1', 'Medium, --vk-u: 1px'], ['1.8', 'Large, --vk-u: 1.8px']]
  .map(([n, t]) => `<div><div class="one" style="--n:${n}">${sin}${zones}</div><p class="size">${t}</p></div>`).join('\n');
const kin = [['digit', { primary: '7', f: 'FIX', g: 'DEG' }], ['op', { primary: '÷', f: 'SOLVE', g: '<i>x</i>⩽<i>y</i>' }],
  ['tall', { primary: [...'ENTER'].map(c => `<span>${c}</span>`).join(''), f: 'RAN #', g: 'LST <i>x</i>' }],
  ['gold', { primary: 'f' }], ['blue', { primary: 'g' }], ['flat', { primary: 'ON' }]]
  .map(([variant, k]) => `<figure>${voyagerKey({ ...k, variant, label: variant })}<figcaption>${variant}</figcaption></figure>`).join('\n');
let spec = put(read('voyager-key/specimen.template.html'), '/*{{CSS}}*/', keyCss);
spec = put(put(spec, '<!--{{SIZES}}-->', sizes), '<!--{{VARIANTS}}-->', kin);
writeFileSync(new URL('voyager-key/voyager-key-specimen.html', here), spec + '\n');
console.log('built', Buffer.byteLength(page) + 1, 'bytes');
