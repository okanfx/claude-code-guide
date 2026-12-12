--[[
	AXO REEF — the ONLY server Script in the game.
	Every system is a ModuleScript under ./Services and is required exactly
	once, here. Do not add a second Script that requires MergeService (or any
	service): that is how a "double merge" bug happens. tools/check.sh fails
	the build if a second server Script appears.
]]

local Services = script.Parent:WaitForChild("Services")

local ORDER = {
	"Analytics",
	"DataService",
	"RemoteService",
	"WorldService",
	"PlotService",
	"ShopService",
	"BuddyService",
	"PearlService",
	"EggService",
	"MergeService",
	"RebirthService",
	"PromoCodeService",
	"SessionService", -- last: starts handling players once everything is ready
}

local S = {}
for _, name in ORDER do
	S[name] = require(Services:WaitForChild(name)) :: any
end
for _, name in ORDER do
	if S[name].Init then
		S[name]:Init(S)
	end
end
for _, name in ORDER do
	if S[name].Start then
		S[name]:Start()
	end
end

print("[AxoReef] server started with " .. #ORDER .. " services")
