"""Builds pixel.woff2 from glyphs.js.  pip install fonttools brotli; python3 tools/make_font.py"""
import json, pathlib
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

here = pathlib.Path(__file__).resolve().parent.parent
src = (here / 'glyphs.js').read_text(encoding='utf-8')
large = json.loads(src.split('self.GLYPHS = ', 1)[1].rstrip().rstrip(';'))['large']
PX, DOT = 100, 92                      # one screen pixel, and the lit part of it

pen = TTGlyphPen(None)
pen.moveTo((0, 0)); pen.lineTo((0, DOT)); pen.lineTo((DOT, DOT)); pen.lineTo((DOT, 0)); pen.closePath()
glyphs = {'.notdef': TTGlyphPen(None).glyph(), 'dot': pen.glyph()}
cmap = {}
for ch, cols in large.items():
    pen = TTGlyphPen(glyphs)
    for x in range(5):
        byte = int(cols[x * 2:x * 2 + 2], 16)
        for y in range(7):
            if byte >> y & 1:
                pen.addComponent('dot', (1, 0, 0, 1, x * PX, (6 - y) * PX))
    name = f'u{ord(ch):04X}'
    glyphs[name] = pen.glyph()
    cmap[ord(ch)] = name
fb = FontBuilder(800, isTTF=True)
fb.setupGlyphOrder(list(glyphs))
fb.setupCharacterMap(cmap)
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({g: (6 * PX, fb.font['glyf'][g].xMin if hasattr(fb.font['glyf'][g], 'xMin') else 0) for g in glyphs})
fb.setupHorizontalHeader(ascent=750, descent=-150)
fb.setupNameTable({'familyName': 'No Equals Pixel', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=750, sTypoDescender=-150, usWinAscent=750, usWinDescent=150)
fb.setupPost(isFixedPitch=1)
fb.font.flavor = 'woff2'
fb.save(here / 'pixel.woff2')
print((here / 'pixel.woff2').stat().st_size, 'bytes')
