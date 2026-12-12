-- Format: short, kid-readable numbers (1.2K, 3.4M) and m:ss timers.
local Format = {}

local SUFFIXES = { "", "K", "M", "B", "T", "Qa", "Qi" }

function Format.short(n: number): string
	n = math.floor(n)
	if math.abs(n) < 1000 then
		return tostring(n)
	end
	local i = 1
	local v = n
	while math.abs(v) >= 1000 and i < #SUFFIXES do
		v /= 1000
		i += 1
	end
	if math.abs(v) >= 100 then
		return string.format("%d%s", math.floor(v), SUFFIXES[i])
	end
	return (string.format("%.1f", math.floor(v * 10) / 10):gsub("%.0$", "")) .. SUFFIXES[i]
end

function Format.time(seconds: number): string
	seconds = math.max(0, math.floor(seconds))
	return string.format("%d:%02d", seconds // 60, seconds % 60)
end

return Format
