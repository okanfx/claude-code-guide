--[[
	Client entry. The client only DISPLAYS state and sends INTENT.
	It never decides Coins, Pearls, hatch results, merges, rebirths or
	purchases: the server does all of that.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local RemoteNames = require(Shared:WaitForChild("RemoteNames"))
local Format = require(Shared:WaitForChild("Format"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")

local HUD = require(script.Parent:WaitForChild("HUD"))

local function remote(name: string): RemoteEvent
	return Remotes:WaitForChild(name) :: RemoteEvent
end

HUD.init({
	merge = function(tierId: number)
		remote(RemoteNames.Merge):FireServer(tierId)
	end,
	rebirth = function()
		remote(RemoteNames.Rebirth):FireServer()
	end,
	redeem = function(code: string)
		remote(RemoteNames.RedeemCode):FireServer(code)
	end,
	buy = function(kind: string, key: string)
		remote(RemoteNames.BuyItem):FireServer(kind, key)
	end,
	equip = function(key: string)
		remote(RemoteNames.EquipSkin):FireServer(key)
	end,
})

-- The egg prompt shows YOUR price (local text only; the server charges the real price).
local prompt: ProximityPrompt? = nil
task.spawn(function()
	local hub = Workspace:WaitForChild("AxoReef"):WaitForChild("Hub")
	prompt = hub:WaitForChild("EggPedestal"):WaitForChild("HatchPrompt") :: ProximityPrompt
end)

remote(RemoteNames.State).OnClientEvent:Connect(function(state)
	HUD.setState(state)
	if prompt then
		prompt.ActionText = "Hatch · " .. Format.short(state.EggPrice) .. " Coins"
	end
end)
remote(RemoteNames.Notify).OnClientEvent:Connect(function(text, kind)
	HUD.toast(text, kind)
end)
remote(RemoteNames.Hatch).OnClientEvent:Connect(function(tierId, skinKey, kind)
	HUD.showHatch(tierId, skinKey, kind)
end)

remote(RemoteNames.RequestState):FireServer()
