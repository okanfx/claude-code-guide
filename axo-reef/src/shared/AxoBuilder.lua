--[[
	AxoBuilder — builds Axo, the chubby pink axolotl with a bubble on his head,
	entirely from Parts + code. No meshes from the catalog, no images, no
	external models. (SpecialMesh "Sphere" is a built-in shape, not an asset.)

	Tiers vary by: colour/material, size (Scale), accessory, particle glow.
	Skins (optional) override colour/material and add a sparkle.

	AxoBuilder.build(tierDef, skinDef?) -> Model (PrimaryPart = "Root", faces -Z)
]]

local AxoBuilder = {}

local function rgb(t)
	return Color3.fromRGB(t[1], t[2], t[3])
end

local function material(name: string?): Enum.Material
	local ok, m = pcall(function()
		return (Enum.Material :: any)[name]
	end)
	if ok and m then
		return m
	end
	return Enum.Material.SmoothPlastic
end

local function newPart(model: Model, root: BasePart, name: string, size: Vector3, offset: CFrame, color: Color3, mat: Enum.Material, sphere: boolean)
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Color = color
	p.Material = mat
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Massless = true
	p.Anchored = false
	p.CastShadow = false
	p.CFrame = root.CFrame * offset
	if sphere then
		local mesh = Instance.new("SpecialMesh")
		mesh.MeshType = Enum.MeshType.Sphere
		mesh.Parent = p
	end
	local weld = Instance.new("WeldConstraint")
	weld.Part0 = root
	weld.Part1 = p
	weld.Parent = p
	p.Parent = model
	return p
end

local function sparkles(parent: BasePart, color: Color3, rate: number, size: number)
	local e = Instance.new("ParticleEmitter")
	e.Name = "Glow"
	e.Color = ColorSequence.new(color)
	e.LightEmission = 1
	e.Rate = rate
	e.Lifetime = NumberRange.new(0.8, 1.6)
	e.Speed = NumberRange.new(0.5, 1.5)
	e.SpreadAngle = Vector2.new(180, 180)
	e.Size = NumberSequence.new({
		NumberSequenceKeypoint.new(0, size),
		NumberSequenceKeypoint.new(1, 0),
	})
	e.Transparency = NumberSequence.new(0.2)
	e.Parent = parent
	return e
end

local function ring(model, root, name, count, radius, y, z, partSize, color, mat, s)
	for i = 1, count do
		local a = (i / count) * math.pi * 2
		newPart(
			model, root, name .. i,
			Vector3.new(partSize, partSize, partSize) * s,
			CFrame.new(math.cos(a) * radius * s, y * s, z * s + math.sin(a) * radius * s),
			color, mat, true
		)
	end
end

function AxoBuilder.build(tier, skin)
	local s: number = tier.Scale
	local bodyColor = rgb(skin and skin.Body or tier.Body)
	local gillColor = rgb(skin and skin.Gill or tier.Gill)
	local bodyMat = material(skin and skin.Material or tier.Material)

	local model = Instance.new("Model")
	model.Name = "Axo_" .. tier.Name

	local root = Instance.new("Part")
	root.Name = "Root"
	root.Size = Vector3.new(3.4, 2.6, 7) * s
	root.Transparency = 1
	root.Anchored = true
	root.CanCollide = false
	root.CanQuery = false
	root.CanTouch = false
	root.CFrame = CFrame.new()
	root.Parent = model
	model.PrimaryPart = root

	local black = Color3.fromRGB(25, 20, 30)
	local white = Color3.new(1, 1, 1)
	local smooth = Enum.Material.SmoothPlastic

	-- Chubby body + big round head (front = -Z)
	newPart(model, root, "Body", Vector3.new(3.4, 2.5, 4.2) * s, CFrame.new(0, 0, 0.6 * s), bodyColor, bodyMat, true)
	local head = newPart(model, root, "Head", Vector3.new(3.6, 2.7, 2.9) * s, CFrame.new(0, 0.55 * s, -2.1 * s), bodyColor, bodyMat, true)
	newPart(model, root, "Tail", Vector3.new(0.6, 1.9, 3.2) * s, CFrame.new(0, 0.25 * s, 3.4 * s), bodyColor, bodyMat, true)

	-- Little legs
	for _, o in { { -1.5, -1.2 }, { 1.5, -1.2 }, { -1.5, 1.8 }, { 1.5, 1.8 } } do
		newPart(model, root, "Leg", Vector3.new(0.9, 0.6, 0.9) * s, CFrame.new(o[1] * s, -1.05 * s, o[2] * s), bodyColor, bodyMat, true)
	end

	-- Face: eyes with shine, blush, smile
	for _, side in { -1, 1 } do
		newPart(model, root, "Eye", Vector3.new(0.55, 0.55, 0.4) * s, CFrame.new(side * 0.95 * s, 0.95 * s, -3.45 * s), black, smooth, true)
		newPart(model, root, "EyeShine", Vector3.new(0.18, 0.18, 0.1) * s, CFrame.new(side * 0.85 * s, 1.08 * s, -3.62 * s), white, Enum.Material.Neon, true)
		newPart(model, root, "Blush", Vector3.new(0.5, 0.3, 0.2) * s, CFrame.new(side * 1.3 * s, 0.35 * s, -3.35 * s), Color3.fromRGB(255, 110, 150), smooth, true)
	end
	newPart(model, root, "Smile", Vector3.new(0.9, 0.12, 0.1) * s, CFrame.new(0, 0.25 * s, -3.55 * s), black, smooth, false)

	-- Feathery gills: the axolotl signature, 3 per side
	for _, side in { -1, 1 } do
		for i = 0, 2 do
			local tilt = math.rad(-35 + i * 35)
			newPart(
				model, root, "Gill",
				Vector3.new(0.3, 0.3, 1.5) * s,
				CFrame.new(side * 1.85 * s, (1.1 + (1 - i) * 0.45) * s, -1.6 * s)
					* CFrame.Angles(tilt, side * math.rad(60), 0),
				gillColor, Enum.Material.SmoothPlastic, true
			)
		end
	end

	-- The tiny bubble on his head (every Axo has one)
	local bubble = newPart(model, root, "Bubble", Vector3.new(1, 1, 1) * s, CFrame.new(0.4 * s, 2.35 * s, -2.2 * s), Color3.fromRGB(180, 235, 255), Enum.Material.Glass, true)
	bubble.Transparency = 0.45
	newPart(model, root, "BubbleShine", Vector3.new(0.22, 0.22, 0.22) * s, CFrame.new(0.15 * s, 2.6 * s, -2.55 * s), white, Enum.Material.Neon, true)

	-- Tier accessory
	local acc = tier.Accessory
	if acc == "Seaweed" then
		for i, x in { -0.4, 0.4 } do
			newPart(model, root, "Seaweed" .. i, Vector3.new(0.25, 1.4, 0.25) * s,
				CFrame.new(x * s, 1.7 * s, 1 * s) * CFrame.Angles(0, 0, math.rad(x * 30)),
				Color3.fromRGB(40, 160, 80), smooth, false)
		end
	elseif acc == "PearlTiara" then
		ring(model, root, "Tiara", 5, 0.9, 1.95, -2.1, 0.35, Color3.fromRGB(255, 245, 250), Enum.Material.SmoothPlastic, s)
	elseif acc == "Crown" then
		ring(model, root, "Crown", 6, 0.85, 2.05, -2.1, 0.45, Color3.fromRGB(255, 205, 60), Enum.Material.Foil, s)
	elseif acc == "Halo" then
		ring(model, root, "Halo", 12, 1.1, 3.2, -2.1, 0.3, Color3.fromRGB(255, 230, 120), Enum.Material.Neon, s)
	elseif acc == "DoubleHalo" then
		ring(model, root, "HaloA", 14, 1.2, 3.2, -2.1, 0.3, Color3.fromRGB(255, 120, 255), Enum.Material.Neon, s)
		ring(model, root, "HaloB", 14, 1.7, 3.6, -2.1, 0.22, Color3.fromRGB(120, 255, 255), Enum.Material.Neon, s)
	end

	-- Glow: particles + light for Rare and up; Secret also gets an outline
	if tier.Glow then
		local glowColor = rgb(tier.Glow)
		sparkles(head, glowColor, 4 + tier.Id * 3, 0.25 * s)
		if tier.Id >= 5 then
			local light = Instance.new("PointLight")
			light.Color = glowColor
			light.Range = 10 * s
			light.Brightness = 1.5
			light.Parent = head
		end
		if tier.Id >= 6 then
			local hl = Instance.new("Highlight")
			hl.FillTransparency = 1
			hl.OutlineColor = glowColor
			hl.Parent = model
		end
	end
	if skin and skin.Sparkle then
		sparkles(root, rgb(skin.Sparkle), 6, 0.3 * s)
	end

	-- Name tag
	local tag = Instance.new("BillboardGui")
	tag.Name = "Tag"
	tag.Size = UDim2.fromOffset(140, 26)
	tag.StudsOffset = Vector3.new(0, 4 * s, 0)
	tag.MaxDistance = 70
	tag.AlwaysOnTop = false
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.FredokaOne
	label.TextScaled = true
	label.TextColor3 = rgb(tier.Label)
	label.TextStrokeTransparency = 0.3
	label.Text = (skin and (skin.Name .. " · ") or "") .. tier.Name
	label.Parent = tag
	tag.Parent = head

	return model
end

return AxoBuilder
