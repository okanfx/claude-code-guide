--[[
	SessionService — the join / leave flow, leaderstats, and the state
	snapshot sent to each client (display only; the client can't change it).

	Join:  load data -> assign plot -> leaderstats -> spawn buddies -> state
	Leave: analytics (quit_before_first_rebirth) -> release plot -> save
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CONFIG = require(Shared:WaitForChild("CONFIG"))
local Economy = require(Shared:WaitForChild("Economy")).new(CONFIG)
local RemoteNames = require(Shared:WaitForChild("RemoteNames"))

local SessionService = {}
local S
local joinedAt: { [Player]: number } = {}
local dirty: { [Player]: boolean } = {}

function SessionService:Init(services)
	S = services
end

function SessionService:SessionSeconds(player: Player): number
	return joinedAt[player] and math.floor(os.clock() - joinedAt[player]) or 0
end

function SessionService:MarkDirty(player: Player)
	dirty[player] = true
end

function SessionService:BuildState(player: Player)
	local data = S.DataService:Get(player)
	local counts = {}
	for i = 1, #CONFIG.Tiers do
		counts[i] = Economy.countTier(data.Buddies, i)
	end
	local double = S.ShopService:OwnsPass(player, "DoublePearls")
	local ownedSkins = {}
	for k in data.OwnedSkins do
		table.insert(ownedSkins, k)
	end
	return {
		Coins = data.Coins,
		Pearls = data.Pearls,
		Rebirths = data.Rebirths,
		Multiplier = Economy.rebirthMultiplier(data.Rebirths),
		NextMultiplier = Economy.rebirthMultiplier(data.Rebirths + 1),
		RebirthCost = Economy.rebirthCost(data.Rebirths),
		EggPrice = Economy.eggPrice(data.EggsThisRun),
		TierCounts = counts,
		BuddyCount = #data.Buddies,
		BuddyCap = CONFIG.Economy.BuddyCap,
		IncomePerSecond = Economy.incomePerSecond(data.Buddies, double) * Economy.rebirthMultiplier(data.Rebirths),
		Passes = {
			DoublePearls = double,
			AutoCollect = S.ShopService:OwnsPass(player, "AutoCollect"),
		},
		OwnedSkins = ownedSkins,
		EquippedSkin = data.EquippedSkin,
		DailySkins = S.ShopService:DailySkins(),
		SecondsUntilShopRotates = 86400 - (os.time() % 86400),
		LuckSeconds = math.max(0, data.LuckUntil - os.time()),
		RedeemedCodes = data.RedeemedCodes,
		SaveMode = S.DataService.Mode,
	}
end

local function setupLeaderstats(player: Player)
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	local coins = Instance.new("IntValue")
	coins.Name = "Coins"
	coins.Parent = ls
	local rebirths = Instance.new("IntValue")
	rebirths.Name = "Rebirths"
	rebirths.Parent = ls
	ls.Parent = player
end

local function updateLeaderstats(player: Player)
	local data = S.DataService:Get(player)
	local ls = player:FindFirstChild("leaderstats")
	if data and ls then
		local stats: any = ls
		stats.Coins.Value = math.min(data.Coins, 2 ^ 53)
		stats.Rebirths.Value = data.Rebirths
	end
end

function SessionService:Push(player: Player)
	if not S.DataService:IsLoaded(player) then
		return
	end
	dirty[player] = nil
	updateLeaderstats(player)
	S.RemoteService:Fire(player, RemoteNames.State, self:BuildState(player))
end

function SessionService:OnJoin(player: Player)
	joinedAt[player] = os.clock()
	if not S.DataService:Load(player) then
		if player.Parent then
			player:Kick("Axo Reef couldn't load your save. Please rejoin in a minute. Your progress is safe.")
		end
		return
	end
	if not player.Parent then
		S.DataService:Release(player)
		return
	end
	local plot = S.PlotService:Assign(player)
	if not plot then
		S.DataService:Release(player)
		player:Kick("This reef is full (6 players). Please join another server!")
		return
	end
	setupLeaderstats(player)
	S.ShopService:RefreshPasses(player)
	S.PlotService:HookPlayer(player)
	S.BuddyService:Sync(player)

	local data = S.DataService:Get(player)
	S.Analytics:Log("session_start", player, {
		rebirths = data.Rebirths,
		coins = data.Coins,
		buddies = #data.Buddies,
		returning = data.Stats.TotalEggs > 0,
		firstCodeSource = data.FirstCodeSource,
		saveMode = S.DataService.Mode,
	})
	if S.DataService.Mode == "Memory" then
		S.RemoteService:Notify(player, "Studio test mode: progress is not saved.", "info")
	end
	self:Push(player)
end

function SessionService:OnLeave(player: Player)
	local data = S.DataService:Get(player)
	if data then
		local seconds = self:SessionSeconds(player)
		data.Stats.PlaySeconds += seconds
		if data.Rebirths == 0 then
			S.Analytics:Log("quit_before_first_rebirth", player, {
				secondsInSession = seconds,
				totalPlaySeconds = data.Stats.PlaySeconds,
				coins = data.Coins,
				rebirthCost = Economy.rebirthCost(0),
				progressPct = math.floor(100 * data.Coins / Economy.rebirthCost(0)),
				eggsHatched = data.Stats.TotalEggs,
				merges = data.Stats.TotalMerges,
				buddies = #data.Buddies,
				firstCodeSource = data.FirstCodeSource,
			})
		end
	end
	S.PlotService:Release(player)
	S.DataService:Release(player)
	joinedAt[player] = nil
	dirty[player] = nil
end

function SessionService:Start()
	S.RemoteService:On(RemoteNames.RequestState, function(player)
		self:Push(player)
	end)
	Players.PlayerAdded:Connect(function(p)
		self:OnJoin(p)
	end)
	Players.PlayerRemoving:Connect(function(p)
		self:OnLeave(p)
	end)
	for _, p in Players:GetPlayers() do
		task.spawn(self.OnJoin, self, p)
	end

	-- Flush state to clients at most 5x per second; full refresh every 2s
	-- (keeps luck / shop timers ticking).
	task.spawn(function()
		local t = 0
		while true do
			task.wait(0.2)
			t += 0.2
			local full = t >= 2
			if full then
				t = 0
			end
			for _, p in Players:GetPlayers() do
				if dirty[p] or full then
					self:Push(p)
				end
			end
		end
	end)
end

return SessionService
