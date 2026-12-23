import assert from 'node:assert'
import * as Nibs from '../index.js'
import { inspect } from '../inspect.js'

/** Look a key up in a trie's index by the format's definition, on its own arithmetic. */
function find({ entries, width }, hash) {
    const bits = BigInt(width * 8)
    const power = BigInt(Math.log2(width * 8))
    for (let at = 1; ;) {
        const segment = hash & (bits - 1n)
        hash >>= power
        const bitfield = BigInt(entries[at])
        if (!(bitfield >> segment & 1n)) return
        let skip = 0
        for (let i = 0n; i < segment; i++) skip += Number(bitfield >> i & 1n)
        at += 1 + skip
        const pointer = BigInt(entries[at])
        if (pointer >> (bits - 1n)) return Number(pointer - (1n << (bits - 1n)))
        at += 1 + Number(pointer) / width
    }
}

// Every key is found, in indexes of 1, 2 and 4 byte pointers
for (const [size, width] of [[12, 1], [100, 2], [10000, 4]]) {
    const map = new Map(Array.from({ length: size }, (_, i) => [`n${i}`, i]))
    const bytes = Nibs.encode(Nibs.optimize(map, 12, new Map()))
    const { index, children } = inspect(bytes)
    assert.equal(index.width, width)
    for (let i = 0; i < children.length; i += 2) {
        const key = children[i]
        const hash = Nibs.xxh64(bytes.subarray(key.start, key.end), BigInt(index.entries[0]))
        assert.equal(find(index, hash), key.start - index.end)
    }
    assert.equal(Nibs.decode(bytes)[`n${size - 1}`], size - 1)
}
