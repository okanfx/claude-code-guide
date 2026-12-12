--[[
	RemoteEvent names. Server creates them in ReplicatedStorage.Remotes.
	Client -> server remotes carry INTENT ONLY ("I want to merge tier 2").
	The server re-checks everything; no client number is ever trusted.
]]
return {
	-- client -> server
	Merge = "Merge", -- (tierId: number)  0 = merge everything possible
	Rebirth = "Rebirth", -- ()
	RedeemCode = "RedeemCode", -- (code: string)
	BuyItem = "BuyItem", -- (kind: "Pass"|"Product"|"Skin", key: string)
	EquipSkin = "EquipSkin", -- (skinKey: string)  "" = no skin
	RequestState = "RequestState", -- ()

	-- server -> client
	State = "State", -- (snapshot table)
	Notify = "Notify", -- (text: string, kind: string?)
	Hatch = "Hatch", -- (tierId: number, skinKey: string, kind: "hatch"|"merge")
}
