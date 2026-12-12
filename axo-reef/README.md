# Axo Reef 🫧

An original Roblox collector simulator by Okanfxlabs. Axo, a chubby pink
axolotl with a tiny bubble on his head, and his buddies wander your reef
dropping Pearls. Collect, sell, hatch, merge, rebirth.

**The loop (v1):**
1. Axo buddies wander your plot and drop **Pearls** every 3 seconds.
2. Walk over Pearls to collect them, then step into the **Sell Ring** to turn them into **Coins**.
3. Spend Coins on **Coral Eggs** at the **Egg Pedestal**.
4. Eggs hatch buddies in **6 tiers** (Common → Secret). Rarer means more income.
5. **Merge** 3 identical buddies into 1 of the next tier.
6. **Rebirth**: reset Coins + normal buddies for a permanent income multiplier. You always keep 1 starter Axo.

> **Status, honestly:** this project was written and checked code-first in a
> cloud session with no Roblox Studio. It **builds with Rojo, compiles, and
> passes 489 automated checks**, including a 0-problem type check against the
> Roblox API. It has **not** been played in Studio yet. Your first playtest is
> the checklist below.

---

## Step 1: Install Rojo (one time, about 5 minutes)

Rojo turns this folder into a Roblox place file.

**Windows**
1. Go to <https://github.com/rojo-rbx/rojo/releases/tag/v7.4.4>.
2. Download **`rojo-7.4.4-windows-x86_64.zip`** and unzip it.
3. Put `rojo.exe` **inside this `axo-reef` folder** (next to `default.project.json`).

**Mac**
1. Same page; download **`rojo-7.4.4-macos-aarch64.zip`** (M1/M2/M3/M4 Macs) or
   **`rojo-7.4.4-macos-x86_64.zip`** (older Intel Macs). Unzip it.
2. Put `rojo` inside this `axo-reef` folder.
3. Open **Terminal**, type `cd ` (with a space), drag the `axo-reef` folder into
   the Terminal window, and press Enter. Then run:
   `chmod +x rojo && xattr -d com.apple.quarantine rojo`
   (If the second part says "No such xattr", that's fine.)

## Step 2: Build the game file and open it in Studio

**Windows:** open the `axo-reef` folder, click the address bar, type `powershell`, press Enter, then run:
```
.\rojo.exe build -o AxoReef.rbxlx
```
**Mac (Terminal, inside the folder):**
```
./rojo build -o AxoReef.rbxlx
```
You should see `Built project to AxoReef.rbxlx`. **Double-click `AxoReef.rbxlx`**
and it opens in Roblox Studio with the whole world, scripts and UI.

> **Live sync (optional, for editing code while Studio is open):** in Studio
> install the **Rojo** plugin (Toolbox → Plugins → search "Rojo", by
> rojo-rbx, version 7.4.x), run `rojo serve` (Windows: `.\rojo.exe serve`) in
> the folder, then click **Rojo → Connect** in Studio. Code edits in the folder
> now appear in Studio instantly. Without this, rebuild with Step 2 after edits.

## Step 3: Press Play

Press **Play (F5)**. Without saving turned on you'll see the toast
*"Studio test mode: progress is not saved."* That is the safe fallback: the
game is fully playable, but nothing is written. Now run the **10-minute
playtest checklist** further down.

## Step 4: Turn on saving (DataStores)

1. **File → Publish to Roblox** (create a new experience; keep it private for now).
2. **Home → Game Settings → Security** → turn on **Enable Studio Access to API Services** → **Save**.
3. Press Play again. The "not saved" toast should no longer appear, and the
   Output window should **not** show `MEMORY MODE`.
4. Test it: get some Coins, Stop, Play again, and your Coins are back.

## Step 5: Create Game Pass and Product IDs, paste them into CONFIG.lua

Until you do this, every shop button safely says **"Coming soon"**.

All IDs go in **one file: `src/shared/CONFIG.lua`**. Each slot is marked
`-- TODO(Creator Hub)` and currently `Id = 0`.

**Game Passes (2):** go to <https://create.roblox.com> → **Creations** →
your Axo Reef experience → left menu **Monetization → Passes** → **Create a Pass**.
Create these, set each one **On Sale** with a price, and copy its **Pass ID** (a long number):

| Create | Paste into CONFIG.lua at | Suggested price |
|---|---|---:|
| 2x Pearls | `CONFIG.GamePasses.DoublePearls.Id` | 199 |
| Auto-Collect | `CONFIG.GamePasses.AutoCollect.Id` | 149 |

**Developer Products (8):** same experience → **Monetization → Developer Products** →
**Create a Developer Product**. Give it a name and price, save, and copy its **Product ID**:

| Create | Paste into CONFIG.lua at | Suggested price |
|---|---|---:|
| Coin Pack | `CONFIG.Products.CoinPack.Id` | 25 |
| +Luck Boost | `CONFIG.Products.LuckBoost.Id` | 29 |
| Rebirth Skip | `CONFIG.Products.RebirthSkip.Id` | 99 |
| Cyber Axo | `CONFIG.Skins.Cyber.Id` | 49 |
| Galaxy Axo | `CONFIG.Skins.Galaxy.Id` | 49 |
| Lava Axo | `CONFIG.Skins.Lava.Id` | 49 |
| Diamond Axo | `CONFIG.Skins.Diamond.Id` | 49 |
| Shadow Axo | `CONFIG.Skins.Shadow.Id` | 49 |

Example: change `Id = 0, -- TODO(Creator Hub): Game Pass ID for "2x Pearls"`
to `Id = 123456789, -- 2x Pearls`. Use **your real number**. Never guess one.
If a label price differs from the Creator Hub price, also update `PriceRobux`
next to it (that's only the text the shop shows).

Then rebuild (Step 2) or let live sync push it. In Studio, test purchases are
free and safe: Roblox shows a "test purchase" dialog and charges nothing.

## Step 6: Publish checklist

- [ ] Ran the 10-minute playtest below; everything ticked.
- [ ] Saving works (Step 4).
- [ ] All 10 IDs pasted, **or** you're fine with those items showing "Coming soon".
- [ ] Tested one purchase of each type in Studio (test purchase dialog).
- [ ] **Max players = 6** (there are 6 plots): Creator Hub → your experience → **Places** → the place → **Configure/Settings** → Server size / Max players. A 7th player would otherwise be politely kicked.
- [ ] Phone check: Studio → **Test** tab → **Device** → pick a phone, and confirm the HUD doesn't cover anything. The game asks phones for **portrait** mode.
- [ ] Experience **icon + thumbnails** made from your own Axo screenshots (no images from other games).
- [ ] Creator Hub: **Experience Questionnaire / maturity** filled in, **genre** set, **description** written.
- [ ] Promo codes in `src/server/PromoCodes.lua` match the codes in your videos (AXO, BUBBLE, SECRET).
- [ ] Publish (**File → Publish to Roblox**), then set the experience to **Public** when you're ready.

---

## 10-minute playtest checklist (Studio, in order)

Open **View → Output** first so you can watch for red errors and the `[AXO_ANALYTICS]` lines.

| # | Minute | Do this | Expect |
|---|---|---|---|
| 1 | 0:00 | Press Play | You spawn on your own plot, the sign says "YourName's Reef", 1 pink Axo with a bubble on his head wanders around. HUD top-left: Coins **120**, Pearls 0, a Rebirth bar, 4 buttons. Output: `[AxoReef] server started with 13 services` and an `"event":"session_start"` line. No red errors. |
| 2 | 0:15 | Watch Axo for 10 s | A Pearl drops about every 3 s. |
| 3 | 0:30 | Walk over the Pearls | They vanish; the HUD Pearls count goes up by 5 each. |
| 4 | 1:00 | Walk to the **SELL PEARLS** ring (hub, right side) and step in | Toast "+N Coins!", Coins go up, Pearls go to 0. |
| 5 | 1:30 | Walk to the **CORAL EGG** (hub, left side); the prompt shows "Hatch · 100 Coins". Press E (or tap) | Hatch window with a spinning 3D Axo and its tier; a new buddy appears on your plot; Coins drop by 100 and the price becomes 115. Output: `"event":"first_egg"`. |
| 6 | 2:00 | Hatch until you can't afford one | "Need N more Coins" toast; nothing breaks. |
| 7 | 3:00 | **Codes** → type `axo` → Redeem | "+500 Coins + a free Rare Egg", a blue **Rare** Axo appears. Output: `"event":"code_redeemed","code":"AXO","source":"tiktok_script_1_…"`. Redeem `AXO` again → "You already used AXO!". Try `nope` → "doesn't exist". |
| 8 | 4:00 | Collect/sell/hatch until you have 3 Commons → **Buddies** → **Merge 3** on Common | **Exactly one** Uncommon appears and exactly 3 Commons disappear (count them in the panel). Output: `"event":"first_merge"`. Tap Merge very fast several times: it never merges more than you have. |
| 9 | 5:00 | **Shop** | Every buy button says **Coming soon** (IDs not set yet) and tapping it only shows a "Coming soon!" toast, with no red error. 3 skins in the Daily Shop. |
| 10 | 6:00 | Test **Rebirth** fast: Stop, open `src/shared/CONFIG.lua`, change `RebirthBaseCost = 14000` to `500`, rebuild (Step 2) or let live sync update, Play, sell until the bar says REBIRTH READY → **Rebirth** → **REBIRTH NOW** → tap again to confirm | Plot clears, **exactly 1 fresh starter Axo** remains, Coins = 120, the Rebirth panel shows ×1.5, the egg prompt is back to 100. Output: `"event":"rebirth"`. **Then set it back to `14000`.** |
| 11 | 8:00 | Phone layout: **Test → Device → iPhone 14** (or any phone), Play | Single column top-left under the Roblox bar; no button under the coin counter; the thumbstick area (bottom-left) is clear; panels open centred with a 44px **X**. |
| 12 | 9:00 | Stop. If saving is on (Step 4), Play again | Coins, buddies, rebirths, redeemed codes all came back. Output on Stop: `"event":"quit_before_first_rebirth"` (if you hadn't rebirthed). |
| 13 | 10:00 | **Test → Clients and Servers → 2 Players → Start** | Two windows, two different plots, two names on two signs. Each sees only their own Pearls being collectable. |

If anything fails, copy the red Output text and the step number into your next request.

---

## Promo codes and "which TikTok sent this player?"

- Codes live in **`src/server/PromoCodes.lua`** (server-only, so players can't read them).
- **Add a code = add one line:** `REEF = { source = "tiktok_video_4", active = true },`
- Each code gives **500 Coins + 1 free Rare Egg**, once per player.
- Every redemption is tracked 3 ways:
  1. An Output / Developer Console line: `[AXO_ANALYTICS] {"event":"code_redeemed","code":"AXO","source":"tiktok_script_1_…","isFirstCode":true,…}`
  2. **Creator Hub → your experience → Analytics → Custom Events** (`code_redeemed`, etc.; may take a day to show).
  3. A running total per code in a DataStore. Read it in Studio (with API access on) via the Command Bar:
     `print(game:GetService("DataStoreService"):GetDataStore("AxoReef_CodeRedemptions_v1"):GetAsync("AXO"))`
- Each player's save also remembers `FirstCodeSource` (the TikTok that brought them), and it's included in their `session_start` and `quit_before_first_rebirth` events.

## Analytics events

| Event | When |
|---|---|
| `session_start` | Player joins (rebirths, coins, returning?, saveMode, firstCodeSource) |
| `first_egg` | First egg ever (tier, seconds into session) |
| `first_merge` | First merge ever |
| `rebirth` | Every rebirth (paid or skip) |
| `quit_before_first_rebirth` | Player leaves with 0 rebirths (time, progress %, eggs, merges, source) |
| `code_redeemed` | A promo code is used (code, source) |
| `purchase_granted`, `big_hatch` | Robux purchase granted; Legendary/Secret hatched |

Turn off the Creator Hub copy with `CONFIG.Analytics.UseRobloxAnalytics = false`.

---

## How it's built (map)

```
default.project.json     Rojo project → a Roblox place
world/AxoReef/           Workspace.AxoReef: Ground, Hub (Spawn, EggPedestal, SellRing), Plots (Plot1..6 → Base)
src/shared/              ReplicatedStorage.Shared
  CONFIG.lua             ★ every price, odd, skin and Robux ID
  Economy.lua            pure economy math (prices, odds roll, merge, rebirth)
  HudLayout.lua          pure HUD layout math (tested at 390px)
  AxoBuilder.lua         builds Axo from Parts: 6 tiers, 5 skins, no assets
src/server/              ServerScriptService.Server
  Main.server.lua        ★ the ONLY server Script; requires each service once
  PromoCodes.lua         ★ the code table
  Services/              Data, Remote, World, Plot, Shop, Buddy, Pearl, Egg,
                         Merge, Rebirth, PromoCode, Session, Analytics
src/client/              StarterPlayerScripts.Client
  Main.client.lua        the only LocalScript: sends intent, shows state
  HUD.lua                the whole UI, built in code
tests/run_tests.luau     489 checks: odds, merge, rebirth, minute-5 sim, HUD layout
tools/check.sh           build + syntax + type-check + tests + duplicate-script guard
```

**Security model:** the server owns Coins, Pearls, hatching, merging, rebirth,
shop and codes. The client only says what it *wants* ("merge tier 2", "redeem
AXO") through RemoteEvents. The server re-checks everything, rate-limits every
remote, and never reads a number from the client. Pearl pickup and selling
use the server's own view of where your character stands; no remote is involved.

**Why there's exactly one merge:** all game logic is ModuleScripts loaded once
by `Main.server.lua`. `tools/check.sh` fails if a second server Script, a
second Merge handler or a second `ProcessReceipt` ever appears.

## For developers

`tools/check.sh` runs everything. It needs `rojo`, `luau`, `luau-compile` and
`luau-analyze` (from <https://github.com/luau-lang/luau/releases>). For the full
Roblox type check, also set `LUAU_LSP` (from <https://github.com/JohnnyMorganz/luau-lsp/releases>)
and `ROBLOX_DEFS` (that release's `scripts/globalTypes.d.luau`):

```
ROJO=./rojo LUAU_DIR=/path/to/luau LUAU_LSP=/path/to/luau-lsp ROBLOX_DEFS=/path/to/globalTypes.d.luau tools/check.sh
```
