--[[
	HudLayout — PURE layout math (no Roblox APIs).

	The client places every HUD element from these rectangles, and
	tests/run_tests.luau checks the same rectangles at 390x844 (phone portrait)
	and other sizes: every tap target >= 44px, nothing overlaps, nothing
	sits in the touch thumbstick / jump-button zones.

	Rules:
	  * ONE column, top-left, under the Roblox top bar. Stacked by this code,
	    so no element can ever sit on top of another.
	  * The column stops above the thumbstick zone. If the buttons don't fit
	    (short landscape screens), the button area scrolls instead of shrinking
	    below 44px.
	  * Modals (Buddies / Rebirth / Shop / Codes / hatch reveal) HIDE the column
	    while open, so a modal never covers a live HUD button.

	compute(vw, vh, topInset) -> layout. Every rect is {x, y, w, h} in pixels.
]]

local HudLayout = {}

HudLayout.MIN_TAP = 44
HudLayout.MARGIN = 12
HudLayout.GAP = 8
HudLayout.BUTTON_H = 48
HudLayout.BUTTONS = { "Buddies", "Rebirth", "Shop", "Codes" }

local function rect(x, y, w, h)
	return { x = x, y = y, w = w, h = h }
end

-- Zones reserved by Roblox touch controls (approximate, deliberately generous).
function HudLayout.reservedZones(vw: number, vh: number)
	return {
		thumbstick = rect(0, math.floor(vh * 0.6), math.floor(vw * 0.45), vh - math.floor(vh * 0.6)),
		jump = rect(vw - 180, vh - 180, 180, 180),
	}
end

function HudLayout.compute(vw: number, vh: number, topInset: number)
	local M, G, BH = HudLayout.MARGIN, HudLayout.GAP, HudLayout.BUTTON_H
	local zones = HudLayout.reservedZones(vw, vh)

	local colX = M
	local colY = topInset + G
	local colW = math.min(176, math.floor((vw - M * 2) * 0.48))
	local colBottom = zones.thumbstick.y - G
	local available = colBottom - colY

	local fullStats = 48 + G + 40 + G + 28 + G -- coins, pearls, rebirth bar
	local buttonsFull = #HudLayout.BUTTONS * BH + (#HudLayout.BUTTONS - 1) * G
	local compact = available < fullStats + buttonsFull

	local items = {}
	local y = colY
	if not compact then
		items.Coins = rect(colX, y, colW, 48); y += 48 + G
		items.Pearls = rect(colX, y, colW, 40); y += 40 + G
		items.RebirthBar = rect(colX, y, colW, 28); y += 28 + G
	else
		-- Coins + Pearls share one row; the bar gets thinner.
		items.Coins = rect(colX, y, colW, 44); y += 44 + G
		items.Pearls = nil
		items.RebirthBar = rect(colX, y, colW, 20); y += 20 + G
	end

	local buttonsAreaH = math.min(buttonsFull, colBottom - y)
	items.ButtonArea = rect(colX, y, colW, buttonsAreaH)

	-- Buttons in content coordinates; `visible` = fully inside the scroll area
	-- before any scrolling.
	local buttons = {}
	for i, name in HudLayout.BUTTONS do
		local by = y + (i - 1) * (BH + G)
		buttons[name] = rect(colX, by, colW, BH)
	end

	-- Toast: to the right of the column, non-interactive.
	local toastX = colX + colW + M
	local toast = rect(toastX, colY, math.max(0, vw - toastX - M), 44)

	-- Modal: centred, below the top bar. The column is hidden while it is open.
	local modalW = math.min(380, vw - M * 2)
	local modalH = math.min(620, vh - colY - M)
	local modal = rect(math.floor((vw - modalW) / 2), colY, modalW, modalH)
	local close = rect(modal.x + modal.w - 8 - 44, modal.y + 8, 44, 44)
	local title = rect(modal.x + 12, modal.y + 8, modal.w - 12 - 8 - 44 - 8, 44)
	local modalBody = rect(modal.x + 8, modal.y + 60, modal.w - 16, modal.h - 68)

	return {
		viewport = rect(0, 0, vw, vh),
		compact = compact,
		column = rect(colX, colY, colW, (y + buttonsAreaH) - colY),
		items = items,
		buttons = buttons,
		buttonsScroll = buttonsAreaH < buttonsFull,
		toast = toast,
		modal = modal,
		modalClose = close,
		modalTitle = title,
		modalBody = modalBody,
		zones = zones,
	}
end

function HudLayout.overlaps(a, b): boolean
	return a.x < b.x + b.w and b.x < a.x + a.w and a.y < b.y + b.h and b.y < a.y + a.h
end

return HudLayout
