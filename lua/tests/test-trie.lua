local Utils = require 'test-utils'
local NibLib = require 'nib-lib'

local HamtIndex = require 'hamt-index'

local y = 1
collectgarbage("collect")
while y < 100000 do
    collectgarbage("collect")
    local size = math.floor(y + 0.5)
    y = y * 1.7782794100389228
    local sample = {}
    for i = 1, size do
        sample[NibLib.strToBuf('n' .. tostring(i))] = i
        -- sample[buf('x' .. tostring(i))] = i * 10
    end
    local count, width, index = HamtIndex.encode(sample)
    print(string.format("data-size=%d width=%d count=%d size=%d overhead=%.2f",
        size, width, count, width * count, width * count / size
    ))
    for k, v in pairs(sample) do
        local read = Utils.fromMemory(index)
        local o = HamtIndex.walk(read, 0, count, width, k)
        if tonumber(o) ~= tonumber(v) then
            p(k, v, o)
            Utils.hex_dump(index)
            error "Mismatch"
        end
    end
end

-- Without the JIT, which hid this: every slot of a node is written and found,
-- 31 in indexes of 4 byte pointers, and those above it in ones of 8 bytes.
jit.off()
jit.flush()
for _, base in ipairs { 0, 2 ^ 32 } do
    local sample = {}
    for i = 1, 10000 do
        sample[NibLib.strToBuf('n' .. tostring(i))] = base + i * 10
    end
    local count, width, index = HamtIndex.encode(sample)
    assert(width == (base == 0 and 4 or 8))
    local read = Utils.fromMemory(index)
    for k, v in pairs(sample) do
        local target = HamtIndex.walk(read, 0, count, width, k)
        assert(target and tonumber(target) == v, "entry not found")
    end
end
jit.on()
