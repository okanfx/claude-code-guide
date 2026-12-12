--[[
	BuddyService — keeps the Axo models on a player's plot in sync with the
	saved buddy list, makes them wander, and makes them drop Pearls.

	Pearl drops are created by the SERVER with a server-side value attribute;
	the client never decides a Pearl's value.
]]

local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CONFIG = require(Shared:WaitForChild("CONFIG"))
local Economy = require(Shared:WaitForChild("Economy")).new(CONFIG)
local AxoBuilder = require(Shared:WaitForChild("AxoBuilder"))

local BuddyService = {}
local S
local rng = Random.new()
local nextDrop: { [Model]: number } = {}
local nextMove: { [Model]: number } = {}

local function groundY(plot: Model): number
	local base = plot:FindFirstChild("Base") :: BasePart
	return base.Position.Y + base.Size.Y / 2
end

function BuddyService:Init(services)
	S = services
end

function BuddyService:SpawnModel(player: Player, buddy)
	local plot = S.PlotService:GetPlot(player)
	local index = S.PlotService:GetIndex(player)
	if not plot or not index then
		return
	end
	local data = S.DataService:Get(player)
	local skin = data.EquippedSkin ~= "" and CONFIG.Skins[data.EquippedSkin] or nil
	local tier = CONFIG.Tiers[buddy.Tier]
	local model = AxoBuilder.build(tier, skin)
	model.Name = buddy.Id
	model:SetAttribute("Tier", buddy.Tier)
	local p = S.WorldService:RandomPointOnPlot(index, rng, 8)
	local root = model.PrimaryPart :: BasePart
	local y = groundY(plot) + 1.4 * tier.Scale
	model:PivotTo(CFrame.new(p.X, y, p.Z) * CFrame.Angles(0, rng:NextNumber(0, math.pi * 2), 0))
	model.Parent = plot.Buddies
	nextDrop[model] = os.clock() + rng:NextNumber(0.5, CONFIG.Economy.PearlDropInterval)
	nextMove[model] = os.clock() + rng:NextNumber(0.5, 3)
	model.Destroying:Connect(function()
		nextDrop[model] = nil
		nextMove[model] = nil
	end)
	return root
end

-- Make the plot match data.Buddies (add missing models, remove stale ones).
function BuddyService:Sync(player: Player)
	local plot = S.PlotService:GetPlot(player)
	local data = S.DataService:Get(player)
	if not plot or not data then
		return
	end
	local wanted = {}
	for _, b in data.Buddies do
		wanted[b.Id] = b
	end
	for _, m in plot.Buddies:GetChildren() do
		local b = wanted[m.Name]
		if not b or m:GetAttribute("Tier") ~= b.Tier then
			m:Destroy()
		end
	end
	for _, b in data.Buddies do
		if not plot.Buddies:FindFirstChild(b.Id) then
			self:SpawnModel(player, b)
		end
	end
end

-- Used when the skin changes: rebuild every model.
function BuddyService:RebuildAll(player: Player)
	local plot = S.PlotService:GetPlot(player)
	if plot then
		plot.Buddies:ClearAllChildren()
	end
	self:Sync(player)
end

function BuddyService:FindModel(player: Player, buddyId: string): Model?
	local plot = S.PlotService:GetPlot(player)
	return plot and plot.Buddies:FindFirstChild(buddyId) :: Model? or nil
end

local function spawnPearl(plot: Model, at: Vector3, value: number, tierId: number)
	local folder = plot:FindFirstChild("Pearls") :: Folder
	if #folder:GetChildren() >= CONFIG.Economy.MaxPearlsOnPlot then
		-- Plot is full of Pearls: add the value to a random existing one. Nothing is lost.
		local list = folder:GetChildren()
		local target = list[rng:NextInteger(1, #list)]
		target:SetAttribute("Value", (target:GetAttribute("Value") or 0) + value)
		return
	end
	local pearl = Instance.new("Part")
	pearl.Name = "Pearl"
	pearl.Shape = Enum.PartType.Ball
	local size = math.clamp(0.9 + math.log10(value) * 0.3, 0.9, 2.6)
	pearl.Size = Vector3.new(size, size, size)
	local tint = CONFIG.Tiers[tierId].Label
	pearl.Color = Color3.fromRGB(255, 245, 250):Lerp(Color3.fromRGB(tint[1], tint[2], tint[3]), 0.35)
	pearl.Material = Enum.Material.SmoothPlastic
	pearl.Reflectance = 0.25
	pearl.Anchored = true
	pearl.CanCollide = false
	pearl.CanQuery = false
	pearl.CanTouch = false
	pearl.CastShadow = false
	pearl.Position = Vector3.new(at.X + rng:NextNumber(-1.5, 1.5), groundY(plot) + size / 2 + 0.1, at.Z + rng:NextNumber(-1.5, 1.5))
	pearl:SetAttribute("Value", value)
	pearl.Parent = folder
end

function BuddyService:Start()
	-- One loop for all plots: drops + wandering.
	task.spawn(function()
		while true do
			task.wait(0.25)
			local now = os.clock()
			for _, player in Players:GetPlayers() do
				local plot = S.PlotService:GetPlot(player)
				local index = S.PlotService:GetIndex(player)
				if not plot or not index then
					continue
				end
				local double = S.ShopService:OwnsPass(player, "DoublePearls")
				for _, model in plot.Buddies:GetChildren() do
					if not model:IsA("Model") or not model.PrimaryPart then
						continue
					end
					local root = model.PrimaryPart :: BasePart
					local tierId = model:GetAttribute("Tier") :: number
					if nextDrop[model] and now >= nextDrop[model] then
						nextDrop[model] = now + CONFIG.Economy.PearlDropInterval
						spawnPearl(plot, root.Position, Economy.pearlValue(tierId, double), tierId)
					end
					if nextMove[model] and now >= nextMove[model] then
						local dur = rng:NextNumber(2, 4)
						nextMove[model] = now + dur + rng:NextNumber(0.5, 2.5)
						local target = S.WorldService:RandomPointOnPlot(index, rng, 8)
						local from = root.Position
						local to = Vector3.new(target.X, from.Y, target.Z)
						if (to - from).Magnitude > 1 then
							local goal = CFrame.lookAt(to, to + (to - from).Unit)
							root.CFrame = CFrame.lookAt(from, to)
							TweenService:Create(root, TweenInfo.new(dur, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), { CFrame = goal }):Play()
						end
					end
				end
			end
		end
	end)
end

return BuddyService
