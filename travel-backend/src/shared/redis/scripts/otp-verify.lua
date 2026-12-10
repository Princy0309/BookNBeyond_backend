local key = KEYS[1]
local expectedHash = ARGV[1]
local maxAttempts = tonumber(ARGV[2])

local data = redis.call("GET", key)
if not data then
  return -1
end

local decoded = cjson.decode(data)
local attempts = tonumber(decoded.attempts or 0)

if attempts >= maxAttempts then
  redis.call("DEL", key)
  return -2
end

if decoded.otpHash == expectedHash then
  redis.call("DEL", key)
  return 1
end

decoded.attempts = attempts + 1
local ttl = redis.call("TTL", key)
if ttl > 0 then
  redis.call("SET", key, cjson.encode(decoded), "EX", ttl)
else
  redis.call("SET", key, cjson.encode(decoded))
end

if decoded.attempts >= maxAttempts then
  redis.call("DEL", key)
  return -2
end

return 0
