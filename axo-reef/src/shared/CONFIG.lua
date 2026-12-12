--[[
	AXO REEF — CONFIG
	=================
	The ONE place to change prices, odds, IDs and tuning.
	This module is PURE DATA (no Roblox types), so the economy tests in
	tests/run_tests.luau can load it outside Studio.

	>>> MONETIZATION IDs <<<
	Every `Id = 0` below is a TODO. Paste the number from Creator Hub
	(see README.md, "Step 5"). While an Id is 0 the matching shop button shows
	"Coming soon" and the server refuses to open a purchase prompt, so nothing
	errors. NEVER type a made-up number here.

	The PriceRobux values are only what the shop LABEL shows. The real price is
	whatever you set on Creator Hub, so keep the two in sync by hand.
]]

local CONFIG = {}

CONFIG.GameName = "Axo Reef"

---------------------------------------------------------------------------
-- ECONOMY (see BALANCE.md for the math behind every number)
---------------------------------------------------------------------------
CONFIG.Economy = {
	StartingCoins = 120, -- buys the 2nd egg (100) right away
	RebirthStartingCoins = 120, -- Coins reset to this on rebirth: 1 egg right away again

	EggBasePrice = 100,
	EggPriceGrowth = 1.15, -- price = EggBasePrice * Growth ^ (eggs bought this rebirth run)

	PearlDropInterval = 3, -- seconds between drops, per buddy
	BuddyCap = 24, -- max buddies on a plot (buying eggs is blocked at cap; merge frees space)
	PickupRadius = 9, -- studs: walk near Pearls to scoop them
	MaxPearlsOnPlot = 80, -- after this, new drops add value to an existing Pearl (nothing is lost)

	RebirthBaseCost = 14000,
	RebirthCostGrowth = 3, -- cost = Base * Growth ^ rebirths
	RebirthMultiplierPerRebirth = 0.5, -- multiplier = 1 + 0.5 * rebirths (applies when selling)

	-- HUD hint: when the next egg costs more than this fraction of the rebirth
	-- cost, the HUD says "Save for Rebirth!". BALANCE.md's minute-5 math
	-- assumes players follow this hint.
	SaveHintFraction = 0.25,

	DoublePearlsMultiplier = 2, -- 2x Pearls game pass: doubles the value of every Pearl dropped
}

---------------------------------------------------------------------------
-- TIERS + PUBLISHED HATCH ODDS (Coral Egg). Odds are percentages, sum = 100.
-- Colours are {R, G, B} 0-255. Material names are Enum.Material names.
---------------------------------------------------------------------------
CONFIG.Tiers = {
	{
		Id = 1, Name = "Common", Odds = 60, PearlValue = 5,
		Scale = 1.0, Body = { 255, 160, 190 }, Gill = { 235, 90, 140 }, Material = "SmoothPlastic",
		Accessory = "None", Glow = nil, Label = { 255, 255, 255 },
	},
	{
		Id = 2, Name = "Uncommon", Odds = 25, PearlValue = 18,
		Scale = 1.1, Body = { 150, 235, 190 }, Gill = { 60, 180, 120 }, Material = "SmoothPlastic",
		Accessory = "Seaweed", Glow = nil, Label = { 120, 255, 170 },
	},
	{
		Id = 3, Name = "Rare", Odds = 10, PearlValue = 65,
		Scale = 1.22, Body = { 140, 200, 255 }, Gill = { 50, 120, 230 }, Material = "SmoothPlastic",
		Accessory = "PearlTiara", Glow = { 140, 210, 255 }, Label = { 110, 190, 255 },
	},
	{
		Id = 4, Name = "Epic", Odds = 4, PearlValue = 240,
		Scale = 1.36, Body = { 190, 140, 255 }, Gill = { 140, 60, 255 }, Material = "Glass",
		Accessory = "Crown", Glow = { 190, 110, 255 }, Label = { 200, 140, 255 },
	},
	{
		Id = 5, Name = "Legendary", Odds = 0.9, PearlValue = 900,
		Scale = 1.52, Body = { 255, 210, 90 }, Gill = { 255, 140, 40 }, Material = "Foil",
		Accessory = "Halo", Glow = { 255, 200, 80 }, Label = { 255, 210, 80 },
	},
	{
		Id = 6, Name = "Secret", Odds = 0.1, PearlValue = 4000, -- 1 in 1,000
		Scale = 1.72, Body = { 30, 25, 45 }, Gill = { 255, 255, 255 }, Material = "Neon",
		Accessory = "DoubleHalo", Glow = { 255, 120, 255 }, Label = { 255, 120, 255 },
	},
}

-- Secret buddies survive rebirth (they are not "normal" buddies).
CONFIG.KeepTiersOnRebirth = { [6] = true }

-- +Luck boost (Developer Product): every non-Common weight x2, Common gets the rest.
CONFIG.LuckBoost = { Multiplier = 2, DurationSeconds = 15 * 60 }

-- The free "Rare Egg" from promo codes: 100% Rare.
CONFIG.RareEgg = { Tier = 3 }

---------------------------------------------------------------------------
-- MONETIZATION — TODO: paste real IDs from Creator Hub. 0 = "Coming soon".
---------------------------------------------------------------------------
CONFIG.GamePasses = {
	DoublePearls = {
		Id = 0, -- TODO(Creator Hub): Game Pass ID for "2x Pearls"
		Name = "2x Pearls", Description = "Every Pearl is worth double. Forever.", PriceRobux = 199,
	},
	AutoCollect = {
		Id = 0, -- TODO(Creator Hub): Game Pass ID for "Auto-Collect"
		Name = "Auto-Collect", Description = "Pearls on your plot fly to you automatically.", PriceRobux = 149,
	},
}

CONFIG.Products = {
	CoinPack = {
		Id = 0, -- TODO(Creator Hub): Developer Product ID for "Coin Pack"
		Name = "Coin Pack", Description = "+5,000 Coins (x your rebirth multiplier).", PriceRobux = 25,
		Coins = 5000,
	},
	LuckBoost = {
		Id = 0, -- TODO(Creator Hub): Developer Product ID for "+Luck Boost"
		Name = "+Luck Boost", Description = "2x rare odds for 15 minutes.", PriceRobux = 29,
	},
	RebirthSkip = {
		Id = 0, -- TODO(Creator Hub): Developer Product ID for "Rebirth Skip"
		Name = "Rebirth Skip", Description = "Rebirth now without paying the Coin cost.", PriceRobux = 99,
	},
}

-- Daily Shop skins (Developer Products: a skin is bought once and saved forever).
-- An equipped skin recolours all your buddies; tier accessories and glow stay.
CONFIG.Skins = {
	Cyber = {
		Id = 0, -- TODO(Creator Hub): Developer Product ID for "Cyber Axo"
		Name = "Cyber Axo", PriceRobux = 49,
		Body = { 20, 30, 40 }, Gill = { 0, 255, 230 }, Material = "Metal", Sparkle = { 0, 255, 230 },
	},
	Galaxy = {
		Id = 0, -- TODO(Creator Hub): Developer Product ID for "Galaxy Axo"
		Name = "Galaxy Axo", PriceRobux = 49,
		Body = { 60, 30, 120 }, Gill = { 255, 150, 255 }, Material = "Glass", Sparkle = { 200, 180, 255 },
	},
	Lava = {
		Id = 0, -- TODO(Creator Hub): Developer Product ID for "Lava Axo"
		Name = "Lava Axo", PriceRobux = 49,
		Body = { 90, 25, 15 }, Gill = { 255, 110, 0 }, Material = "Basalt", Sparkle = { 255, 120, 30 },
	},
	Diamond = {
		Id = 0, -- TODO(Creator Hub): Developer Product ID for "Diamond Axo"
		Name = "Diamond Axo", PriceRobux = 49,
		Body = { 200, 245, 255 }, Gill = { 120, 220, 255 }, Material = "Ice", Sparkle = { 220, 250, 255 },
	},
	Shadow = {
		Id = 0, -- TODO(Creator Hub): Developer Product ID for "Shadow Axo"
		Name = "Shadow Axo", PriceRobux = 49,
		Body = { 15, 15, 20 }, Gill = { 120, 60, 200 }, Material = "Slate", Sparkle = { 120, 60, 200 },
	},
}
CONFIG.SkinOrder = { "Cyber", "Galaxy", "Lava", "Diamond", "Shadow" }
CONFIG.DailyShop = { SlotsPerDay = 3 } -- 3 of the 5 skins rotate in each UTC day

---------------------------------------------------------------------------
-- PROMO CODES: the code table itself is SERVER-ONLY in src/server/PromoCodes.lua
---------------------------------------------------------------------------
CONFIG.Codes = {
	Reward = { Coins = 500, RareEggs = 1 },
	MaxAttemptsPerMinute = 6,
}

---------------------------------------------------------------------------
-- DATA + ANALYTICS
---------------------------------------------------------------------------
CONFIG.Data = {
	StoreName = "AxoReef_PlayerData_v1",
	CodeCounterStoreName = "AxoReef_CodeRedemptions_v1",
	AutosaveSeconds = 60,
	SessionLockSeconds = 120,
}

CONFIG.Analytics = {
	Prefix = "[AXO_ANALYTICS]",
	UseRobloxAnalytics = true, -- also send to Creator Hub > Analytics > Custom Events (pcall-guarded)
}

return CONFIG
