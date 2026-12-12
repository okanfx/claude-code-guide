--[[
	RemoteService — creates ReplicatedStorage.Remotes and wraps every
	client -> server handler with: loaded-data check, per-player rate limit,
	and pcall (a bad request can never crash a server system).
	Argument TYPE checks happen inside each handler.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RemoteNames = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("RemoteNames"))

local RemoteService = {}
local folder: Folder
local lastCall: { [Player]: { [string]: number } } = {}
local S

local MIN_INTERVAL = 0.2 -- seconds between calls of the same remote per player

function RemoteService:Init(services)
	S = services
	local existing = ReplicatedStorage:FindFirstChild("Remotes")
	if existing then
		folder = existing :: Folder
	else
		local f = Instance.new("Folder")
		f.Name = "Remotes"
		f.Parent = ReplicatedStorage
		folder = f
	end
	for _, name in RemoteNames do
		if not folder:FindFirstChild(name) then
			local r = Instance.new("RemoteEvent")
			r.Name = name
			r.Parent = folder
		end
	end
	game:GetService("Players").PlayerRemoving:Connect(function(p)
		lastCall[p] = nil
	end)
end

function RemoteService:Get(name: string): RemoteEvent
	return folder:FindFirstChild(name) :: RemoteEvent
end

-- Register a client -> server handler.
function RemoteService:On(name: string, handler: (Player, ...any) -> ())
	self:Get(name).OnServerEvent:Connect(function(player: Player, ...)
		if not S.DataService:IsLoaded(player) then
			return
		end
		local now = os.clock()
		local calls = lastCall[player]
		if not calls then
			calls = {}
			lastCall[player] = calls
		end
		if calls[name] and now - calls[name] < MIN_INTERVAL then
			return
		end
		calls[name] = now
		local ok, err = pcall(handler, player, ...)
		if not ok then
			warn("[AxoReef] remote " .. name .. " error: " .. tostring(err))
		end
	end)
end

function RemoteService:Fire(player: Player, name: string, ...)
	self:Get(name):FireClient(player, ...)
end

function RemoteService:Notify(player: Player, text: string, kind: string?)
	self:Fire(player, RemoteNames.Notify, text, kind or "info")
end

return RemoteService
