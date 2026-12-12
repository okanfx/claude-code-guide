--[[
	RebirthService — pay the rebirth cost in Coins to:
	  * reset Coins (to CONFIG.Economy.RebirthStartingCoins) and held Pearls
	  * remove normal buddies (Secret buddies are kept)
	  * ALWAYS receive 1 fresh starter Axo (a player can never be left with nothing)
	  * gain a permanent income multiplier: 1 + 0.5 x rebirths (applied when selling)
	  * reset the egg price back to the base price
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CONFIG = require(Shared:WaitForChild("CONFIG"))
local Economy = require(Shared:WaitForChild("Economy")).new(CONFIG)
local RemoteNames = require(Shared:WaitForChild("RemoteNames"))
local Format = require(Shared:WaitForChild("Format"))

local RebirthService = {}
local S

function RebirthService:Init(services)
	S = services
end

-- free = true for the Rebirth Skip product (cost not charged).
function RebirthService:DoRebirth(player: Player, free: boolean?): boolean
	local data = S.DataService:Get(player)
	if not data then
		return false
	end
	local cost = Economy.rebirthCost(data.Rebirths)
	if not free and data.Coins < cost then
		S.RemoteService:Notify(player, "Rebirth needs " .. Format.short(cost) .. " Coins.", "bad")
		return false
	end
	local before = data.Rebirths
	Economy.applyRebirth(data, "b" .. data.NextBuddyId)
	data.NextBuddyId += 1

	S.Analytics:Log("rebirth", player, {
		rebirths = data.Rebirths,
		paid = not free,
		secondsInSession = S.SessionService:SessionSeconds(player),
		firstRebirth = before == 0,
		eggsHatchedTotal = data.Stats.TotalEggs,
	})

	local plot = S.PlotService:GetPlot(player)
	if plot then
		plot.Pearls:ClearAllChildren()
	end
	S.BuddyService:RebuildAll(player)
	S.RemoteService:Notify(player, ("REBIRTH! Income is now x%s forever!"):format(tostring(data.RebirthMultiplier)), "good")
	S.SessionService:MarkDirty(player)
	task.spawn(S.DataService.Save, S.DataService, player)
	return true
end

function RebirthService:Start()
	S.RemoteService:On(RemoteNames.Rebirth, function(player)
		self:DoRebirth(player, false)
	end)
end

return RebirthService
