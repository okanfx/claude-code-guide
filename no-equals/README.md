# No equals

A playable lesson in RPL, the language of the HP 48SX. One flagship page: eleven drills on one
stack machine, then closing notes and a shelf of unbuilt follow-ups. Open `index.html`; no build step.

| File | What it holds |
| --- | --- |
| `engine.js` | The stack, the verbs, the parser. No DOM. Every number on the page comes from here. |
| `lcd.js` | The 131×64 framebuffer, the ancestry lines, the plates at the end |
| `lesson.js` | Key handling, held keys, the drills and their words |
| `glyphs.js`, `pixel.woff2` | The pixel voice; `tools/make_font.py` rebuilds the font from the glyphs |

```
node tests/engine.test.js          # semantics, and both locked programs
node tests/walk.js - 390x664       # plays the class by taps, checks layout (needs Playwright)
node tests/monkey.js               # random presses, looking for errors
```

Where it departs from a real 48, on purpose: some keys are held until you predict; ⌫ inside « » removes a
whole word; the line trace is an addition; arithmetic is binary floating point rounded to 12 digits, and stops
with Overflow near 1E308 where the 48 carries on to 1E499; letters
exist only inside programs; symbolic results are not modelled. The page needs Google Fonts for Archivo and
falls back to Helvetica or Arial without it.
