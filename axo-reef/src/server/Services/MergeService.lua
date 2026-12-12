--[[
	MergeService — THE ONLY merge code in the game.
	3 identical buddies (same tier) -> 1 buddy of the next tier.

	Why it can't double-merge:
	  1. It is a ModuleScript required ONCE by Main.server.lua. There is no
	     second Script listening to the Merge remote (tools/check.sh
	     fails the build if any extra server Script appears).
	  2. The handler never yields (no waits, no DataStore calls), so two
	     requests can't interleave. Luau runs it start to finish.
	  3. A per-player busy flag is still kept as a belt-and-braces guard.
	  4. RemoteService rate-limits the remote.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CONFIG = require(Shared:WaitForChild("CONFIG"))
local Economy = require(Shared:WaitForChild("Economy")).new(CONFIG)
local RemoteNames = require(Shared:WaitForChild("RemoteNames"))

local MergeService = {}
local S
local busy: { [Player]: boolean } = {}

function MergeService:Init(services)
	S = services
end

-- Merge once at `tierId`. Returns the new buddy or nil.
function MergeService:MergeOnce(player: Player, tierId: number)
	local data = S.DataService:Get(player)
	local nb = Economy.applyMerge(data.Buddies, tierId, "b" .. data.NextBuddyId)
	if not nb then
		return nil
	end
	data.NextBuddyId += 1
	data.Stats.TotalMerges += 1
	if not data.Flags.FirstMerge then
		data.Flags.FirstMerge = true
		S.Analytics:Log("first_merge", player, {
			intoTier = CONFIG.Tiers[nb.Tier].Name,
			secondsInSession = S.SessionService:SessionSeconds(player),
		})
	end
	return nb
end

local function onMerge(player: Player, tierId: any)
	if type(tierId) ~= "number" or tierId ~= tierId or tierId % 1 ~= 0 then
		return
	end
	if tierId < 0 or tierId >= #CONFIG.Tiers then
		return
	end
	if busy[player] then
		return
	end
	busy[player] = true

	local made = {}
	if tierId == 0 then
		-- Merge everything possible, lowest tier first (results can chain upward).
		for t = 1, #CONFIG.Tiers - 1 do
			while Economy.canMerge(S.DataService:Get(player).Buddies, t) do
				local nb = MergeService:MergeOnce(player, t)
				if not nb then
					break
				end
				table.insert(made, nb)
			end
		end
	else
		local nb = MergeService:MergeOnce(player, tierId)
		if nb then
			table.insert(made, nb)
		end
	end

	busy[player] = nil
	if #made == 0 then
		S.RemoteService:Notify(player, "You need 3 of the same buddy to merge.", "bad")
		return
	end
	S.BuddyService:Sync(player)
	local best = made[1].Tier
	for _, b in made do
		best = math.max(best, b.Tier)
	end
	S.RemoteService:Fire(player, RemoteNames.Hatch, best, S.DataService:Get(player).EquippedSkin, "merge")
	S.RemoteService:Notify(player, ("Merged %d time%s!"):format(#made, #made == 1 and "" or "s"), "good")
	S.SessionService:MarkDirty(player)
end

function MergeService:Start()
	S.RemoteService:On(RemoteNames.Merge, onMerge)
	game:GetService("Players").PlayerRemoving:Connect(function(p)
		busy[p] = nil
	end)
end

return MergeService
