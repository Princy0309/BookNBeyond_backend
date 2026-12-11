-- KEYS[1] = current window key
-- KEYS[2] = previous window key
-- ARGV[1] = window size in milliseconds
-- ARGV[2] = max allowed requests per window
-- ARGV[3] = elapsed milliseconds into the current window

local currentKey = KEYS[1]
local previousKey = KEYS[2]
local windowMs = tonumber(ARGV[1])
local max = tonumber(ARGV[2])
local elapsedInCurrent = tonumber(ARGV[3])

local currentCount = tonumber(redis.call("GET", currentKey)) or 0
local previousCount = tonumber(redis.call("GET", previousKey)) or 0

local elapsedFraction = elapsedInCurrent / windowMs
local weightedCount = (previousCount * (1 - elapsedFraction)) + currentCount

if (weightedCount + 1) > max then
  local retryAfterMs = windowMs - elapsedInCurrent
  if previousCount > 0 and currentCount < max then
    local neededFraction = 1 - ((max - 1 - currentCount) / previousCount)
    local waitUntilMs = math.ceil(neededFraction * windowMs)
    if waitUntilMs > elapsedInCurrent then
      retryAfterMs = waitUntilMs - elapsedInCurrent
    end
  end
  return {0, 0, retryAfterMs}
end

local newCount = redis.call("INCR", currentKey)
if newCount == 1 then
  redis.call("PEXPIRE", currentKey, windowMs * 2)
end

local remaining = math.max(0, math.floor(max - (weightedCount + 1)))
return {1, remaining, 0}