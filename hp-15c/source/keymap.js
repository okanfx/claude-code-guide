/* keymap.js — the 39 keys, transcribed from the photograph of the machine.
 *
 * [ id, row, col, primary, f legend, g legend, spoken name, f op, g op, variant ]
 * Legends are HTML text for the Voyager key component: <i> is the machine's italic serif variable,
 * <b class="vk-a"> an arrow. Ops are looked up in calculator.js; "!NAME" means the function is not
 * in this clone and announces itself as NAME.
 */
const KEYMAP = (() => {
  const x = '<i>x</i>', y = '<i>y</i>';
  const xch = '<span class="vk-xch"><b>&gt;</b><b>&lt;</b></span>';
  const inv = s => `${s}<sup>−1</sup>`;
  const to = s => `<b class="vk-a">➡</b>${s}`;
  const rows = [
    ['sqrt', 0, 0, `<span class="vk-rad">√</span><span class="vk-bar">${x}</span>`, 'A', `${x}<sup>2</sup>`, 'square root of x', '!A', 'sq'],
    ['exp',  0, 1, `<i>e</i><sup>${x}</sup>`, 'B', 'LN', 'e to the x', '!B', 'ln'],
    ['pow10', 0, 2, `10<sup>${x}</sup>`, 'C', 'LOG', '10 to the x', '!C', 'log'],
    ['pow',  0, 3, `${y}<sup>${x}</sup>`, 'D', '%', 'y to the x', '!D', 'pct'],
    ['inv',  0, 4, `<span class="vk-num">1</span>/${x}`, 'E', 'Δ%', '1 over x', '!E', 'dpct'],
    ['chs',  0, 5, 'CHS', 'MATRIX', 'ABS', 'CHS', '!MATRIX', 'abs'],
    ['7',    0, 6, '7', 'FIX', 'DEG', '7', 'fix', 'deg', 'digit'],
    ['8',    0, 7, '8', 'SCI', 'RAD', '8', 'sci', 'rad', 'digit'],
    ['9',    0, 8, '9', 'ENG', 'GRD', '9', 'eng', 'grd', 'digit'],
    ['div',  0, 9, '÷', 'SOLVE', `${x}⩽${y}`, 'divide', '!SOLVE', '!x≤y', 'op'],

    ['sst',  1, 0, 'SST', 'LBL', 'BST', 'SST', '!LBL', '!BST'],
    ['gto',  1, 1, 'GTO', 'HYP', inv('HYP'), 'GTO', 'hyp', 'ahyp'],
    ['sin',  1, 2, 'SIN', 'DIM', inv('SIN'), 'SIN', '!DIM', 'asin'],
    ['cos',  1, 3, 'COS', '(i)', inv('COS'), 'COS', '!(i)', 'acos'],
    ['tan',  1, 4, 'TAN', '<span class="vk-one">I</span>', inv('TAN'), 'TAN', '!I', 'atan'],
    ['eex',  1, 5, 'EEX', 'RESULT', '<i class="vk-pi">π</i>', 'EEX', '!RESULT', 'pi'],
    ['4',    1, 6, '4', `${x} ${xch}`, 'SF', '4', 'xreg', '!SF', 'digit'],
    ['5',    1, 7, '5', 'DSE', 'CF', '5', '!DSE', '!CF', 'digit'],
    ['6',    1, 8, '6', 'ISG', 'F?', '6', '!ISG', '!F?', 'digit'],
    ['mul',  1, 9, '×', `<span class="vk-int">∫</span><span class="vk-lim">${x}${y}</span>`, `${x}=0`, 'multiply', '!∫', '!x=0', 'op'],

    ['rs',   2, 0, 'R/S', 'PSE', 'P/R', 'R/S', '!PSE', '!P/R'],
    ['gsb',  2, 1, 'GSB', 'Σ', 'RTN', 'GSB', 'clrsum', '!RTN'],
    ['rdn',  2, 2, 'R<b class="vk-a">⬇</b>', 'PRGM', 'R<b class="vk-a">⬆</b>', 'roll down', '!CLEAR PRGM', 'rup'],
    ['xy',   2, 3, `${x}${xch}${y}`, 'REG', 'RND', 'x exchange y', 'clrreg', 'rnd'],
    ['bsp',  2, 4, '<b class="vk-a">⬅</b>', 'PREFIX', `CL${x}`, 'backspace', 'prefix', 'clx'],
    ['enter', 2, 5, [...'ENTER'].map(c => `<span>${c}</span>`).join(''), 'RAN #', `LST ${x}`, 'ENTER', 'ran', 'lastx', 'tall'],
    ['1',    2, 6, '1', to(' R'), to('P'), '1', 'torect', 'topolar', 'digit'],
    ['2',    2, 7, '2', to('H.MS'), to('H'), '2', 'tohms', 'toh', 'digit'],
    ['3',    2, 8, '3', to('RAD'), to('DEG'), '3', 'torad', 'todeg', 'digit'],
    ['sub',  2, 9, '−', `Re${xch}Im`, 'TEST', 'minus', '!Re≷Im', '!TEST', 'op'],

    ['on',   3, 0, 'ON', '', '', 'ON', 'on', 'on', 'flat'],
    ['f',    3, 1, 'f', '', '', 'f shift', 'f', 'f', 'gold'],
    ['g',    3, 2, 'g', '', '', 'g shift', 'g', 'g', 'blue'],
    ['sto',  3, 3, 'STO', 'FRAC', 'INT', 'STO', 'frac', 'int'],
    ['rcl',  3, 4, 'RCL', 'USER', 'MEM', 'RCL', '!USER', '!MEM'],
    ['0',    3, 6, '0', `${x} !`, `<span class="vk-mean">${x}</span>`, '0', 'fact', 'mean', 'digit'],
    ['dot',  3, 7, '•', '<span class="vk-hat"><i>y</i></span>,<i>r</i>', '<i class="vk-s">s</i>', 'decimal point', 'yhat', 'sdev', 'op'],
    ['sum',  3, 8, 'Σ+', 'L.R.', 'Σ−', 'sigma plus', 'lr', 'summinus'],
    ['add',  3, 9, '+', `P ${y},${x}`, `C${y},${x}`, 'plus', 'perm', 'comb', 'op'],
  ];
  return rows.map(([id, row, col, primary, f, g, name, fop, gop, variant = '']) =>
    ({ id, row, col, primary, f, g, name, fop, gop, variant }));
})();
if (typeof module !== 'undefined') module.exports = KEYMAP;
