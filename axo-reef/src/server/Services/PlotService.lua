--[[
	PlotService — 6 plots, one per player. Assigns the first free plot on
	join, writes the owner's name on the sign, spawns the player on their
	plot, and frees the plot on leave.
	Set Max Players to 6 in Game Settings (README Step 6). If a 7th player
	still gets in, they are politely sent back to find another server.
]]

local PlotService = {}
local owners: { [number]: Player } = {}
local playerPlot: { [Player]: number } = {}
local S

function PlotService:Init(services)
	S = services
end

function PlotService:Assign(player: Player): number?
	if playerPlot[player] then
		return playerPlot[player]
	end
	for i = 1, S.WorldService.PLOT_COUNT do
		if not owners[i] then
			owners[i] = player
			playerPlot[player] = i
			local plot = S.WorldService:GetPlot(i)
			plot:SetAttribute("OwnerUserId", player.UserId)
			local sign = plot:FindFirstChild("Sign")
			local label = sign and sign:FindFirstChild("OwnerLabel")
			if label then
				local bb: any = label
				bb.Text.Text = player.DisplayName .. "'s Reef"
			end
			return i
		end
	end
	return nil
end

function PlotService:Release(player: Player)
	local i = playerPlot[player]
	if not i then
		return
	end
	playerPlot[player] = nil
	owners[i] = nil
	local plot = S.WorldService:GetPlot(i)
	plot:SetAttribute("OwnerUserId", nil)
	plot.Buddies:ClearAllChildren()
	plot.Pearls:ClearAllChildren()
	local sign = plot:FindFirstChild("Sign")
	local label = sign and sign:FindFirstChild("OwnerLabel")
	if label then
		local bb: any = label
		bb.Text.Text = "Empty plot"
	end
end

function PlotService:GetIndex(player: Player): number?
	return playerPlot[player]
end

function PlotService:GetPlot(player: Player): Model?
	local i = playerPlot[player]
	return i and S.WorldService:GetPlot(i) or nil
end

-- Stand on your plot, facing the hub.
function PlotService:SpawnPoint(player: Player): CFrame?
	local plot = self:GetPlot(player)
	if not plot then
		return nil
	end
	local base = plot.Base :: BasePart
	local pos = base.Position + Vector3.new(0, base.Size.Y / 2 + 3, (base.Position.Z < 0) and 18 or -18)
	return CFrame.lookAt(pos, Vector3.new(0, pos.Y, 0))
end

function PlotService:TeleportHome(player: Player)
	local char = player.Character
	local cf = self:SpawnPoint(player)
	if char and char.Parent and cf then
		char:PivotTo(cf)
	end
end

-- Called by SessionService once the plot is assigned.
function PlotService:HookPlayer(player: Player)
	player.CharacterAdded:Connect(function()
		task.defer(self.TeleportHome, self, player)
	end)
	self:TeleportHome(player)
end


return PlotService
