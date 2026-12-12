# Axo Reef — Balance

Every number here lives in **`src/shared/CONFIG.lua`** and is used by the real
game code (`src/shared/Economy.lua`). The minute-5 figures come from
`tests/run_tests.luau`, which simulates 2,000 players with those same functions.
Change a number in CONFIG, run `tools/check.sh`, and the test tells you if the
minute-5 target still holds (it fails if the median leaves 4:00–6:00).

## 1. The design target, worked backwards

| Target | How it's met |
|---|---|
| A 2nd egg on second 1 | Start with **120 Coins**; the first egg costs **100**. |
| First rebirth at about **minute 5** | Rebirth cost **14,000** + egg price ×1.15 per egg + the "Save for Rebirth!" hint → **median 5:00**. |
| Never soft-locked | You always keep 1 starter Axo (5 Coins every 3 s), so a 100-Coin egg is always 60 s away even with 0 Coins. Rebirth also gives back 120 Coins, enough for an egg right away. |
| Merging always feels good | Each tier's Pearl is worth **3.6–4.4×** the tier below, so 3 → 1 always *raises* income (and frees 2 plot slots). |

## 2. Tiers, odds, income

Coral Egg odds (published in code: `CONFIG.Tiers[*].Odds`; the HUD shows them in the Buddies panel).

| Tier | Odds | 1 in… | Pearl value (every 3 s) | Income / s | With 2x Pearls pass |
|---|---:|---:|---:|---:|---:|
| Common | 60% | 1.7 | 5 | 1.67 | 3.33 |
| Uncommon | 25% | 4 | 18 | 6 | 12 |
| Rare | 10% | 10 | 65 | 21.7 | 43.3 |
| Epic | 4% | 25 | 240 | 80 | 160 |
| Legendary | 0.9% | 111 | 900 | 300 | 600 |
| **Secret** | **0.1%** | **1,000** | 4,000 | 1,333 | 2,667 |

Measured by the test, 1,000,000 rolls: 60.009 / 24.995 / 10.015 / 3.986 / 0.895 / 0.099 %.

Average Pearl value per hatch = 35.7 (11.9 Coins/s per egg), but that average is
pulled up by the rare tiers. A typical egg is a Common.

**+Luck Boost** (15 min): every non-Common weight ×2, Common takes the rest:
Common 20% · Uncommon 50% · Rare 20% · Epic 8% · Legendary 1.8% · Secret 0.2%.

**Free Rare Egg** (promo codes): 100% Rare.

## 3. Merge math (3 identical → 1 of the next tier)

| Merge | Income before (3 buddies) | Income after (1 buddy) | Gain |
|---|---:|---:|---:|
| 3 Common → Uncommon | 15 / 3 s | 18 / 3 s | +20% |
| 3 Uncommon → Rare | 54 | 65 | +20% |
| 3 Rare → Epic | 195 | 240 | +23% |
| 3 Epic → Legendary | 720 | 900 | +25% |
| 3 Legendary → Secret | 2,700 | 4,000 | +48% |
| Secret | — | — | top tier, can't merge |

Plus every merge frees 2 of your **24** plot slots. Buying eggs stops at 24
buddies, so a full plot forces a merge.

## 4. Egg price

`price = round(100 × 1.15^n)`, where n = eggs bought **since your last rebirth**.

| Egg # | Price | Total spent |
|---:|---:|---:|
| 1 | 100 | 100 |
| 2 | 115 | 215 |
| 3 | 132 | 347 |
| 5 | 175 | 674 |
| 10 | 352 | 2,030 |
| 15 | 708 | 4,758 |
| 20 | 1,423 | 10,245 |
| 25 | 2,863 | 21,280 |
| 26 | 3,292 | 24,572 |
| 27 | 3,786 | ← over 25% of 14,000, so the HUD says **"Save for Rebirth!"** |

## 5. Rebirth

| Rebirth # | Cost (Coins) | Multiplier after | Median time (sim) |
|---:|---:|---:|---:|
| 1 | 14,000 | ×1.5 | **5:00** from first join |
| 2 | 42,000 | ×2.0 | 6:00 after the 1st |
| 3 | 126,000 | ×2.5 | 9:00 after the 2nd |
| 4 | 378,000 | ×3.0 | — |
| n | 14,000 × 3^(n−1) | 1 + 0.5·n | — |

Rebirth **resets**: Coins (to 120), held Pearls, every normal buddy, egg price.
Rebirth **keeps**: the multiplier (forever), Secret Axos, skins, passes, and you
**always get 1 fresh starter Axo**. The multiplier is applied when you sell.

## 6. The minute-5 first-rebirth calculation

**The reference player** (no Robux, no codes):
1. Starts with 120 Coins and 1 starter Common.
2. Buys an egg whenever they can afford one, **while** the next egg costs ≤ 25% of
   the rebirth cost (the HUD bar then switches to "Save for Rebirth!"); after that, saves.
3. Merges as soon as 3 match.
4. Collects 90% of Pearls and sells every 15 s (a walk to the ring).

**Spending budget to reach rebirth at 5:00:**

```
Eggs 1–26 (stop when egg 27 would cost 3,786 > 25% × 14,000 = 3,500)
  = 100 + 115 + 132 + … + 3,292                =  24,572 Coins
Rebirth                                        =  14,000 Coins
Start money                                    =   −120 Coins
---------------------------------------------------------------
Coins to EARN in the first run                 ≈  38,452 Coins
Over 300 seconds                               ≈  128 Coins/s average
```

**Is ~128 Coins/s average realistic?** The median simulated player's income ramps like this:

| Time | Eggs bought | Income (Coins/s, after the 90% collection) | Reef (after merges) |
|---:|---:|---:|---|
| 1:00 | 4 | ~34 | Uncommon, Uncommon, Rare |
| 2:00 | 14 | ~123 | Rare, Rare, Epic |
| 3:00 | 21 | ~188 | Uncommon, Rare, Epic, Epic |
| 4:00 | 25 | ~334 | 2 Uncommon, Rare, Legendary |
| 5:00 | 26 | ~335 | → **REBIRTH** |

The average of that ramp across 0–5:00 is ≈ 128 Coins/s, which matches the budget.

**Simulated across 2,000 players** (`tests/run_tests.luau`, real Economy code):

| p10 | p25 | **median** | p75 | p90 | median eggs |
|---:|---:|---:|---:|---:|---:|
| 2:45 | 3:45 | **5:00** | 6:30 | 8:00 | 26 |

Lucky early Epics land people at ~3 minutes; unlucky all-Common runs take ~8.
A promo code (+500 Coins + a Rare, worth 21.7 Coins/s) pulls the slow tail in by roughly a minute.

## 7. Shop prices (Robux, shown as labels; you set real prices on Creator Hub)

| Item | Type | Label price | What it does |
|---|---|---:|---|
| 2x Pearls | Game Pass | 199 | Every Pearl dropped is worth ×2 |
| Auto-Collect | Game Pass | 149 | All Pearls on your plot are collected wherever you are |
| Coin Pack | Dev Product | 25 | +5,000 Coins × your rebirth multiplier |
| +Luck Boost | Dev Product | 29 | 2× rare odds for 15 min (stacks time) |
| Rebirth Skip | Dev Product | 99 | Rebirth now without paying Coins |
| Cyber / Galaxy / Lava / Diamond / Shadow Axo | Dev Product (Daily Shop) | **49** each | Owned forever; recolours all your buddies. 3 of the 5 rotate in each UTC day. |

The 2x Pearls pass halves the minute-5 path to ~2:30–3:00, which is fine: it's
a paid acceleration, and the second rebirth costs 3× more.

## 8. Other tuning

| Setting | Value |
|---|---|
| Pearl drop interval | every 3 s per buddy |
| Pickup radius | 9 studs |
| Max Pearls lying on a plot | 80 (after that, new drops add value to an existing Pearl, so nothing is lost) |
| Plot buddy cap | 24 |
| Promo code reward | 500 Coins + 1 Rare Egg, once per code per player |
| Plots per server | 6 (set Max Players = 6) |
