--[[
	WorldService — checks the world the scripts expect, repairs anything
	missing (so a renamed part never breaks the game), and adds decorations,
	labels and the egg ProximityPrompt in code.

	Expected (built by Rojo from /world):
	  Workspace.AxoReef
	    Ground                  Part
	    Hub
	      Spawn                 SpawnLocation
	      EggPedestal           Part   (prompt + big egg added here)
	      SellRing              Part   (stand on it to sell Pearls)
	    Plots
	      Plot1 .. Plot6        Model
	        Base                Part   (+ Buddies / Pearls folders added here)
]]

local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local CONFIG = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("CONFIG"))

local WorldService = {}
WorldService.PLOT_COUNT = 6

local PLOT_POSITIONS = {
	Vector3.new(-70, 0.5, -70), Vector3.new(0, 0.5, -70), Vector3.new(70, 0.5, -70),
	Vector3.new(-70, 0.5, 70), Vector3.new(0, 0.5, 70), Vector3.new(70, 0.5, 70),
}

local function ensure(parent: Instance, name: string, className: string, setup: ((Instance) -> ())?)
	local inst = parent:FindFirstChild(name)
	if not inst then
		warn("[AxoReef] World is missing " .. parent:GetFullName() .. "." .. name .. " -> creating it")
		inst = Instance.new(className)
		inst.Name = name
		if setup then
			setup(inst)
		end
		inst.Parent = parent
	end
	return inst
end

local function anchoredPart(size: Vector3, pos: Vector3, color: Color3, mat: Enum.Material)
	return function(p)
		p.Anchored = true
		p.Size = size
		p.CFrame = CFrame.new(pos)
		p.Color = color
		p.Material = mat
	end
end

local function billboard(adornee: BasePart, text: string, color: Color3, height: number, size: Vector2?)
	local bb = Instance.new("BillboardGui")
	bb.Name = "Label"
	bb.Size = UDim2.fromOffset((size or Vector2.new(260, 60)).X, (size or Vector2.new(260, 60)).Y)
	bb.StudsOffsetWorldSpace = Vector3.new(0, height, 0)
	bb.AlwaysOnTop = true
	bb.MaxDistance = 160
	local t = Instance.new("TextLabel")
	t.Name = "Text"
	t.Size = UDim2.fromScale(1, 1)
	t.BackgroundTransparency = 1
	t.Font = Enum.Font.FredokaOne
	t.TextScaled = true
	t.TextColor3 = color
	t.TextStrokeTransparency = 0.2
	t.Text = text
	t.Parent = bb
	bb.Parent = adornee
	return bb
end

local function decoPart(parent: Instance, name: string, size: Vector3, cf: CFrame, color: Color3, mat: Enum.Material, sphere: boolean?)
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = mat
	if sphere then
		local m = Instance.new("SpecialMesh")
		m.MeshType = Enum.MeshType.Sphere
		m.Parent = p
	end
	p.Parent = parent
	return p
end

function WorldService:Init()
	local root = ensure(Workspace, "AxoReef", "Folder")
	ensure(root, "Ground", "Part", anchoredPart(Vector3.new(360, 2, 300), Vector3.new(0, -1, 0), Color3.fromRGB(237, 214, 158), Enum.Material.Sand))
	local hub = ensure(root, "Hub", "Folder")
	ensure(hub, "Spawn", "SpawnLocation", anchoredPart(Vector3.new(12, 1, 12), Vector3.new(0, 0.5, 0), Color3.fromRGB(255, 153, 191), Enum.Material.SmoothPlastic))
	ensure(hub, "EggPedestal", "Part", anchoredPart(Vector3.new(8, 4, 8), Vector3.new(-24, 2, 0), Color3.fromRGB(255, 115, 102), Enum.Material.Slate))
	ensure(hub, "SellRing", "Part", anchoredPart(Vector3.new(16, 0.4, 16), Vector3.new(24, 0.2, 0), Color3.fromRGB(77, 230, 255), Enum.Material.Neon))
	local plots = ensure(root, "Plots", "Folder")
	for i = 1, self.PLOT_COUNT do
		local plot = ensure(plots, "Plot" .. i, "Model")
		ensure(plot, "Base", "Part", anchoredPart(Vector3.new(56, 1, 56), PLOT_POSITIONS[i], Color3.fromRGB(140, 217, 204), Enum.Material.Grass))
		ensure(plot, "Buddies", "Folder")
		ensure(plot, "Pearls", "Folder")
	end

	self.Root = root
	self.Hub = hub
	self.Plots = plots
	self.EggPedestal = hub.EggPedestal :: BasePart
	self.SellRing = hub.SellRing :: BasePart
	self.Spawn = hub.Spawn :: BasePart

	self:Decorate()
end

function WorldService:Decorate()
	-- Big coral egg on the pedestal
	local ped = self.EggPedestal
	local top = ped.Position + Vector3.new(0, ped.Size.Y / 2, 0)
	local egg = decoPart(ped, "CoralEgg", Vector3.new(5, 6.5, 5), CFrame.new(top + Vector3.new(0, 3.2, 0)), Color3.fromRGB(255, 190, 170), Enum.Material.SmoothPlastic, true)
	for i = 1, 7 do
		local a = i * 0.9
		local y = (i % 3 - 1) * 1.6
		decoPart(egg, "Spot", Vector3.new(1.1, 1.1, 1.1), CFrame.new(egg.Position + Vector3.new(math.cos(a) * 2.3, y, math.sin(a) * 2.3)), Color3.fromRGB(255, 100, 120), Enum.Material.SmoothPlastic, true)
	end
	billboard(ped, "CORAL EGG", Color3.fromRGB(255, 200, 220), 11)

	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "HatchPrompt"
	prompt.ObjectText = "Coral Egg"
	prompt.ActionText = "Hatch"
	prompt.HoldDuration = 0
	prompt.MaxActivationDistance = 14
	prompt.RequiresLineOfSight = false
	prompt.Parent = ped
	self.HatchPrompt = prompt

	-- Sell ring: a glowing rim around the pad
	local ring = self.SellRing
	for i = 1, 16 do
		local a = (i / 16) * math.pi * 2
		local r = ring.Size.X / 2
		decoPart(ring, "Rim", Vector3.new(1.2, 1.2, 1.2), CFrame.new(ring.Position + Vector3.new(math.cos(a) * r, 0.6, math.sin(a) * r)), Color3.fromRGB(255, 255, 255), Enum.Material.Neon, true)
	end
	billboard(ring, "SELL PEARLS", Color3.fromRGB(120, 240, 255), 7)

	billboard(self.Spawn, CONFIG.GameName:upper(), Color3.fromRGB(255, 150, 200), 12, Vector2.new(320, 80))

	-- Plot signs
	for i = 1, self.PLOT_COUNT do
		local base = self:GetPlot(i).Base :: BasePart
		-- On the plot edge that faces the hub (the hub is at Z = 0)
		local towardHub = (base.Position.Z < 0) and 27 or -27
		local signPos = base.Position + Vector3.new(0, base.Size.Y / 2 + 2.5, towardHub)
		local sign = decoPart(self:GetPlot(i), "Sign", Vector3.new(10, 5, 1), CFrame.new(signPos), Color3.fromRGB(255, 255, 255), Enum.Material.SmoothPlastic)
		sign.CanCollide = true
		billboard(sign, "Empty plot", Color3.fromRGB(255, 255, 255), 5).Name = "OwnerLabel"
	end
end

function WorldService:GetPlot(index: number): Model
	return self.Plots:FindFirstChild("Plot" .. index) :: Model
end

-- Random point on top of a plot base, kept away from the edges.
function WorldService:RandomPointOnPlot(index: number, rng: Random, margin: number?): Vector3
	local base = self:GetPlot(index).Base :: BasePart
	local m = margin or 6
	local hx, hz = base.Size.X / 2 - m, base.Size.Z / 2 - m
	return base.Position + Vector3.new(rng:NextNumber(-hx, hx), base.Size.Y / 2, rng:NextNumber(-hz, hz))
end

return WorldService
