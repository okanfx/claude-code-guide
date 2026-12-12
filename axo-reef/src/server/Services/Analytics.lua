--[[
	Analytics — simple structured events.

	Every event prints ONE line to the server output / Developer Console:
	  [AXO_ANALYTICS] {"event":"code_redeemed","userId":123,"t":1700000000,"code":"AXO",...}
	Search the Developer Console (F9 > Server) or your log pipeline for the
	prefix. If CONFIG.Analytics.UseRobloxAnalytics is on, the same events also
	go to Creator Hub > Analytics > Custom Events (guarded by pcall, so a
	failure there never breaks gameplay).

	Events: session_start, first_egg, first_merge, rebirth,
	        quit_before_first_rebirth, code_redeemed, purchase_granted
]]

local HttpService = game:GetService("HttpService")
local AnalyticsService = game:GetService("AnalyticsService")
local CONFIG = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("CONFIG"))

local Analytics = {}

function Analytics:Log(eventName: string, player: Player?, fields: { [string]: any }?)
	local payload = { event = eventName, t = os.time() }
	if player then
		payload.userId = player.UserId
	end
	if fields then
		for k, v in fields do
			payload[k] = v
		end
	end
	local ok, json = pcall(HttpService.JSONEncode, HttpService, payload)
	print(CONFIG.Analytics.Prefix .. " " .. (ok and json or eventName))

	if CONFIG.Analytics.UseRobloxAnalytics and player then
		pcall(function()
			AnalyticsService:LogCustomEvent(player, eventName, 1)
		end)
	end
end

return Analytics
