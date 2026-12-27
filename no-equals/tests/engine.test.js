// node no-equals/tests/engine.test.js
const assert = require('node:assert/strict');
const R = require('../engine.js');
const P = R.PROGRAMS;
let n = 0;
const test = (name, f) => { f(); n++; console.log('ok  ' + name); };
const top = r => r.stack.at(-1);

test('3 ENTER 4 + leaves 7, alone', () => assert.deepEqual(R.trial([3, 4], '+').stack, ['7']));
test('− and ÷ take level 1 from / into level 2', () => {
  assert.equal(top(R.trial([10, 4], '-')), '6');
  assert.equal(top(R.trial([3, 12], '÷')), '.25');
  assert.equal(top(R.trial([3, 12], 'SWAP ÷')), '4');
});
test('DUP, DROP, SWAP touch only what they should', () => {
  assert.deepEqual(R.trial([8, 5, 2], 'DUP').stack, ['8', '5', '2', '2']);
  assert.deepEqual(R.trial([8, 5, 2], 'DROP').stack, ['8', '5']);
  assert.deepEqual(R.trial([8, 5, 2], 'SWAP').stack, ['8', '2', '5']);
  assert.deepEqual(R.trial([8, 5, 2], 'DROP DUP +').stack, ['8', '10']);
});
test('a program is an object until EVAL', () => {
  assert.deepEqual(R.trial([5], P.square).stack, ['5', '« DUP × »']);
  assert.deepEqual(R.trial([5], P.square + ' EVAL').stack, ['25']);
});
test('program 1 squares: 2000 numbers against plain JS', () => {
  for (let i = 0; i < 2000; i++) {
    const v = Math.floor(Math.random() * 2e5 - 1e5) / 10;
    assert.equal(top(R.trial([v], P.square + ' EVAL')), R.formatNumber(Number((v * v).toPrecision(12))));
  }
});
test('program 2: a=7 b=3 goes 10, 4, 40; and 49 − 9 = 40', () => {
  const r = R.trial([7, 3], P.product + ' EVAL');
  assert.deepEqual(r.stack, ['40']);
  assert.deepEqual(r.steps.slice(-7).map(s => s.stack.map(e => R.format(e.o)).join(' ')),
    ['7', '7 3', '10', '10 7', '10 7 3', '10 4', '40']);
  assert.deepEqual(R.trial([7, 3], P.byHand).stack, ['40']);
});
test('(a+b)(a−b) = a²−b² for every integer pair −60…60', () => {
  for (let a = -60; a <= 60; a++) for (let b = -60; b <= 60; b++) {
    const x = top(R.trial([a, b], P.product + ' EVAL'));
    assert.equal(x, top(R.trial([a, b], P.byHand)));
    assert.equal(x, String(a * a - b * b));
  }
});
test('refusals leave the stack alone', () => {
  const vm = R.create(); vm.stack = [R.entry(vm, R.num(3))];
  assert.throws(() => { for (const _ of R.run(vm, R.parse('+'))); }, { message: 'Too Few Arguments', op: '+' });
  assert.equal(vm.stack.length, 1);
  assert.throws(() => R.trial([4, 0], '÷'), { message: 'Infinite Result' });
  assert.throws(() => R.trial([4], P.square + ' +'), { message: 'Bad Argument Type' });
  assert.throws(() => R.trial([4], P.product + ' EVAL'), { op: '→', message: 'Too Few Arguments' });
});
test('numbers too big to hold are refused, and nothing is lost', () => {
  assert.throws(() => R.parse('9E999'), { message: 'Overflow' });
  const vm = R.create(); vm.stack = [R.entry(vm, R.num(1e200)), R.entry(vm, R.num(1e200))];
  assert.throws(() => { for (const _ of R.run(vm, R.parse('×'))); }, { op: '×', message: 'Overflow' });
  assert.equal(vm.stack.length, 2);
});
test('syntax, round trip, runaway program', () => {
  for (const s of Object.values(P).slice(0, 2)) assert.equal(R.format(R.parse(s)[0]), s);
  for (const s of ['«', '»', '« → »', '« → a b »']) assert.throws(() => R.parse(s), { message: 'Invalid Syntax' });
  assert.throws(() => R.trial([], '« DUP EVAL » DUP EVAL'), /Stopped/);
});
test('numbers print the way the 48 prints them', () => {
  for (const [v, s] of [[0, '0'], [-6, '-6'], [.25, '.25'], [1 / 3, '.333333333333'], [100, '100'], [1e12, '1.E12'], [2.5, '2.5'], [123456789012, '123456789012']])
    assert.equal(R.format(R.num(v)), s);
  assert.equal(top(R.trial([.1, .2], '+')), '.3');
});
console.log(`\n${n} passed`);
