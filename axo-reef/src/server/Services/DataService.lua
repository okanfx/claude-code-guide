--[[
	DataService — saves Coins, held Pearls, buddies, rebirths + multiplier,
	owned skins, redeemed codes, processed purchase receipts.

	* Live game: DataStoreService with retries, UpdateAsync, a session lock
	  (stops "join a 2nd server before the 1st saved" duplication), autosave
	  every CONFIG.Data.AutosaveSeconds, and save-on-shutdown.
	* Studio with API access OFF (or DataStores unavailable): falls back to
	  MEMORY mode. The game is fully playable but nothing is saved; a warning
	  is printed and the HUD shows "Not saving (Studio)".
	* If loading fails in a live server we kick with a friendly message
	  instead of handing out a blank save that would overwrite real progress.
]]

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CONFIG = require(Shared:WaitForChild("CONFIG"))

local DataService = {}
DataService.Mode = "Memory" -- "DataStore" | "Memory"

local store: DataStore? = nil
local profiles: { [Player]: any } = {}

local function deepCopy(t)
	if type(t) ~= "table" then
		return t
	end
	local out = {}
	for k, v in t do
		out[k] = deepCopy(v)
	end
	return out
end

function DataService.defaultData()
	return {
		Version = 1,
		Coins = CONFIG.Economy.StartingCoins,
		Pearls = 0, -- held, not yet sold (value)
		Buddies = { { Id = "b1", Tier = 1, Starter = true } },
		NextBuddyId = 2,
		EggsThisRun = 0,
		Rebirths = 0,
		RebirthMultiplier = 1,
		OwnedSkins = {}, -- [skinKey] = true
		EquippedSkin = "",
		LuckUntil = 0,
		RedeemedCodes = {}, -- [CODE] = unix time
		FirstCodeSource = "", -- attribution: source tag of the first code redeemed
		ProcessedReceipts = {}, -- list of PurchaseIds (last 100)
		Stats = { TotalEggs = 0, TotalMerges = 0, PlaySeconds = 0, FirstJoin = os.time() },
		Flags = { FirstEgg = false, FirstMerge = false },
	}
end

-- Fill in any field a newer version added, and fix impossible states.
local function reconcile(data)
	local def = DataService.defaultData()
	for k, v in def do
		if data[k] == nil then
			data[k] = deepCopy(v)
		elseif type(v) == "table" and type(data[k]) == "table" and k ~= "Buddies" then
			for k2, v2 in v do
				if data[k][k2] == nil then
					data[k][k2] = deepCopy(v2)
				end
			end
		end
	end
	-- Never soft-lock: a player always owns at least one buddy.
	if type(data.Buddies) ~= "table" or #data.Buddies == 0 then
		data.Buddies = { { Id = "b" .. data.NextBuddyId, Tier = 1, Starter = true } }
		data.NextBuddyId += 1
	end
	data.Coins = math.max(0, math.floor(tonumber(data.Coins) or 0))
	data.Pearls = math.max(0, math.floor(tonumber(data.Pearls) or 0))
	data.RebirthMultiplier = 1 + CONFIG.Economy.RebirthMultiplierPerRebirth * data.Rebirths
	return data
end

local function key(player: Player)
	return "u_" .. player.UserId
end

local function withRetries(fn, tries: number)
	local lastErr
	for i = 1, tries do
		local ok, result = pcall(fn)
		if ok then
			return true, result
		end
		lastErr = result
		task.wait(1.5 * i)
	end
	return false, lastErr
end

function DataService:Init(_services)
	local ok, err = pcall(function()
		local ds = DataStoreService:GetDataStore(CONFIG.Data.StoreName)
		-- Probe: throws in Studio when "Enable Studio Access to API Services" is off.
		ds:GetAsync("__probe")
		store = ds
	end)
	if ok then
		self.Mode = "DataStore"
	else
		store = nil
		self.Mode = "Memory"
		warn("[AxoReef] DataStores unavailable -> MEMORY MODE, progress will NOT be saved. (" .. tostring(err) .. ")")
		if RunService:IsStudio() then
			warn("[AxoReef] To test saving in Studio: Home > Game Settings > Security > Enable Studio Access to API Services.")
		end
	end
end

function DataService:Load(player: Player): boolean
	if self.Mode == "Memory" then
		profiles[player] = reconcile(self.defaultData())
		return true
	end

	local lockSeconds = CONFIG.Data.SessionLockSeconds
	local loaded
	for attempt = 1, 6 do
		local blockedByLock = false
		local ok, err = withRetries(function()
			(store :: DataStore):UpdateAsync(key(player), function(old)
				local data = old or self.defaultData()
				local lock = data.SessionLock
				if lock and lock.JobId ~= game.JobId and os.time() - (lock.Time or 0) < lockSeconds and attempt < 6 then
					blockedByLock = true
					return nil -- leave the save untouched; another server still owns it
				end
				data.SessionLock = { JobId = game.JobId, Time = os.time() }
				loaded = data
				return data
			end)
		end, 3)
		if not ok then
			warn("[AxoReef] load failed for " .. player.Name .. ": " .. tostring(err))
			return false
		end
		if not blockedByLock then
			break
		end
		loaded = nil
		task.wait(5) -- previous server is still saving; wait, then try again (lock is stolen on the last attempt)
	end
	if not loaded then
		return false
	end
	if not player.Parent then
		-- Left while loading: give the session lock back right away.
		profiles[player] = reconcile(loaded)
		self:Release(player)
		return false
	end
	loaded.SessionLock = nil
	profiles[player] = reconcile(loaded)
	return true
end

function DataService:Get(player: Player)
	return profiles[player]
end

function DataService:IsLoaded(player: Player): boolean
	return profiles[player] ~= nil
end

-- Returns true when the data is safely stored (always true in Memory mode).
function DataService:Save(player: Player, release: boolean?): boolean
	local data = profiles[player]
	if not data then
		return false
	end
	if self.Mode == "Memory" then
		return true
	end
	local snapshot = deepCopy(data)
	snapshot.SessionLock = (not release) and { JobId = game.JobId, Time = os.time() } or nil
	local ok, err = withRetries(function()
		(store :: DataStore):UpdateAsync(key(player), function(old)
			if old and old.SessionLock and old.SessionLock.JobId ~= game.JobId then
				return nil -- another server took over; never overwrite its newer data
			end
			return snapshot
		end)
	end, 3)
	if not ok then
		warn("[AxoReef] save failed for " .. player.Name .. ": " .. tostring(err))
	end
	return ok
end

function DataService:Release(player: Player)
	if profiles[player] then
		self:Save(player, true)
		profiles[player] = nil
	end
end

function DataService:Start()
	task.spawn(function()
		while true do
			task.wait(CONFIG.Data.AutosaveSeconds)
			for _, player in Players:GetPlayers() do
				if profiles[player] then
					task.spawn(self.Save, self, player)
				end
			end
		end
	end)

	game:BindToClose(function()
		local pending = 0
		for _, player in Players:GetPlayers() do
			if profiles[player] then
				pending += 1
				task.spawn(function()
					self:Release(player)
					pending -= 1
				end)
			end
		end
		local t = os.clock()
		while pending > 0 and os.clock() - t < 25 do
			task.wait(0.2)
		end
	end)
end

return DataService
