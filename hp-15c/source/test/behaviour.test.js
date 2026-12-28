/* Presses keys on the calculator core and checks the LCD text. Run: node test/behaviour.test.js */
const D = require('../decimal.js'), KEYMAP = require('../keymap.js'), create = require('../calculator.js');
const ALIAS = { ENTER: 'enter', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '.': 'dot', '<-': 'bsp', CHS: 'chs', EEX: 'eex',
  'S+': 'sum', 'yx': 'pow', 'x<>y': 'xy', 'Rv': 'rdn', '1/x': 'inv' };
const expand = seq => seq.trim().split(/\s+/).filter(Boolean).flatMap(w => ALIAS[w] ? [ALIAS[w]] : /^[\d.]+$/.test(w) ? [...w].map(c => c === '.' ? 'dot' : c) : [w]);
let pass = 0, failed = 0;
const eq = (what, got, want) => { if (got === want) pass++; else { failed++; console.log(`FAIL ${what}: got "${got}" want "${want}"`); } };
const t = (seq, want, c = create(D, KEYMAP)) => { expand(seq).forEach(k => c.press(k)); eq(seq, c.view().text, want); return c; };
const stack = (c, want) => eq('stack ' + want, ['x', 'y', 'z', 't', 'last'].map(r => c.full(c.state[r])).join(' '), want);

// --- the brief's executed proof
t('3 ENTER 4 +', '7.0000'); t('0.1 ENTER 0.2 +', '0.3000'); t('30 sin', '0.5000'); t('2 ENTER 3 yx', '8.0000');
t('5 ENTER 3 - g enter', '3.0000'); t('2 S+ 4 S+ 6 S+ g 0', '4.0000');
t('f 7 9 1 ENTER 3 /', '0.333333333'); t('f 7 9 2 ENTER 3 /', '0.666666667'); t('f 7 9 2 sqrt', '1.414213562');
stack(t('1 ENTER 2 ENTER 3 ENTER 4 + +', '9.0000'), '9 1 1 1 7');
t('1 ENTER 2 ENTER 3 ENTER 4 + + + +', '11.0000');          // this one needs T to replicate

// --- entry
t('', '0.0000'); t('1234567.89', '1,234,567.89'); t('1234567.89 ENTER', '1,234,567.890'); t('12345678901', '1,234,567,890');
t('12 <- <-', '0.0000'); t('12 <-', '1'); t('5 ENTER <- 7 +', '12.0000'); t('.5', '0.5'); t('0 0 7', '7');
t('1.5 EEX 3', '1.5 03'); t('1.5 EEX 3 CHS', '1.5 -03'); t('1.5 CHS EEX 12 ENTER', '-1.5000 12'); t('EEX 5 ENTER', '100,000.0000');
t('EEX 123', '1 23'); t('2 EEX 34 <- <- <- 5', '25'); t('3 CHS CHS CHS', '-3'); t('9 ENTER g bsp 4 +', '13.0000');
t('4 CHS ENTER', '-4.0000'); t('4 ENTER CHS', '-4.0000'); stack(t('4 ENTER CHS 5', '5'), '5 -4 4 0 0'); t('5 . . 2', '5.2');

// --- stack
stack(t('1 ENTER 2 ENTER 3 ENTER 4', '4'), '4 3 2 1 0'); stack(t('1 ENTER 2 ENTER 3 ENTER 4 Rv', '3.0000'), '3 2 1 4 0');
stack(t('1 ENTER 2 ENTER 3 ENTER 4 g rdn', '1.0000'), '1 4 3 2 0'); stack(t('1 ENTER 2 x<>y', '1.0000'), '1 2 0 0 0');
stack(t('5 ENTER 6', '6'), '6 5 0 0 0'); stack(t('5 sq'.replace('sq', 'g sqrt') + ' 6', '6'), '6 25 0 0 5');
stack(t('7 ENTER g enter', '0.0000'), '0 7 0 0 0'); stack(t('7 ENTER g eex', '3.1416'), '3.141592654 7 0 0 0');

// --- functions
t('25 ENTER 0 /', 'Error 0'); stack(t('25 ENTER 0 / 9', '0.0000'), '0 25 0 0 0'); t('0 g exp', 'Error 0'); t('1 CHS sqrt', 'Error 0');
t('0 ENTER 0 yx', 'Error 0'); t('8 CHS ENTER 3 1/x yx', 'Error 0'); t('2 CHS ENTER 3 yx', '-8.0000'); t('2 g sin', 'Error 0');
t('1 exp', '2.7183'); t('10 g exp', '2.3026'); t('3 pow10', '1,000.0000'); t('1000 g pow10', '3.0000'); t('4 1/x', '0.2500'); t('9 g sqrt', '81.0000');
stack(t('200 ENTER 15 g pow', '30.0000'), '30 200 0 0 15'); stack(t('200 ENTER 250 g inv', '25.0000'), '25 200 0 0 250');
t('3.7 CHS g chs', '3.7000'); t('3.7 CHS g sto', '-3.0000'); t('3.7 CHS f sto', '-0.7000'); t('5 f 0', '120.0000'); t('.5 f 0', '0.8862'); t('69 f 0', '1.7112 98');
t('70 f 0', '9.9999 99'); t('1 CHS f 0', 'Error 0'); t('0 f 0', '1.0000');
t('90 cos', '0.0000'); t('45 tan', '1.0000'); t('180 sin', '0.0000'); t('.5 g sin', '30.0000'); t('0 g cos', '90.0000'); t('1 g tan', '45.0000'); t('90 tan', '9.9999 99');
t('g 8 g eex 2 / sin', '1.0000'); t('g 8 1 g tan 4 *', '3.1416'); t('g 9 100 sin', '1.0000'); t('g 9 1 g sin', '100.0000'); t('g 9 50 tan', '1.0000');
t('1 f gto sin', '1.1752'); t('1 f gto cos', '1.5431'); t('1 f gto tan', '0.7616'); t('1 f gto sin g gto sin', '1.0000'); t('.5 g gto cos', 'Error 0');
t('5 ENTER 3 f add', '60.0000'); t('5 ENTER 3 g add', '10.0000'); t('52 ENTER 5 g add', '2,598,960.000'); t('3 ENTER 5 g add', 'Error 0');
t('3 ENTER 4 g 1', '5.0000'); t('3 ENTER 4 g 1 f 1', '4.0000'); t('4 ENTER 3 g 1 x<>y', '53.1301'); t('1.51 g 2', '1.8500'); t('1.85 f 2', '1.5100'); t('f 7 6 2.3 CHS f 2', '-2.180000');
t('.9999999999 f 2', '1.0000'); t('180 f 3', '3.1416'); t('g eex g 3', '180.0000'); t('g eex f 7 2 g xy f 7 9', '3.140000000');

// --- registers and statistics
for (let i = 0; i < 10; i++) t(`${i + 11} CHS sto ${i} 5 ENTER rcl ${i}`, `-${i + 11}.0000`);
t('5 sto . 3 0 rcl . 3', '5.0000'); t('5 sto 1 3 sto + 1 rcl 1', '8.0000'); t('5 sto 1 20 rcl * 1', '100.0000'); t('5 sto 1 9 f 4 1', '5.0000'); t('5 sto 1 9 f 4 1 rcl 1', '9.0000');
t('0 sto 1 sto / 1', 'Error 0'); t('5 sto 1 f xy rcl 1', '0.0000');
t('2 S+ 4 S+ 6 S+', '3.0000'); t('2 S+ 4 S+ 6 S+ g dot', '2.0000'); t('2 S+ 4 S+ 6 S+ 6 g sum g 0', '3.0000'); t('g 0', 'Error 2'); t('5 S+ g dot', 'Error 2');
const pts = '2 ENTER 1 S+ 4 ENTER 2 S+ 7 ENTER 3 S+ ';
t(pts + 'g 0 x<>y', '4.3333'); t(pts + 'f sum', '-0.6667'); t(pts + 'f sum x<>y', '2.5000'); t(pts + '4 f dot', '9.3333'); t(pts + '4 f dot x<>y', '0.9934');
t(pts + 'rcl S+', '6.0000'); t(pts + 'f gsb g 0', 'Error 2');
t('f enter', '0.1018'); t('.5 sto f enter 0 f enter', '0.6018');

// --- display
t('f 7 2 2.345 ENTER', '2.35'); t('f 7 2 2.345 CHS ENTER', '-2.35'); t('f 7 0 2.5 ENTER', '3.'); t('.00005 ENTER', '0.0001'); t('.00004 ENTER', '4.0000 -05');
t('9999999999 ENTER 1 +', '1.0000 10'); t('f 8 3 123456 ENTER', '1.235 05'); t('f 8 9 2 ENTER 3 /', '6.666666667 -01'); t('f 9 3 123456 ENTER', '123.5 03'); t('f 9 0 123456 ENTER', '100. 03');
t('f 9 2 .0999 ENTER', '99.9 -03'); t('f 9 2 .09999 ENTER', '100. -03'); t('f 9 2 0 ENTER', '0.00 00'); t('f 7 9 0 ENTER', '0.000000000'); t('f 7 9 12345.6789 ENTER', '12,345.67890');
t('9 EEX 99 ENTER 10 *', '9.9999 99'); t('1 EEX 99 CHS ENTER 10 /', '0.0000'); t('123.456 f bsp', '1234560000'); t('f 7 g 8 5', '5');
eq('rounded display keeps digits', t('f 7 2 1 ENTER 3 / 3 *', '1.00').full(t('1 ENTER 3 / 3 *', '1.0000').state.x), '0.9999999999');

// --- shifts, announcements, ON
let c = t('f', '0.0000'); eq('f lit', c.view().f, true); c.press('g'); eq('g lit', c.view().g && !c.view().f, true); c.press('f'); c.press('f'); eq('f stays', c.view().f, true);
c.press('bsp'); eq('prefix cancels', c.view().f, false);
c = t('g 8', '0.0000'); eq('RAD', c.view().rad, true); c.press('g'); c.press('9'); eq('GRAD', c.view().grad && !c.view().rad, true); c.press('g'); c.press('7'); eq('DEG', c.view().grad || c.view().rad, false);
let said = [];
for (const k of KEYMAP) for (const sh of [null, 'f', 'g']) {
  const c = create(D, KEYMAP); expand('1 ENTER 2 ENTER 3 ENTER 12.5').forEach(q => c.press(q));
  const before = JSON.stringify(c.view().cells), st = [c.state.x, c.state.y, c.state.z, c.state.t].map(c.full).join();
  if (sh) c.press(sh); c.press(k.id);
  const cap = c.view().caption;
  if (/^Not in/.test(cap)) { said.push(cap.slice(19)); eq('announce leaves entry ' + cap, JSON.stringify(c.view().cells), before); eq('and stack', [c.state.x, c.state.y, c.state.z, c.state.t].map(c.full).join(), st);
    c.press('7'); eq('entry goes on', c.view().text, '12.57'); eq('caption clears', c.view().caption, ''); }
  else if (!sh && !['f', 'g', 'on'].includes(k.id) || sh) { const v = c.view(); eq('not silent ' + sh + k.id, !!(v.note), true); }
}
console.log('announces:', said.join(' | '));
for (const [q, w] of [['sto tan', 'STO I'], ['rcl cos', 'RCL (i)'], ['sto sqrt', 'STO A'], ['rcl sin', 'RCL DIM'], ['f 7 tan', 'FIX I'], ['rcl chs', 'RCL MATRIX'], ['sto f cos', 'STO (i)']]) { const c = create(D, KEYMAP); expand(q).forEach(k => c.press(k)); eq(q, c.view().caption, 'Not in this clone: ' + w); }
c = t('42 on', ''); c.press('5'); eq('off', c.view().text, ''); c.press('on'); eq('memory', c.view().text, '42.0000');
console.log(`${pass} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
