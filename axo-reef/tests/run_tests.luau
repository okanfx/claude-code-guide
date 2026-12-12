--[[
	Axo Reef — plain-Luau tests (no Roblox needed).
	Run:  luau tests/run_tests.luau      (or tools/check.sh, which runs everything)

	Loads the REAL shared modules (CONFIG, Economy, HudLayout) the game uses:
	  1. CONFIG sanity (odds = 100%, merges always gain, no invented IDs)
	  2. Hatch roll + luck weights
	  3. Merge rules (3 -> 1, top tier can't merge, never empties a reef)
	  4. Rebirth rules (always keeps 1 starter, keeps Secret)
	  5. Minute-5 first-rebirth simulation (2,000 simulated players)
	  6. HUD layout at 390x844 and other screens (44px taps, no overlaps)
]]

local CONFIG = require("../src/shared/CONFIG")
local Economy = require("../src/shared/Economy").new(CONFIG)
local HudLayout = require("../src/shared/HudLayout")

local passed, failed = 0, 0
local function check(cond: boolean, name: string)
	if cond then
		passed += 1
	else
		failed += 1
		print("  FAIL: " .. name)
	end
end
local function section(name: string)
	print("\n== " .. name .. " ==")
end

---------------------------------------------------------------------------
section("1. CONFIG sanity")
local sum = 0
for _, t in CONFIG.Tiers do
	sum += t.Odds
end
check(#CONFIG.Tiers == 6, "6 tiers")
check(math.abs(sum - 100) < 1e-9, "odds sum to 100 (got " .. sum .. ")")
check(CONFIG.Tiers[6].Odds == 0.1, "Secret is 1 in 1,000")
for i = 1, 5 do
	local ratio = CONFIG.Tiers[i + 1].PearlValue / CONFIG.Tiers[i].PearlValue
	check(ratio > 3, ("merging %s -> %s gains income (ratio %.2f > 3)"):format(CONFIG.Tiers[i].Name, CONFIG.Tiers[i + 1].Name, ratio))
end
check(CONFIG.Economy.StartingCoins >= Economy.eggPrice(0), "starting Coins buy the 2nd egg immediately")
check(CONFIG.Economy.RebirthStartingCoins >= Economy.eggPrice(0), "after rebirth you can buy an egg immediately")
local todo = 0
local function idCheck(group, name)
	for key, item in group do
		check(type(item.Id) == "number" and item.Id >= 0 and item.Id % 1 == 0, name .. "." .. key .. " Id is a whole number >= 0")
		if item.Id == 0 then
			todo += 1
		end
	end
end
idCheck(CONFIG.GamePasses, "GamePasses")
idCheck(CONFIG.Products, "Products")
idCheck(CONFIG.Skins, "Skins")
local skinCount = 0
for _, k in CONFIG.SkinOrder do
	skinCount += 1
	check(CONFIG.Skins[k] ~= nil and CONFIG.Skins[k].PriceRobux == 49, "skin " .. k .. " listed at 49 Robux")
end
check(skinCount == 5, "5 skins")
print(("  monetization IDs still TODO (0 = 'Coming soon'): %d"):format(todo))

---------------------------------------------------------------------------
section("2. Hatch roll")
check(Economy.rollTier(0, false) == 1, "roll 0 -> Common")
check(Economy.rollTier(0.5999, false) == 1, "roll 0.5999 -> Common")
check(Economy.rollTier(0.6001, false) == 2, "roll 0.6001 -> Uncommon")
check(Economy.rollTier(0.99905, false) == 6, "roll 0.99905 -> Secret")
check(Economy.rollTier(0.999999, false) == 6, "roll 0.999999 -> Secret")
local lw = Economy.hatchWeights(true)
local lsum = 0
for i = 1, 6 do
	lsum += lw[i]
end
check(math.abs(lsum - 100) < 1e-9, "luck weights sum to 100")
check(math.abs(lw[6] - 0.2) < 1e-9, "luck doubles Secret to 0.2%")
math.randomseed(42)
local counts = { 0, 0, 0, 0, 0, 0 }
local N = 1000000
for _ = 1, N do
	local t = Economy.rollTier(math.random(), false)
	counts[t] += 1
end
for i, t in CONFIG.Tiers do
	local pct = counts[i] / N * 100
	check(math.abs(pct - t.Odds) < math.max(0.05, t.Odds * 0.03), ("%s observed %.3f%% vs published %.3f%%"):format(t.Name, pct, t.Odds))
	print(("  %-9s published %6.2f%%  observed %7.3f%%  (1,000,000 rolls)"):format(t.Name, t.Odds, pct))
end

---------------------------------------------------------------------------
section("3. Merge")
local b = { { Id = "a", Tier = 1, Starter = true }, { Id = "b", Tier = 1 }, { Id = "c", Tier = 1 }, { Id = "d", Tier = 1 } }
local nb = Economy.applyMerge(b, 1, "n1")
check(nb ~= nil and nb.Tier == 2, "3 Common -> 1 Uncommon")
check(#b == 2, "4 buddies -> 2 after one merge")
local starterKept = false
for _, x in b do
	if x.Starter then
		starterKept = true
	end
end
check(starterKept, "merge uses non-starter buddies first")
check(Economy.applyMerge(b, 1, "n2") == nil, "can't merge with only 1 Common left")
check(#b == 2, "failed merge changes nothing")
local top = { { Id = "s1", Tier = 6 }, { Id = "s2", Tier = 6 }, { Id = "s3", Tier = 6 } }
check(Economy.applyMerge(top, 6, "x") == nil and #top == 3, "Secret (top tier) can't merge")
check(not Economy.canMerge(top, 0) and not Economy.canMerge(top, 7), "invalid tier ids rejected")
local three = { { Id = "1", Tier = 1 }, { Id = "2", Tier = 1 }, { Id = "3", Tier = 1 } }
Economy.applyMerge(three, 1, "x")
check(#three == 1, "a merge never leaves a reef empty")

---------------------------------------------------------------------------
section("4. Rebirth")
local data = {
	Coins = 99999, Pearls = 50, EggsThisRun = 20, Rebirths = 0, RebirthMultiplier = 1,
	Buddies = { { Id = "x", Tier = 6 }, { Id = "y", Tier = 5 }, { Id = "z", Tier = 1, Starter = true } },
}
Economy.applyRebirth(data, "st")
local starters, secrets = 0, 0
for _, x in data.Buddies do
	if x.Starter then
		starters += 1
	end
	if x.Tier == 6 then
		secrets += 1
	end
end
check(starters == 1, "exactly 1 starter Axo after rebirth")
check(secrets == 1, "Secret Axo kept through rebirth")
check(#data.Buddies == 2, "normal buddies removed")
check(data.Coins == CONFIG.Economy.RebirthStartingCoins and data.Pearls == 0 and data.EggsThisRun == 0, "Coins/Pearls/egg price reset")
check(data.Rebirths == 1 and data.RebirthMultiplier == 1.5, "multiplier x1.5 after first rebirth")
local empty = { Coins = 0, Pearls = 0, EggsThisRun = 0, Rebirths = 3, RebirthMultiplier = 2.5, Buddies = {} }
Economy.applyRebirth(empty, "st2")
check(#empty.Buddies == 1 and empty.Buddies[1].Starter, "even an empty reef gets a starter after rebirth (no soft-lock)")

---------------------------------------------------------------------------
section("5. Minute-5 first-rebirth simulation")
--[[
	Reference player (documented in BALANCE.md):
	  * starts with 120 Coins + 1 starter Common
	  * buys an egg whenever affordable WHILE the next egg costs <= 25% of the
	    rebirth cost (the HUD then says "Save for Rebirth!"), then saves
	  * merges as soon as 3 match
	  * collects 90% of Pearls and sells every 15 seconds
	  * no passes, no codes, no Robux
]]
local E = CONFIG.Economy
local function simulate(seed: number, rebirths: number)
	math.randomseed(seed)
	local coins = (rebirths == 0) and E.StartingCoins or E.RebirthStartingCoins
	local buddies = { { Id = "s", Tier = 1, Starter = true } }
	local held, t, eggs, nextId = 0, 0, 0, 1
	local cost = Economy.rebirthCost(rebirths)
	while t < 7200 do
		while #buddies < E.BuddyCap do
			local price = Economy.eggPrice(eggs)
			if price > E.SaveHintFraction * cost or coins < price then
				break
			end
			coins -= price
			eggs += 1
			nextId += 1
			table.insert(buddies, { Id = tostring(nextId), Tier = Economy.rollTier(math.random(), false) })
			local merged = true
			while merged do
				merged = false
				for tier = 1, 5 do
					if Economy.canMerge(buddies, tier) then
						nextId += 1
						Economy.applyMerge(buddies, tier, tostring(nextId))
						merged = true
					end
				end
			end
		end
		if coins >= cost then
			return t, eggs
		end
		t += 1
		held += 0.9 * Economy.incomePerSecond(buddies, false)
		if t % 15 == 0 then
			coins += Economy.sellValue(held, rebirths)
			held = 0
		end
	end
	return t, eggs
end
local function percentiles(rebirths: number)
	local times, eggCounts = {}, {}
	for seed = 1, 2000 do
		local t, e = simulate(seed, rebirths)
		table.insert(times, t)
		table.insert(eggCounts, e)
	end
	table.sort(times)
	table.sort(eggCounts)
	return times, eggCounts
end
local times, eggCounts = percentiles(0)
local function fmt(s)
	return ("%d:%02d"):format(s // 60, s % 60)
end
print(("  first rebirth (cost %d): p10 %s | p25 %s | MEDIAN %s | p75 %s | p90 %s | median eggs %d"):format(
	Economy.rebirthCost(0), fmt(times[200]), fmt(times[500]), fmt(times[1000]), fmt(times[1500]), fmt(times[1800]), eggCounts[1000]))
check(times[1000] >= 240 and times[1000] <= 360, "median first rebirth between 4:00 and 6:00")
local t2 = percentiles(1)
print(("  second rebirth (cost %d, x1.5): median %s after the first"):format(Economy.rebirthCost(1), fmt(t2[1000])))
local t3 = percentiles(2)
print(("  third rebirth (cost %d, x2.0): median %s after the second"):format(Economy.rebirthCost(2), fmt(t3[1000])))
check(t2[1000] > times[1000], "2nd rebirth takes longer than the 1st (progression curve)")

---------------------------------------------------------------------------
section("6. HUD layout")
local screens = {
	{ name = "iPhone portrait 390x844 (full screen, 58px top bar)", w = 390, h = 844, inset = 58 },
	{ name = "iPhone portrait 390x786 (CoreUISafeInsets area)", w = 390, h = 786, inset = 0 },
	{ name = "small phone 320x568", w = 320, h = 568, inset = 58 },
	{ name = "iPhone SE 375x667", w = 375, h = 667, inset = 58 },
	{ name = "phone landscape 844x390", w = 844, h = 390, inset = 58 },
	{ name = "tablet 768x1024", w = 768, h = 1024, inset = 58 },
	{ name = "desktop 1920x1080", w = 1920, h = 1080, inset = 58 },
}
local MIN = HudLayout.MIN_TAP
local function inside(a, b)
	return a.x >= b.x and a.y >= b.y and a.x + a.w <= b.x + b.w and a.y + a.h <= b.y + b.h
end
for _, sc in screens do
	local L = HudLayout.compute(sc.w, sc.h, sc.inset)
	local ok0 = failed
	-- HUD state: column visible
	local hudRects = {}
	for name, r in L.items do
		if name ~= "ButtonArea" then
			hudRects[name] = r
		end
	end
	local visibleButtons = 0
	for name, r in L.buttons do
		check(r.w >= MIN and r.h >= MIN, sc.name .. ": button " .. name .. " >= 44px")
		if inside(r, L.items.ButtonArea) then
			visibleButtons += 1
			hudRects["Button_" .. name] = r
		end
	end
	check(visibleButtons >= 1, sc.name .. ": at least one full button visible without scrolling")
	check(L.items.ButtonArea.h >= MIN, sc.name .. ": button area >= 44px tall")
	check(L.items.Coins.w >= MIN and L.items.Coins.h >= MIN, sc.name .. ": coin counter >= 44px")
	hudRects.Toast = L.toast
	local names = {}
	for k in hudRects do
		table.insert(names, k)
	end
	table.sort(names)
	for i = 1, #names do
		local a = hudRects[names[i]]
		check(a.y >= sc.inset, sc.name .. ": " .. names[i] .. " below the top bar")
		check(inside(a, L.viewport), sc.name .. ": " .. names[i] .. " on screen")
		for zname, z in L.zones do
			check(not HudLayout.overlaps(a, z), sc.name .. ": " .. names[i] .. " clear of " .. zname .. " zone")
		end
		for j = i + 1, #names do
			check(not HudLayout.overlaps(a, hudRects[names[j]]), sc.name .. ": " .. names[i] .. " does not overlap " .. names[j])
		end
	end
	-- Modal state: column hidden, only modal elements
	check(L.modalClose.w >= MIN and L.modalClose.h >= MIN, sc.name .. ": modal close >= 44px")
	check(inside(L.modalClose, L.modal) and inside(L.modalTitle, L.modal) and inside(L.modalBody, L.modal), sc.name .. ": modal parts inside modal")
	check(not HudLayout.overlaps(L.modalClose, L.modalTitle) and not HudLayout.overlaps(L.modalClose, L.modalBody), sc.name .. ": modal close not covered")
	check(inside(L.modal, L.viewport) and L.modal.y >= sc.inset, sc.name .. ": modal on screen, below top bar")
	check(L.modalBody.w - 134 >= MIN, sc.name .. ": panel rows leave room for a 126px button + label")
	print(("  %-52s %s  column=%dx%d %s%s"):format(
		sc.name, failed == ok0 and "PASS" or "FAIL", L.column.w, L.column.h,
		L.compact and "compact" or "full", L.buttonsScroll and " (buttons scroll)" or ""))
end
do
	local L = HudLayout.compute(390, 844, 58)
	print("  390x844 rects (x, y, w, h):")
	for _, k in { "Coins", "Pearls", "RebirthBar", "ButtonArea" } do
		local r = L.items[k]
		print(("    %-11s %3d, %3d, %3d, %3d"):format(k, r.x, r.y, r.w, r.h))
	end
	for _, k in HudLayout.BUTTONS do
		local r = L.buttons[k]
		print(("    %-11s %3d, %3d, %3d, %3d"):format(k, r.x, r.y, r.w, r.h))
	end
	local z = L.zones.thumbstick
	print(("    %-11s %3d, %3d, %3d, %3d   (reserved)"):format("thumbstick", z.x, z.y, z.w, z.h))
end

---------------------------------------------------------------------------
print(("\nRESULT: %d passed, %d failed"):format(passed, failed))
if failed > 0 then
	error("tests failed")
end
