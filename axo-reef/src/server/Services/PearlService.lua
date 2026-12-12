--[[
	PearlService — server-side pickup and selling. No RemoteEvent is
	involved: the server looks at where each character actually is.

	* Pickup: Pearls on YOUR plot within CONFIG.Economy.PickupRadius of your
	  character are collected. With the Auto-Collect pass, every Pearl on your
	  plot is collected wherever you are.
	* Sell: standing on the Sell Ring turns held Pearls into Coins
	  (x rebirth multiplier).
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CONFIG = require(Shared:WaitForChild("CONFIG"))
local Economy = require(Shared:WaitForChild("Economy")).new(CONFIG)
local Format = require(Shared:WaitForChild("Format"))

local PearlService = {}
local S

function PearlService:Init(services)
	S = services
end

local function rootPart(player: Player): BasePart?
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	if not hum or hum.Health <= 0 then
		return nil
	end
	return char:FindFirstChild("HumanoidRootPart") :: BasePart?
end

function PearlService:Tick(player: Player)
	local data = S.DataService:Get(player)
	local plot = S.PlotService:GetPlot(player)
	local hrp = rootPart(player)
	if not data or not plot then
		return
	end

	local auto = S.ShopService:OwnsPass(player, "AutoCollect")
	local radius = CONFIG.Economy.PickupRadius
	local gained = 0
	if hrp or auto then
		for _, pearl in plot.Pearls:GetChildren() do
			if auto or (hrp and (pearl.Position - hrp.Position).Magnitude <= radius) then
				gained += pearl:GetAttribute("Value") or 0
				pearl:Destroy()
			end
		end
	end
	if gained > 0 then
		data.Pearls += gained
		S.SessionService:MarkDirty(player)
	end

	if hrp and data.Pearls > 0 then
		local ring = S.WorldService.SellRing
		local flat = (hrp.Position - ring.Position) * Vector3.new(1, 0, 1)
		local onRing = flat.Magnitude <= ring.Size.X / 2 + 1 and math.abs(hrp.Position.Y - ring.Position.Y) < 8
		if onRing then
			local coins = Economy.sellValue(data.Pearls, data.Rebirths)
			data.Coins += coins
			data.Pearls = 0
			S.RemoteService:Notify(player, "+" .. Format.short(coins) .. " Coins!", "coins")
			S.SessionService:MarkDirty(player)
		end
	end
end

function PearlService:Start()
	task.spawn(function()
		while true do
			task.wait(0.15)
			for _, player in Players:GetPlayers() do
				local ok, err = pcall(self.Tick, self, player)
				if not ok then
					warn("[AxoReef] pearl tick: " .. tostring(err))
				end
			end
		end
	end)
end

return PearlService
