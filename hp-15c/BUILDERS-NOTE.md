# Builder's Note: HP-15C clone

Builder: Claude. Open `hp-15c.html`; it is one file and makes no network requests.

## Source photograph

No image arrived with the brief itself. I used `hp15c-real-photo.jpg` from the owner's Drive, uploaded minutes before the build began. The machine's geometry was measured from it: one layout unit is one pixel of that photo at 2212 px wide.

**Legends I could not read: none.** All 39 keys, the CLEAR bracket, the badge and the name line are legible.

## Where the photo overruled the text

| Text | Photo, and what I built |
|---|---|
| × has f legend ∫ | It is ∫ with a small x over y |
| x⇄y | The exchange sign is a stacked > over <, on x≷y, x≷ and Re≷Im |
| Primary legends are cream-white | f and g carry dark letters on their gold and blue keys |
| Every key is a wedge with its legend on the flat top | ON looks almost flat, with its legend lower, on the middle of the whole key. I kept a very faint slope |
| Name along the bottom edge | It interrupts a silver frame line that runs round the whole key field. The text does not mention the frame; I built it |
| About 128 × 79 mm (1.62) | The body in the photo measures 1.635. I used 1.635 |

The blue legends on the right-hand keys lean in the photo. I read that as camera angle and set them upright; only the variables (x, y, r, s, π) are italic.

## Where the brief's own requirements collide

- **Filling the width at 844 × 390.** At true proportions a machine 844 wide is 516 tall, so it cannot fit a 390-high screen uncropped. The default shows the whole machine at 625 × 382 with all 39 keys tappable, and the stack panel takes the space beside it. The "Fill width" button makes the machine 836 wide and lets the page scroll.
- **The stack proof.** `1 ENTER 2 ENTER 3 ENTER 4 + +` gives 9.0000 whether or not T replicates. The check that needs it is `+ + + +`: 11.0000 with replication, 10.0000 without. Both are in the proof below.
- **Ten digits and an exponent.** The real LCD lays the exponent over its last three positions, so it shows only 7 digits in SCI. The brief asks for 10 digits plus the exponent, so this LCD has room for both.

## Declared concessions

- The caption strip under the LCD. It is invisible until used. It says "Not in this clone: NAME", and also "Off. Press ON to continue" when the machine is switched off.
- A loaded page always starts fresh, at FIX 4 and DEG. ON switches the machine off and on with its memory kept, but nothing survives closing the page.

## Keys that fully work

- **Entry:** 0–9, decimal point, EEX, CHS, ←, CLx, ENTER
- **Stack:** x≷y, R↓, R↑, LSTx
- **Arithmetic:** + − × ÷, √x, x², 1/x, yˣ, eˣ, LN, 10ˣ, LOG, %, Δ%, ABS, INT, FRAC, RND, π, x! (also the Gamma function for non-whole numbers)
- **Angles:** SIN, COS, TAN and inverses in DEG, RAD, GRD; HYP and HYP⁻¹ with SIN, COS, TAN; →R, →P, →H.MS, →H, →RAD, →DEG
- **Registers:** STO and RCL on 0–9 and .0–.9, with + − × ÷ between; x≷ with a register
- **Statistics:** Σ+, Σ−, x̄, s, L.R., ŷ,r, P y,x, C y,x, RCL Σ+
- **Display and shifts:** FIX, SCI, ENG, f, g, ON
- **Clearing:** CLEAR Σ, CLEAR REG, CLEAR PREFIX (shows all ten digits briefly)
- **Random numbers:** RAN #, with STO f RAN # to set the seed

## Keys that announce

33 functions leave the stack, the display and any half-typed number untouched:

A, B, C, D, E, MATRIX, SOLVE, x≤y, SST, LBL, BST, GTO, DIM, (i), I, RESULT, SF, DSE, CF, ISG, F?, ∫, x=0, R/S, PSE, P/R, GSB, RTN, CLEAR PRGM, Re≷Im, TEST, USER, MEM.

Prefix forms such as STO I, RCL MATRIX or FIX I announce too. There is no program mode, so there is no PRGM annunciator.

## Behaviour that may look like a fault

- **Statistics share registers R2–R7 with STO,** as on the original (n, Σx, Σx², Σy, Σy², Σxy). If you store something in R2 or R3 and then use Σ+, press f CLEAR Σ first.
- **After an error, the next key only clears the message.** Error 0 is an undefined operation; Error 2 is missing statistics.
- Results past 9.999999999 × 10⁹⁹ show that value and blink. TAN of 90° does this.
- Numbers too large or too small for FIX switch to SCI.

I had no real machine or manual to test against. These details are from memory: the RAN # formula, Error 0 for x! of a negative whole number, overflow for TAN 90°, and RCL arithmetic saving LSTx. The original also used a shortened π in RAD; this clone uses true π, so the last digits of SIN near π can differ from a real 15C.

## Executed proof

Each line was run on a fresh page in Chromium at 844 × 390 by tapping the on-screen keys. The result was read from the lit LCD segments.

| Setting | Keys | Display |
|---|---|---|
| FIX 4 | 3 ENTER 4 + | 7.0000 |
| FIX 4 | 0.1 ENTER 0.2 + | 0.3000 |
| FIX 4 | 30 SIN | 0.5000 |
| FIX 4 | 2 ENTER 3 yˣ | 8.0000 |
| FIX 4 | 5 ENTER 3 − g LSTx | 3.0000 |
| FIX 4 | 2 Σ+ 4 Σ+ 6 Σ+ g x̄ | 4.0000 |
| FIX 9 | 1 ENTER 3 ÷ | 0.333333333 |
| FIX 9 | 2 ENTER 3 ÷ | 0.666666667 |
| FIX 9 | 2 √x | 1.414213562 |
| FIX 4 | 1 ENTER 2 ENTER 3 ENTER 4 + + | 9.0000 |
| FIX 4 | 1 ENTER 2 ENTER 3 ENTER 4 + + + + | 11.0000 |

Other checks, all passing:

- **Engine:** 16,229 random calculations matched mpmath to all ten digits. The engine uses whole-number (BigInt) arithmetic only.
- **Behaviour:** 394 checks of entry, stack, registers, statistics, formats and errors.
- **Layout:** nine screen sizes from 390 × 844 to 2560 × 1080, all 39 keys visible and tappable, proportions constant. This was Chromium only; I have not tried Safari, Firefox or a physical phone.

## The teaching extra: Stack X-ray

It sits outside the machine. It shows T, Z, Y, X and LSTx live, says in a sentence what the last key did, and says whether the next number will push the stack or replace X. A stack tape records each step. Six short lessons play themselves on the real on-screen keys.

There is also a quiet key click, with an off button, and a physical keyboard works.

## The Voyager key on its own

`source/voyager-key/` holds the key with no calculator logic:

- `voyager-key.css`: the styles, with the markup in the header comment. Size it with one variable, `--vk-u`
- `voyager-key-fonts.css`: the lettering, embedded
- `voyager-key.js`: optional helper that writes the markup
- `voyager-key-specimen.html`: one key at three sizes with its zones labelled, plus the variants. It opens by itself

The embedded lettering is cut down from Inter and Liberation Serif (SIL Open Font License) and DejaVu Sans (Bitstream Vera licence). It is typeset text on every device, never an image.

To rebuild: `node source/build.mjs`.
