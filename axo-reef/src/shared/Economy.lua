--[[
	Economy — PURE functions (no Roblox APIs), shared by the server and the
	plain-Luau test suite. The server is the only caller that changes data;
	the client uses it for display only.

	Usage:  local Econ = Economy.new(CONFIG)
]]

local Economy = {}

function Economy.new(config)
	local E = config.Economy
	local self = {}

	function self.tierCount(): number
		return #config.Tiers
	end

	function self.tier(id: number)
		return config.Tiers[id]
	end

	function self.eggPrice(eggsThisRun: number): number
		return math.floor(E.EggBasePrice * E.EggPriceGrowth ^ eggsThisRun + 0.5)
	end

	function self.rebirthCost(rebirths: number): number
		return math.floor(E.RebirthBaseCost * E.RebirthCostGrowth ^ rebirths + 0.5)
	end

	function self.rebirthMultiplier(rebirths: number): number
		return 1 + E.RebirthMultiplierPerRebirth * rebirths
	end

	-- Coins received when selling `pearlValue` worth of Pearls.
	function self.sellValue(pearlValue: number, rebirths: number): number
		return math.floor(pearlValue * self.rebirthMultiplier(rebirths) + 0.5)
	end

	-- Value of one Pearl dropped by a buddy of `tierId`.
	function self.pearlValue(tierId: number, hasDoublePearls: boolean): number
		local v = config.Tiers[tierId].PearlValue
		if hasDoublePearls then
			v *= E.DoublePearlsMultiplier
		end
		return v
	end

	-- Pearl value per second for a buddy list (before the rebirth multiplier).
	function self.incomePerSecond(buddies, hasDoublePearls: boolean): number
		local total = 0
		for _, b in buddies do
			total += self.pearlValue(b.Tier, hasDoublePearls)
		end
		return total / E.PearlDropInterval
	end

	-- Hatch weights (percent) with or without the luck boost.
	function self.hatchWeights(luckActive: boolean)
		local w = {}
		local nonCommon = 0
		for i, t in config.Tiers do
			if i == 1 then
				continue
			end
			local x = t.Odds
			if luckActive then
				x *= config.LuckBoost.Multiplier
			end
			w[i] = x
			nonCommon += x
		end
		w[1] = math.max(0, 100 - nonCommon)
		return w
	end

	-- roll01: a number in [0, 1). Returns the tier id.
	function self.rollTier(roll01: number, luckActive: boolean): number
		local w = self.hatchWeights(luckActive)
		local total = 0
		for i = 1, #config.Tiers do
			total += w[i]
		end
		local x = roll01 * total
		local acc = 0
		for i = 1, #config.Tiers do
			acc += w[i]
			if x < acc then
				return i
			end
		end
		return 1
	end

	function self.countTier(buddies, tierId: number): number
		local n = 0
		for _, b in buddies do
			if b.Tier == tierId then
				n += 1
			end
		end
		return n
	end

	function self.canMerge(buddies, tierId: number): boolean
		if tierId < 1 or tierId >= #config.Tiers then
			return false -- the top tier cannot merge
		end
		return self.countTier(buddies, tierId) >= 3
	end

	--[[
		Merge 3 buddies of `tierId` into 1 of tierId + 1. Mutates `buddies`
		in place and returns the new buddy, or nil if not allowed.
		Prefers to consume non-starter buddies first.
	]]
	function self.applyMerge(buddies, tierId: number, newId: string)
		if not self.canMerge(buddies, tierId) then
			return nil
		end
		local picked = {}
		for pass = 1, 2 do
			for idx, b in buddies do
				if #picked >= 3 then
					break
				end
				local wantStarter = pass == 2
				if b.Tier == tierId and (b.Starter == true) == wantStarter then
					table.insert(picked, idx)
				end
			end
		end
		table.sort(picked, function(a, b)
			return a > b
		end)
		for _, idx in picked do
			table.remove(buddies, idx)
		end
		local nb = { Id = newId, Tier = tierId + 1 }
		table.insert(buddies, nb)
		return nb
	end

	--[[
		Rebirth: Coins reset, normal buddies are removed, kept tiers (Secret)
		stay, and ONE fresh starter Axo is ALWAYS added. Mutates `data`.
		Returns true. The cost check is the caller's job (Rebirth Skip skips it).
	]]
	function self.applyRebirth(data, newStarterId: string)
		local kept = {}
		for _, b in data.Buddies do
			if config.KeepTiersOnRebirth[b.Tier] then
				b.Starter = nil
				table.insert(kept, b)
			end
		end
		table.insert(kept, { Id = newStarterId, Tier = 1, Starter = true })
		data.Buddies = kept
		data.Rebirths += 1
		data.RebirthMultiplier = self.rebirthMultiplier(data.Rebirths)
		data.Coins = E.RebirthStartingCoins
		data.Pearls = 0
		data.EggsThisRun = 0
		return true
	end

	-- Daily Shop: which skin keys are on sale on UTC day `dayNumber`.
	function self.dailyShop(dayNumber: number)
		local order = config.SkinOrder
		local out = {}
		local n = math.min(config.DailyShop.SlotsPerDay, #order)
		for i = 0, n - 1 do
			table.insert(out, order[((dayNumber + i) % #order) + 1])
		end
		return out
	end

	return self
end

return Economy
