--[[
	HUD — mobile-first, single column, built entirely in code.

	Every position comes from shared/HudLayout.lua, the same math that
	tests/run_tests.luau checks at 390x844 (tap targets >= 44px, no overlaps,
	clear of the thumbstick / jump zones). While a panel or the hatch reveal
	is open, the column is hidden, so nothing ever sits on top of a button.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CONFIG = require(Shared:WaitForChild("CONFIG"))
local Economy = require(Shared:WaitForChild("Economy")).new(CONFIG)
local HudLayout = require(Shared:WaitForChild("HudLayout"))
local Format = require(Shared:WaitForChild("Format"))
local AxoBuilder = require(Shared:WaitForChild("AxoBuilder"))

local HUD = {}

local FONT = Enum.Font.FredokaOne
local C = {
	panel = Color3.fromRGB(20, 40, 70),
	panelLight = Color3.fromRGB(35, 65, 105),
	text = Color3.fromRGB(255, 255, 255),
	dim = Color3.fromRGB(170, 190, 215),
	pink = Color3.fromRGB(255, 120, 170),
	gold = Color3.fromRGB(255, 205, 70),
	pearl = Color3.fromRGB(245, 240, 255),
	green = Color3.fromRGB(70, 200, 120),
	blue = Color3.fromRGB(70, 160, 255),
	purple = Color3.fromRGB(160, 100, 255),
	grey = Color3.fromRGB(90, 100, 115),
	bad = Color3.fromRGB(230, 80, 90),
}

local actions
local state = nil
local gui: ScreenGui
local column: Frame
local coinsLabel: TextLabel
local pearlsLabel: TextLabel
local barFill: Frame
local barText: TextLabel
local buttonArea: ScrollingFrame
local buttons: { [string]: TextButton } = {}
local toastFrame: Frame
local modal: Frame
local modalTitle: TextLabel
local modalClose: TextButton
local modalBody: ScrollingFrame
local hatchFrame: Frame
local openPanel: string? = nil
local hatchOpen = false
local rebirthConfirmUntil = 0
local lastSignature = ""
local layout

---------------------------------------------------------------------------
-- small helpers
---------------------------------------------------------------------------
local function make(className: string, props: { [string]: any }, children: { Instance }?)
	local inst = Instance.new(className)
	for k, v in props do
		if k ~= "Parent" then
			(inst :: any)[k] = v
		end
	end
	if children then
		for _, child in children do
			child.Parent = inst
		end
	end
	if props.Parent then
		inst.Parent = props.Parent
	end
	return inst
end

local function corner(r: number)
	return make("UICorner", { CornerRadius = UDim.new(0, r) })
end

local function stroke(color: Color3, t: number)
	return make("UIStroke", { Color = color, Thickness = t, ApplyStrokeMode = Enum.ApplyStrokeMode.Border })
end

local function label(text: string, props)
	local l = make("TextLabel", {
		BackgroundTransparency = 1,
		Font = FONT,
		Text = text,
		TextColor3 = C.text,
		TextScaled = true,
		TextXAlignment = Enum.TextXAlignment.Left,
	}, { make("UITextSizeConstraint", { MaxTextSize = 22, MinTextSize = 10 }) })
	for k, v in props or {} do
		(l :: any)[k] = v
	end
	return l :: TextLabel
end

local function button(text: string, color: Color3, onClick: (() -> ())?)
	local b = make("TextButton", {
		BackgroundColor3 = color,
		Font = FONT,
		Text = text,
		TextColor3 = C.text,
		TextScaled = true,
		AutoButtonColor = true,
	}, {
		corner(12),
		make("UITextSizeConstraint", { MaxTextSize = 22, MinTextSize = 12 }),
		make("UIPadding", { PaddingLeft = UDim.new(0, 8), PaddingRight = UDim.new(0, 8) }),
	}) :: TextButton
	if onClick then
		b.Activated:Connect(onClick)
	end
	return b
end

local function setEnabled(b: TextButton, enabled: boolean, color: Color3)
	b.Active = enabled
	b.AutoButtonColor = enabled
	b.BackgroundColor3 = enabled and color or C.grey
end

local function place(inst: GuiObject, r)
	inst.Position = UDim2.fromOffset(r.x, r.y)
	inst.Size = UDim2.fromOffset(r.w, r.h)
end

local function isRealId(id): boolean
	return type(id) == "number" and id > 0
end

---------------------------------------------------------------------------
-- toasts (non-interactive, to the right of the column)
---------------------------------------------------------------------------
function HUD.toast(text: string, kind: string?)
	local color = (kind == "bad" and C.bad) or (kind == "good" and C.green) or (kind == "coins" and C.gold) or C.panelLight
	local t = make("TextLabel", {
		Size = UDim2.new(1, 0, 0, 40),
		BackgroundColor3 = color,
		BackgroundTransparency = 0.1,
		Font = FONT,
		Text = text,
		TextColor3 = (kind == "coins") and Color3.fromRGB(60, 40, 0) or C.text,
		TextScaled = true,
		Active = false,
		Parent = toastFrame,
	}, { corner(10), make("UITextSizeConstraint", { MaxTextSize = 20 }), make("UIPadding", { PaddingLeft = UDim.new(0, 6), PaddingRight = UDim.new(0, 6) }) })
	-- keep at most 3
	local list = {}
	for _, c in toastFrame:GetChildren() do
		if c:IsA("TextLabel") then
			table.insert(list, c)
		end
	end
	if #list > 3 then
		list[1]:Destroy()
	end
	task.delay(2.4, function()
		if t.Parent then
			TweenService:Create(t, TweenInfo.new(0.3), { BackgroundTransparency = 1, TextTransparency = 1 }):Play()
			task.wait(0.3)
			t:Destroy()
		end
	end)
end

---------------------------------------------------------------------------
-- visibility rule: column hidden whenever a modal or hatch reveal is open
---------------------------------------------------------------------------
local function refreshVisibility()
	local covered = openPanel ~= nil or hatchOpen
	column.Visible = not covered
	modal.Visible = openPanel ~= nil and not hatchOpen
	hatchFrame.Visible = hatchOpen
end

---------------------------------------------------------------------------
-- layout
---------------------------------------------------------------------------
local function applyLayout()
	local size = gui.AbsoluteSize
	if size.X < 10 or size.Y < 10 then
		return
	end
	layout = HudLayout.compute(size.X, size.Y, 0)
	local it = layout.items

	column.Position = UDim2.fromOffset(0, 0)
	column.Size = UDim2.fromScale(1, 1)
	place(coinsLabel.Parent :: GuiObject, it.Coins)
	local pearlsBox = pearlsLabel.Parent :: GuiObject
	if it.Pearls then
		pearlsBox.Visible = true
		place(pearlsBox, it.Pearls)
	else
		pearlsBox.Visible = false
	end
	place(barFill.Parent :: GuiObject, it.RebirthBar)
	place(buttonArea, it.ButtonArea)
	buttonArea.CanvasSize = UDim2.fromOffset(0, #HudLayout.BUTTONS * HudLayout.BUTTON_H + (#HudLayout.BUTTONS - 1) * HudLayout.GAP)
	for i, name in HudLayout.BUTTONS do
		local b = buttons[name]
		b.Position = UDim2.fromOffset(0, (i - 1) * (HudLayout.BUTTON_H + HudLayout.GAP))
		b.Size = UDim2.new(1, 0, 0, HudLayout.BUTTON_H)
	end
	place(toastFrame, layout.toast)
	toastFrame.Size = UDim2.fromOffset(layout.toast.w, 140)

	place(modal, layout.modal)
	local m = layout.modal
	local function rel(r)
		return { x = r.x - m.x, y = r.y - m.y, w = r.w, h = r.h }
	end
	place(modalTitle, rel(layout.modalTitle))
	place(modalClose, rel(layout.modalClose))
	place(modalBody, rel(layout.modalBody))
	place(hatchFrame, layout.modal)
end

---------------------------------------------------------------------------
-- panels
---------------------------------------------------------------------------
local renderers = {}

local function row(parent: Instance, order: number, leftText: string, leftColor: Color3?, btnText: string?, btnColor: Color3?, enabled: boolean?, onClick: (() -> ())?)
	local f = make("Frame", { BackgroundColor3 = C.panelLight, Size = UDim2.new(1, 0, 0, 60), LayoutOrder = order, Parent = parent }, { corner(10) })
	local hasBtn = btnText ~= nil
	label(leftText, {
		Position = UDim2.fromOffset(10, 6),
		Size = UDim2.new(1, hasBtn and -146 or -20, 1, -12),
		TextColor3 = leftColor or C.text,
		Parent = f,
	})
	if hasBtn then
		local b = button(btnText :: string, btnColor or C.blue, function()
			if enabled and onClick then
				onClick()
			end
		end)
		b.Position = UDim2.new(1, -134, 0.5, -24)
		b.Size = UDim2.fromOffset(126, 48)
		setEnabled(b, enabled == true, btnColor or C.blue)
		b.Parent = f
	end
	return f
end

local function heading(parent: Instance, order: number, text: string)
	label(text, { Size = UDim2.new(1, 0, 0, 30), TextColor3 = C.gold, LayoutOrder = order, Parent = parent })
end

local function note(parent: Instance, order: number, text: string, h: number?)
	local l = label(text, { Size = UDim2.new(1, 0, 0, h or 40), TextColor3 = C.dim, TextWrapped = true, LayoutOrder = order, Parent = parent })
	l.TextYAlignment = Enum.TextYAlignment.Top
	local c = l:FindFirstChildOfClass("UITextSizeConstraint")
	if c then
		c.MaxTextSize = 16
	end
end

local function tierColor(t)
	return Color3.fromRGB(t.Label[1], t.Label[2], t.Label[3])
end

renderers.Buddies = function(body: Instance)
	local s = state
	local o = 0
	local function n()
		o += 1
		return o
	end
	note(body, n(), ("Reef: %d / %d buddies · Income %s Coins/s"):format(s.BuddyCount, s.BuddyCap, Format.short(s.IncomePerSecond)), 28)
	local anyMerge = false
	for i = 1, #CONFIG.Tiers - 1 do
		if s.TierCounts[i] >= 3 then
			anyMerge = true
		end
	end
	row(body, n(), "Merge everything you can", C.text, anyMerge and "Merge All" or "Need 3", C.purple, anyMerge, function()
		actions.merge(0)
	end)
	for i, t in CONFIG.Tiers do
		local count = s.TierCounts[i]
		local canMerge = i < #CONFIG.Tiers and count >= 3
		local btnText = (i == #CONFIG.Tiers) and "Max tier" or (canMerge and "Merge 3" or ("Need " .. (3 - math.min(count, 2))))
		row(body, n(), ("%s x%d · %s/drop"):format(t.Name, count, Format.short(t.PearlValue)), tierColor(t), btnText, C.purple, canMerge, function()
			actions.merge(i)
		end)
	end
	heading(body, n(), "Coral Egg odds")
	local w = Economy.hatchWeights(s.LuckSeconds > 0)
	local parts = {}
	for i, t in CONFIG.Tiers do
		table.insert(parts, ("%s %s%%"):format(t.Name, tostring(math.floor(w[i] * 100 + 0.5) / 100)))
	end
	note(body, n(), table.concat(parts, " · ") .. (s.LuckSeconds > 0 and "  (LUCK BOOST ON)" or ""), 56)
end

renderers.Rebirth = function(body: Instance)
	local s = state
	local o = 0
	local function n()
		o += 1
		return o
	end
	local can = s.Coins >= s.RebirthCost
	note(body, n(), ("Rebirths: %d · Income x%s now → x%s after"):format(s.Rebirths, tostring(s.Multiplier), tostring(s.NextMultiplier)), 28)
	note(body, n(), ("Cost: %s Coins (you have %s)"):format(Format.short(s.RebirthCost), Format.short(s.Coins)), 28)
	note(body, n(), "You KEEP: your multiplier forever, Secret Axos, skins and passes, plus a fresh Starter Axo.\nYou RESET: Coins, Pearls and normal buddies. Egg price goes back to 100.", 84)
	local confirming = os.clock() < rebirthConfirmUntil
	local b = button(can and (confirming and "TAP AGAIN TO CONFIRM" or "REBIRTH NOW") or ("Need " .. Format.short(s.RebirthCost - s.Coins) .. " more"), C.pink, function()
		if not can then
			return
		end
		if os.clock() < rebirthConfirmUntil then
			rebirthConfirmUntil = 0
			actions.rebirth()
		else
			rebirthConfirmUntil = os.clock() + 3
			HUD.render()
		end
	end)
	b.Size = UDim2.new(1, 0, 0, 52)
	b.LayoutOrder = n()
	setEnabled(b, can, C.pink)
	b.Parent = body

	local skip = CONFIG.Products.RebirthSkip
	local real = isRealId(skip.Id)
	row(body, n(), skip.Name .. " (no Coins needed)", C.text, real and (skip.PriceRobux .. " R$") or "Coming soon", C.gold, real, function()
		actions.buy("Product", "RebirthSkip")
	end)
end

renderers.Shop = function(body: Instance)
	local s = state
	local o = 0
	local function n()
		o += 1
		return o
	end
	heading(body, n(), "Game Passes")
	for _, key in { "DoublePearls", "AutoCollect" } do
		local p = CONFIG.GamePasses[key]
		local owned = s.Passes[key]
		local real = isRealId(p.Id)
		local text = owned and "Owned" or (real and (p.PriceRobux .. " R$") or "Coming soon")
		row(body, n(), p.Name .. " · " .. p.Description, C.text, text, C.gold, real and not owned, function()
			actions.buy("Pass", key)
		end)
	end
	heading(body, n(), "Boosts")
	for _, key in { "CoinPack", "LuckBoost" } do
		local p = CONFIG.Products[key]
		local real = isRealId(p.Id)
		local extra = (key == "LuckBoost" and s.LuckSeconds > 0) and (" (ON " .. Format.time(s.LuckSeconds) .. ")") or ""
		row(body, n(), p.Name .. extra .. " · " .. p.Description, C.text, real and (p.PriceRobux .. " R$") or "Coming soon", C.gold, real, function()
			actions.buy("Product", key)
		end)
	end
	local secs = s.SecondsUntilShopRotates
	heading(body, n(), ("Daily Shop · new skins in %dh %02dm"):format(secs // 3600, (secs % 3600) // 60))
	local owned = {}
	for _, k in s.OwnedSkins do
		owned[k] = true
	end
	for _, key in s.DailySkins do
		local skin = CONFIG.Skins[key]
		local real = isRealId(skin.Id)
		local text = owned[key] and "Owned" or (real and (skin.PriceRobux .. " R$") or "Coming soon")
		row(body, n(), skin.Name, Color3.fromRGB(skin.Gill[1], skin.Gill[2], skin.Gill[3]), text, C.gold, real and not owned[key], function()
			actions.buy("Skin", key)
		end)
	end
	heading(body, n(), "Your skins")
	row(body, n(), "No skin (classic pink)", C.pink, s.EquippedSkin == "" and "Equipped" or "Equip", C.green, s.EquippedSkin ~= "", function()
		actions.equip("")
	end)
	for _, key in CONFIG.SkinOrder do
		if owned[key] then
			local eq = s.EquippedSkin == key
			row(body, n(), CONFIG.Skins[key].Name, C.text, eq and "Equipped" or "Equip", C.green, not eq, function()
				actions.equip(key)
			end)
		end
	end
end

renderers.Codes = function(body: Instance)
	local o = 0
	local function n()
		o += 1
		return o
	end
	note(body, n(), "Got a code from a TikTok video? Type it here for 500 Coins + a free Rare Egg!", 48)
	local box = make("TextBox", {
		Size = UDim2.new(1, 0, 0, 52),
		BackgroundColor3 = Color3.fromRGB(255, 255, 255),
		TextColor3 = Color3.fromRGB(20, 30, 50),
		PlaceholderText = "Type code here",
		Font = FONT,
		TextScaled = true,
		ClearTextOnFocus = false,
		Text = "",
		LayoutOrder = n(),
		Parent = body,
	}, { corner(10), make("UITextSizeConstraint", { MaxTextSize = 24 }), make("UIPadding", { PaddingLeft = UDim.new(0, 10) }) }) :: TextBox
	local b = button("Redeem", C.green, function()
		if #box.Text > 0 then
			actions.redeem(box.Text)
			box.Text = ""
		end
	end)
	b.Size = UDim2.new(1, 0, 0, 52)
	b.LayoutOrder = n()
	b.Parent = body
end

-- Re-render the open panel (keeps scroll position).
function HUD.render()
	if not openPanel or not state then
		return
	end
	local canvas = modalBody.CanvasPosition
	for _, c in modalBody:GetChildren() do
		if not c:IsA("UIListLayout") then
			c:Destroy()
		end
	end
	renderers[openPanel](modalBody)
	modalBody.CanvasPosition = canvas
end

local function openPanelNamed(name: string?)
	openPanel = name
	if name then
		modalTitle.Text = name
		modalBody.CanvasPosition = Vector2.zero
		rebirthConfirmUntil = 0
		lastSignature = state and HUD.signature(name, state) or ""
		HUD.render()
	end
	refreshVisibility()
end

---------------------------------------------------------------------------
-- hatch / merge reveal (auto-closes; tap anywhere to close)
---------------------------------------------------------------------------
local hatchToken = 0
local hatchViewport: ViewportFrame
local hatchTitle: TextLabel
local hatchSub: TextLabel

function HUD.showHatch(tierId: number, skinKey: string?, kind: string?)
	local tier = CONFIG.Tiers[tierId]
	if not tier then
		return
	end
	hatchToken += 1
	local token = hatchToken
	hatchOpen = true
	refreshVisibility()

	hatchViewport:ClearAllChildren()
	local skin = (skinKey and skinKey ~= "") and CONFIG.Skins[skinKey] or nil
	local model = AxoBuilder.build(tier, skin)
	model.Parent = hatchViewport
	local cam = Instance.new("Camera")
	cam.Parent = hatchViewport
	hatchViewport.CurrentCamera = cam
	local dist = 13 * tier.Scale
	local spin = 0
	local conn
	conn = RunService.RenderStepped:Connect(function(dt)
		if token ~= hatchToken or not model.Parent then
			conn:Disconnect()
			return
		end
		spin += dt * 1.2
		cam.CFrame = CFrame.lookAt(Vector3.new(math.sin(spin) * dist, 3 * tier.Scale, -math.cos(spin) * dist), Vector3.new(0, 0.5, 0))
	end)

	hatchTitle.Text = (tier.Id >= 6 and "SECRET!!! " or "") .. tier.Name:upper() .. "!"
	hatchTitle.TextColor3 = tierColor(tier)
	hatchSub.Text = (kind == "merge" and "Merged into a " or "You hatched a ") .. tier.Name .. " Axo · " .. Format.short(tier.PearlValue) .. " per Pearl"
	hatchTitle.Size = UDim2.new(1, -24, 0, 10)
	TweenService:Create(hatchTitle, TweenInfo.new(0.35, Enum.EasingStyle.Back), { Size = UDim2.new(1, -24, 0, 64) }):Play()

	task.delay(tier.Id >= 5 and 3.5 or 2.2, function()
		if token == hatchToken then
			hatchOpen = false
			refreshVisibility()
		end
	end)
end

---------------------------------------------------------------------------
-- state
---------------------------------------------------------------------------
function HUD.setState(s)
	state = s
	local compact = layout and layout.compact
	if compact then
		coinsLabel.Text = Format.short(s.Coins) .. "   ·   Pearls " .. Format.short(s.Pearls)
	else
		coinsLabel.Text = Format.short(s.Coins)
		pearlsLabel.Text = "Pearls " .. Format.short(s.Pearls) .. (s.Pearls > 0 and " → Sell!" or "")
	end
	local pct = math.clamp(s.Coins / s.RebirthCost, 0, 1)
	barFill.Size = UDim2.fromScale(pct, 1)
	local nextEggTooPricey = s.EggPrice > CONFIG.Economy.SaveHintFraction * s.RebirthCost
	if pct >= 1 then
		barText.Text = "REBIRTH READY!"
	elseif nextEggTooPricey then
		barText.Text = ("Save for Rebirth! %d%%"):format(math.floor(pct * 100))
	else
		barText.Text = ("Rebirth %d%%"):format(math.floor(pct * 100))
	end
	buttons.Rebirth.BackgroundColor3 = pct >= 1 and C.gold or C.pink
	-- Re-render an open panel only when something it shows changed, so a
	-- button is never rebuilt under a finger mid-tap (Pearl pickups don't count).
	if openPanel and openPanel ~= "Codes" then
		local sig = HUD.signature(openPanel, s)
		if sig ~= lastSignature then
			lastSignature = sig
			HUD.render()
		end
	end
end

function HUD.signature(panel: string, s): string
	if panel == "Buddies" then
		return table.concat(s.TierCounts, ",") .. "|" .. s.BuddyCount .. "|" .. math.floor(s.IncomePerSecond) .. "|" .. tostring(s.LuckSeconds > 0)
	elseif panel == "Rebirth" then
		return s.Rebirths .. "|" .. s.Coins .. "|" .. s.RebirthCost
	elseif panel == "Shop" then
		return tostring(s.Passes.DoublePearls) .. tostring(s.Passes.AutoCollect) .. "|" .. table.concat(s.OwnedSkins, ",") .. "|" .. s.EquippedSkin
			.. "|" .. table.concat(s.DailySkins, ",") .. "|" .. (s.LuckSeconds // 60) .. "|" .. (s.SecondsUntilShopRotates // 60)
	end
	return ""
end

---------------------------------------------------------------------------
-- build
---------------------------------------------------------------------------
function HUD.init(a)
	actions = a
	local player = Players.LocalPlayer
	gui = make("ScreenGui", {
		Name = "AxoHUD",
		ResetOnSpawn = false,
		ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
		ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets, -- below the Roblox top bar, clear of notches
		Parent = player:WaitForChild("PlayerGui"),
	}) :: ScreenGui

	column = make("Frame", { Name = "Column", BackgroundTransparency = 1, Parent = gui }) :: Frame

	local function statBox(name: string, iconColor: Color3)
		local f = make("Frame", { Name = name, BackgroundColor3 = C.panel, BackgroundTransparency = 0.15, Parent = column }, { corner(12), stroke(Color3.fromRGB(255, 255, 255), 1.5) })
		make("Frame", { Name = "Icon", BackgroundColor3 = iconColor, Position = UDim2.new(0, 8, 0.5, -11), Size = UDim2.fromOffset(22, 22), Parent = f }, { corner(11) })
		local l = label("0", { Position = UDim2.fromOffset(38, 4), Size = UDim2.new(1, -46, 1, -8), Parent = f })
		return l
	end
	coinsLabel = statBox("Coins", C.gold)
	pearlsLabel = statBox("Pearls", C.pearl)

	local bar = make("Frame", { Name = "RebirthBar", BackgroundColor3 = C.panel, Parent = column }, { corner(8) })
	barFill = make("Frame", { Name = "Fill", BackgroundColor3 = C.pink, Size = UDim2.fromScale(0, 1), Parent = bar }, { corner(8) }) :: Frame
	barText = label("Rebirth 0%", { Size = UDim2.fromScale(1, 1), TextXAlignment = Enum.TextXAlignment.Center, ZIndex = 2, Parent = bar })

	buttonArea = make("ScrollingFrame", {
		Name = "Buttons",
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		ScrollBarThickness = 4,
		ScrollingDirection = Enum.ScrollingDirection.Y,
		Parent = column,
	}) :: ScrollingFrame
	local colors = { Buddies = C.purple, Rebirth = C.pink, Shop = C.gold, Codes = C.blue }
	for _, name in HudLayout.BUTTONS do
		buttons[name] = button(name, colors[name], function()
			openPanelNamed(name)
		end)
		buttons[name].Name = name
		buttons[name].Parent = buttonArea
	end

	toastFrame = make("Frame", { Name = "Toasts", BackgroundTransparency = 1, Active = false, Parent = gui }, {
		make("UIListLayout", { Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }),
	}) :: Frame

	modal = make("Frame", { Name = "Modal", BackgroundColor3 = C.panel, Visible = false, ZIndex = 5, Parent = gui }, { corner(16), stroke(Color3.fromRGB(255, 255, 255), 2) }) :: Frame
	modalTitle = label("", { TextColor3 = C.pink, Parent = modal })
	modalClose = button("X", C.bad, function()
		openPanelNamed(nil)
	end)
	modalClose.Name = "Close"
	modalClose.Parent = modal
	modalBody = make("ScrollingFrame", {
		Name = "Body",
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		ScrollBarThickness = 5,
		AutomaticCanvasSize = Enum.AutomaticSize.Y,
		CanvasSize = UDim2.new(),
		ScrollingDirection = Enum.ScrollingDirection.Y,
		Parent = modal,
	}, { make("UIListLayout", { Padding = UDim.new(0, 8), SortOrder = Enum.SortOrder.LayoutOrder }) }) :: ScrollingFrame

	hatchFrame = make("Frame", { Name = "Hatch", BackgroundColor3 = Color3.fromRGB(10, 20, 40), BackgroundTransparency = 0.1, Visible = false, ZIndex = 10, Parent = gui }, { corner(16) }) :: Frame
	hatchViewport = make("ViewportFrame", {
		BackgroundTransparency = 1,
		Position = UDim2.new(0, 12, 0, 80),
		Size = UDim2.new(1, -24, 1, -160),
		Ambient = Color3.fromRGB(200, 200, 220),
		LightColor = Color3.new(1, 1, 1),
		ZIndex = 11,
		Parent = hatchFrame,
	}) :: ViewportFrame
	hatchTitle = label("", { Position = UDim2.fromOffset(12, 12), Size = UDim2.new(1, -24, 0, 64), TextXAlignment = Enum.TextXAlignment.Center, ZIndex = 12, Parent = hatchFrame })
	hatchSub = label("", { AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 12, 1, -16), Size = UDim2.new(1, -24, 0, 56), TextXAlignment = Enum.TextXAlignment.Center, TextWrapped = true, ZIndex = 12, Parent = hatchFrame })
	local tapClose = make("TextButton", { BackgroundTransparency = 1, Text = "", Size = UDim2.fromScale(1, 1), ZIndex = 13, Parent = hatchFrame }) :: TextButton
	tapClose.Activated:Connect(function()
		hatchToken += 1
		hatchOpen = false
		refreshVisibility()
	end)

	gui:GetPropertyChangedSignal("AbsoluteSize"):Connect(function()
		applyLayout()
		if state then
			HUD.setState(state)
		end
	end)
	applyLayout()
	refreshVisibility()
end

return HUD
