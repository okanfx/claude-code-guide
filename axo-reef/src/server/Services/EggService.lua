--[[
	EggService — buying + hatching Coral Eggs. All server-side.

	Trigger: the ProximityPrompt on Workspace.AxoReef.Hub.EggPedestal
	(Triggered fires on the server). The server re-checks distance, price,
	plot space and a short cooldown, then rolls the tier with the PUBLISHED
	odds in CONFIG.Tiers (see BALANCE.md).
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CONFIG = require(Shared:WaitForChild("CONFIG"))
local Economy = require(Shared:WaitForChild("Economy")).new(CONFIG)
local RemoteNames = require(Shared:WaitForChild("RemoteNames"))
local Format = require(Shared:WaitForChild("Format"))

local EggService = {}
local S
local rng = Random.new()
local lastHatch: { [Player]: number } = {}
local HATCH_COOLDOWN = 0.6
local MAX_DISTANCE = 16

function EggService:Init(services)
	S = services
end

-- Adds a buddy of `tierId`, spawns its model, tells the client. Used by
-- eggs and by promo-code Rare Eggs. Returns the new buddy.
function EggService:GiveBuddy(player: Player, tierId: number, source: string)
	local data = S.DataService:Get(player)
	local buddy = { Id = "b" .. data.NextBuddyId, Tier = tierId }
	data.NextBuddyId += 1
	table.insert(data.Buddies, buddy)
	data.Stats.TotalEggs += 1
	S.BuddyService:Sync(player)
	S.RemoteService:Fire(player, RemoteNames.Hatch, tierId, data.EquippedSkin, "hatch")
	if not data.Flags.FirstEgg then
		data.Flags.FirstEgg = true
		S.Analytics:Log("first_egg", player, {
			tier = CONFIG.Tiers[tierId].Name,
			source = source,
			secondsInSession = S.SessionService:SessionSeconds(player),
		})
	end
	if tierId >= 5 then
		S.Analytics:Log("big_hatch", player, { tier = CONFIG.Tiers[tierId].Name, source = source })
	end
	S.SessionService:MarkDirty(player)
	return buddy
end

function EggService:TryHatch(player: Player)
	local data = S.DataService:Get(player)
	if not data or not S.PlotService:GetPlot(player) then
		return
	end
	local now = os.clock()
	if lastHatch[player] and now - lastHatch[player] < HATCH_COOLDOWN then
		return
	end
	lastHatch[player] = now

	local char = player.Character
	local hrp = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not hrp or (hrp.Position - S.WorldService.EggPedestal.Position).Magnitude > MAX_DISTANCE then
		return
	end
	if #data.Buddies >= CONFIG.Economy.BuddyCap then
		S.RemoteService:Notify(player, "Your reef is full! Merge 3 buddies to make room.", "bad")
		return
	end
	local price = Economy.eggPrice(data.EggsThisRun)
	if data.Coins < price then
		S.RemoteService:Notify(player, "Need " .. Format.short(price - data.Coins) .. " more Coins. Sell Pearls at the ring!", "bad")
		return
	end

	data.Coins -= price
	data.EggsThisRun += 1
	local luck = data.LuckUntil > os.time()
	local tierId = Economy.rollTier(rng:NextNumber(), luck)
	self:GiveBuddy(player, tierId, "coral_egg")
end

function EggService:Start()
	S.WorldService.HatchPrompt.Triggered:Connect(function(player)
		if not S.DataService:IsLoaded(player) then
			return
		end
		local ok, err = pcall(self.TryHatch, self, player)
		if not ok then
			warn("[AxoReef] hatch error: " .. tostring(err))
		end
	end)
	game:GetService("Players").PlayerRemoving:Connect(function(p)
		lastHatch[p] = nil
	end)
end

return EggService
