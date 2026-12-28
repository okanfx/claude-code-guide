/* voyager-key.js — markup for one Voyager key. No calculator logic: it returns an HTML string.
 *
 *   el.innerHTML = voyagerKey({ primary: 'SIN', f: 'DIM', g: 'SIN<sup>−1</sup>', label: 'SIN' });
 *
 * variant: '' | 'digit' | 'op' | 'tall' | 'gold' | 'blue' | 'flat'.  attrs: extra attributes, verbatim.
 */
const voyagerKey = ({ primary, f = '', g = '', variant = '', label = '', attrs = '' }) =>
  `<button type="button" class="vk${variant ? ` vk--${variant}` : ''}"${label ? ` aria-label="${label}"` : ''}${attrs ? ' ' + attrs : ''}>`
  + `<span class="vk-f">${f}</span>`
  + '<span class="vk-well"><span class="vk-cap">'
  + `<span class="vk-top"><span class="vk-p">${primary}</span></span>`
  + `<span class="vk-slope"><span class="vk-g">${g}</span></span>`
  + '</span></span></button>';
if (typeof module !== 'undefined') module.exports = voyagerKey;
