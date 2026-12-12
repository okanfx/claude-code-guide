--[[
	ShopService — Game Passes, Developer Products and the Daily Shop skins.

	SAFE BY DESIGN
	* IDs come only from CONFIG. If an ID is 0 (TODO), the item is "Coming
	  soon": the client shows that label and the server refuses to prompt.
	* The client only says "I want item X". The server checks that X exists,
	  has a real ID and (for skins) is in today's Daily Shop and not owned yet.
	* Rewards are granted ONLY inside ProcessReceipt (Roblox's confirmed
	  purchase callback). Each PurchaseId is stored in the player's save, so
	  a purchase is never granted twice. We return PurchaseGranted only
	  after the save succeeds.
	* This is the ONLY place in the game that sets ProcessReceipt.
]]

local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CONFIG = require(Shared:WaitForChild("CONFIG"))
local Economy = require(Shared:WaitForChild("Economy")).new(CONFIG)
local RemoteNames = require(Shared:WaitForChild("RemoteNames"))

local ShopService = {}
local passCache: { [Player]: { [string]: boolean } } = {}
local S

local function isRealId(id): boolean
	return type(id) == "number" and id > 0
end

function ShopService:Init(services)
	S = services
end

function ShopService:DayNumber(): number
	return math.floor(os.time() / 86400)
end

function ShopService:DailySkins()
	return Economy.dailyShop(self:DayNumber())
end

function ShopService:IsSkinOnSaleToday(key: string): boolean
	for _, k in self:DailySkins() do
		if k == key then
			return true
		end
	end
	return false
end

function ShopService:OwnsPass(player: Player, key: string): boolean
	local c = passCache[player]
	return c ~= nil and c[key] == true
end

function ShopService:RefreshPasses(player: Player)
	local c = passCache[player] or {}
	passCache[player] = c
	for key, pass in CONFIG.GamePasses do
		if isRealId(pass.Id) and not c[key] then
			local ok, owns = pcall(MarketplaceService.UserOwnsGamePassAsync, MarketplaceService, player.UserId, pass.Id)
			c[key] = ok and owns == true
		end
	end
end

-- Product handlers: run inside ProcessReceipt only.
local function grantProduct(player: Player, data, productId: number): (boolean, string?, string?)
	local P = CONFIG.Products
	if productId == P.CoinPack.Id then
		local coins = math.floor(P.CoinPack.Coins * Economy.rebirthMultiplier(data.Rebirths))
		data.Coins += coins
		return true, "CoinPack", P.CoinPack.Name
	elseif productId == P.LuckBoost.Id then
		data.LuckUntil = math.max(data.LuckUntil, os.time()) + CONFIG.LuckBoost.DurationSeconds
		return true, "LuckBoost", P.LuckBoost.Name
	elseif productId == P.RebirthSkip.Id then
		S.RebirthService:DoRebirth(player, true)
		return true, "RebirthSkip", P.RebirthSkip.Name
	end
	for key, skin in CONFIG.Skins do
		if productId == skin.Id then
			data.OwnedSkins[key] = true
			if data.EquippedSkin == "" then
				data.EquippedSkin = key
				S.BuddyService:RebuildAll(player)
			end
			return true, "Skin:" .. key, skin.Name
		end
	end
	return false, nil, nil
end

local function processReceipt(receipt)
	local player = Players:GetPlayerByUserId(receipt.PlayerId)
	if not player then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local data = S.DataService:Get(player)
	if not data then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	if table.find(data.ProcessedReceipts, receipt.PurchaseId) then
		return Enum.ProductPurchaseDecision.PurchaseGranted -- already granted earlier
	end

	-- Guard: only real, configured product IDs are valid (0 can never match a real purchase).
	if not isRealId(receipt.ProductId) then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local ok, what, displayName = grantProduct(player, data, receipt.ProductId)
	if not ok then
		warn("[AxoReef] receipt for unknown product " .. tostring(receipt.ProductId))
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end

	table.insert(data.ProcessedReceipts, receipt.PurchaseId)
	while #data.ProcessedReceipts > 100 do
		table.remove(data.ProcessedReceipts, 1)
	end
	if not S.DataService:Save(player) then
		-- Roblox will call us again later. The PurchaseId is already recorded
		-- in this session, so this server will not grant it twice.
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	S.Analytics:Log("purchase_granted", player, { item = what, productId = receipt.ProductId })
	S.RemoteService:Notify(player, "Thank you! " .. tostring(displayName) .. " unlocked!", "good")
	S.SessionService:MarkDirty(player)
	return Enum.ProductPurchaseDecision.PurchaseGranted
end

-- Client intent: "I want to buy <kind>/<key>".
local function onBuy(player: Player, kind: any, key: any)
	if type(kind) ~= "string" or type(key) ~= "string" then
		return
	end
	local data = S.DataService:Get(player)
	if kind == "Pass" then
		local pass = CONFIG.GamePasses[key]
		if not pass then
			return
		end
		if not isRealId(pass.Id) then
			S.RemoteService:Notify(player, pass.Name .. ": Coming soon!", "info")
			return
		end
		if ShopService:OwnsPass(player, key) then
			S.RemoteService:Notify(player, "You already own " .. pass.Name .. "!", "info")
			return
		end
		MarketplaceService:PromptGamePassPurchase(player, pass.Id)
	elseif kind == "Product" then
		local product = CONFIG.Products[key]
		if not product then
			return
		end
		if not isRealId(product.Id) then
			S.RemoteService:Notify(player, product.Name .. ": Coming soon!", "info")
			return
		end
		MarketplaceService:PromptProductPurchase(player, product.Id)
	elseif kind == "Skin" then
		local skin = CONFIG.Skins[key]
		if not skin then
			return
		end
		if data.OwnedSkins[key] then
			S.RemoteService:Notify(player, "You already own " .. skin.Name .. "!", "info")
			return
		end
		if not ShopService:IsSkinOnSaleToday(key) then
			S.RemoteService:Notify(player, skin.Name .. " is not in today's shop.", "bad")
			return
		end
		if not isRealId(skin.Id) then
			S.RemoteService:Notify(player, skin.Name .. ": Coming soon!", "info")
			return
		end
		MarketplaceService:PromptProductPurchase(player, skin.Id)
	end
end

local function onEquip(player: Player, key: any)
	if type(key) ~= "string" then
		return
	end
	local data = S.DataService:Get(player)
	if key ~= "" and not data.OwnedSkins[key] then
		return
	end
	if data.EquippedSkin == key then
		return
	end
	data.EquippedSkin = key
	S.BuddyService:RebuildAll(player)
	S.SessionService:MarkDirty(player)
end

function ShopService:Start()
	MarketplaceService.ProcessReceipt = processReceipt

	MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player, passId, purchased)
		if not purchased then
			return
		end
		for key, pass in CONFIG.GamePasses do
			if isRealId(pass.Id) and pass.Id == passId then
				passCache[player] = passCache[player] or {}
				passCache[player][key] = true
				S.Analytics:Log("purchase_granted", player, { item = "Pass:" .. key, passId = passId })
				S.RemoteService:Notify(player, pass.Name .. " unlocked!", "good")
				S.SessionService:MarkDirty(player)
			end
		end
	end)

	S.RemoteService:On(RemoteNames.BuyItem, onBuy)
	S.RemoteService:On(RemoteNames.EquipSkin, onEquip)
	Players.PlayerRemoving:Connect(function(p)
		passCache[p] = nil
	end)
end

return ShopService
