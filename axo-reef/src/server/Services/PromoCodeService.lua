--[[
	PromoCodeService — redeem codes from src/server/PromoCodes.lua.

	Reward (CONFIG.Codes.Reward): 500 Coins + 1 free Rare Egg (100% Rare Axo).
	Each player can redeem each code once.

	TRACKING (so you know which TikTok sent a player):
	  1. Player save: RedeemedCodes[CODE] = time, and FirstCodeSource = the
	     source tag of the FIRST code they ever redeemed (their attribution).
	  2. Analytics line: [AXO_ANALYTICS] {"event":"code_redeemed","code":"AXO",
	     "source":"tiktok_script_1_...","isFirstCode":true,...}
	  3. Global counter per code in the DataStore
	     CONFIG.Data.CodeCounterStoreName (key = code). Read it from the
	     Studio command bar; see README "Reading code stats".
]]

local DataStoreService = game:GetService("DataStoreService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CONFIG = require(Shared:WaitForChild("CONFIG"))
local RemoteNames = require(Shared:WaitForChild("RemoteNames"))
local PromoCodes = require(script.Parent.Parent:WaitForChild("PromoCodes"))

local PromoCodeService = {}
local S
local attempts: { [Player]: { number } } = {}
local counterStore: DataStore? = nil

function PromoCodeService:Init(services)
	S = services
end

local function normalize(code: string): string
	return (code:gsub("%s+", "")):upper()
end

local function rateLimited(player: Player): boolean
	local now = os.clock()
	local list = attempts[player] or {}
	attempts[player] = list
	while #list > 0 and now - list[1] > 60 do
		table.remove(list, 1)
	end
	if #list >= CONFIG.Codes.MaxAttemptsPerMinute then
		return true
	end
	table.insert(list, now)
	return false
end

function PromoCodeService:Redeem(player: Player, raw: any)
	if type(raw) ~= "string" or #raw == 0 or #raw > 32 then
		return
	end
	if rateLimited(player) then
		S.RemoteService:Notify(player, "Too many tries. Wait a minute!", "bad")
		return
	end
	local code = normalize(raw)
	local entry = PromoCodes[code]
	if not entry or not entry.active then
		S.RemoteService:Notify(player, "That code doesn't exist (yet!)", "bad")
		return
	end
	local data = S.DataService:Get(player)
	if data.RedeemedCodes[code] then
		S.RemoteService:Notify(player, "You already used " .. code .. "!", "bad")
		return
	end

	-- Grant
	local isFirst = next(data.RedeemedCodes) == nil
	data.RedeemedCodes[code] = os.time()
	if isFirst then
		data.FirstCodeSource = entry.source
	end
	local reward = CONFIG.Codes.Reward
	data.Coins += reward.Coins
	for _ = 1, reward.RareEggs do
		S.EggService:GiveBuddy(player, CONFIG.RareEgg.Tier, "code:" .. code)
	end

	-- Track
	S.Analytics:Log("code_redeemed", player, {
		code = code,
		source = entry.source,
		isFirstCode = isFirst,
		rebirths = data.Rebirths,
		secondsInSession = S.SessionService:SessionSeconds(player),
		accountAgeDays = player.AccountAge,
	})
	if counterStore then
		task.spawn(function()
			pcall(function()
				(counterStore :: DataStore):IncrementAsync(code, 1)
			end)
		end)
	end

	S.RemoteService:Notify(player, ("Code %s: +%d Coins + a free Rare Egg!"):format(code, reward.Coins), "good")
	S.SessionService:MarkDirty(player)
end

function PromoCodeService:Start()
	if S.DataService.Mode == "DataStore" then
		local ok, store = pcall(DataStoreService.GetDataStore, DataStoreService, CONFIG.Data.CodeCounterStoreName)
		if ok then
			counterStore = store
		end
	end
	S.RemoteService:On(RemoteNames.RedeemCode, function(player, code)
		self:Redeem(player, code)
	end)
	game:GetService("Players").PlayerRemoving:Connect(function(p)
		attempts[p] = nil
	end)
end

return PromoCodeService
