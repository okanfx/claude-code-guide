--[[
	PROMO CODES — server-only (lives in ServerScriptService, so players can't
	read the list).

	ADD A CODE = ADD ONE LINE:
	    CODENAME = { source = "where you posted it", active = true },

	* Codes are case-insensitive: players can type axo, Axo or AXO.
	* `source` is what shows up in analytics, so you can tell which TikTok
	  (or Discord post, YouTube short...) sent a player. Make it unique per post.
	* Set `active = false` to switch a code off without deleting its history.
	* Every code grants CONFIG.Codes.Reward (500 Coins + 1 free Rare Egg) once
	  per player.
]]

return {
	AXO = { source = "tiktok_script_1_bottom_of_the_reef", active = true },
	BUBBLE = { source = "tiktok_script_2_bubble_burst", active = true },
	SECRET = { source = "tiktok_script_3_one_in_a_thousand", active = true },
}
