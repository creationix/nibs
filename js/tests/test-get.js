import assert from 'node:assert/strict'
import * as Nibs from '../index.js'
import { isIndexed } from '../symbols.js'

const { decode, encode, get, optimize } = Nibs
const indexed = value => Object.defineProperty(value, isIndexed, { value: true })

// Every key and item is found, and nothing else is, through indexes of each
// pointer width, and with none
for (const size of [0, 1, 12, 100, 3000]) {
    const map = new Map(Array.from({ length: size }, (_, i) => [`n${i}`, i]))
    const list = Array.from({ length: size }, (_, i) => `item ${i}`)
    for (const limit of [1, Infinity]) {
        const maps = encode(optimize(map, limit, new Map()))
        const lists = encode(optimize(list, limit, new Map()))
        for (let i = 0; i < size; i += limit === 1 ? 1 : 1 + size / 50 | 0) {
            assert.equal(get(maps, [`n${i}`]), i)
            assert.equal(get(lists, [i]), `item ${i}`)
        }
        for (let i = size; i < size + 50; i++) assert.equal(get(maps, [`n${i}`]), undefined)
        for (const i of [-1, 0.5, size, '0', 'length', null]) assert.equal(get(lists, [i]), undefined)
    }
}

// The widest index, of 8 bytes, as another encoder may write it
{
    const bytes = encode(indexed(new Map([['name', 1]])))
    assert.equal(Buffer.from(bytes).toString('hex'), 'ea13002080946e616d6502')
    const wide = Buffer.alloc(27)
    wide.writeBigUInt64LE(1n << 53n, 8) // the lowest 6 bits of the hash are 0x35
    wide.writeBigUInt64LE(1n << 63n, 16)
    const doc = Buffer.concat([Buffer.from([0xec, 31, 0x83]), wide.subarray(0, 24), Buffer.from('946e616d6502', 'hex')])
    assert.equal(get(doc, ['name']), 1)
    assert.equal(get(doc, ['other']), undefined)
}

// Paths go through refs, for keys, values and whole containers
const user = i => ({ name: `user ${i}`, address: { city: ['Texarkana', 'Dallas'][i % 2], street: `${i} Main` } })
const users = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`id-${i}`, user(i)]))
const shared = { some: 'shared object', deep: [1, 2, { x: 'y' }] }
const doc = { users, first: shared, second: shared }
for (const limit of [1, 12, Infinity]) {
    const bytes = encode(optimize(doc, limit))
    for (let i = 0; i < 60; i++) {
        assert.equal(get(bytes, ['users', `id-${i}`, 'address', 'city']), user(i).address.city)
        assert.equal(get(bytes, ['users', `id-${i}`, 'name']), `user ${i}`)
    }
    assert.equal(get(bytes, ['second', 'deep', 2, 'x']), 'y')
    assert.equal(get(bytes, ['users', 'id-3', 'address']).street, '3 Main')
    assert.equal(get(bytes, ['users', 'id-60']), undefined)
    assert.equal(get(bytes, ['users', 'id-3', 'name', 'length']), undefined)
    assert.deepEqual(Object.keys(get(bytes, [])), ['users', 'first', 'second'])
}

// Keys keep their types
const typed = [[1, 'a'], ['1', 'b'], [true, 'c'], ['true', 'd'], [null, 'e'], [2n ** 60n, 'f'], [1.5, 'g'],
    [new Uint8Array([1, 2]), 'h'], ['beef', 'i'], [-0, 'j'], [NaN, 'k'], [[1, 'x'], 'l']]
for (const make of [x => x, indexed]) {
    const bytes = encode(make(new Map(typed)))
    // A Map can't have -0 as a key
    for (const [key, value] of typed) assert.equal(get(bytes, [Object.is(key, -0) ? 0 : key]), value)
    assert.equal(get(bytes, [1n]), 'a')
    assert.equal(get(bytes, [2]), undefined)
    assert.throws(() => decode(bytes), /both "1" as strings/)
    const map = decode(bytes, { maps: true })
    assert(map instanceof Map && map.size === typed.length)
    assert.equal(map.get(1) + map.get('1') + map.get(true) + map.get('true'), 'abcd')
    assert.deepEqual(encode(map), bytes)
}

// Without a clash, the option decides
const numbers = encode({ list: [new Map([[1, 'a'], [2, 'b']])], plain: { a: 1 } })
assert.equal(decode(numbers).list[0][2], 'b')
assert.equal(decode(numbers, { maps: true }).list[0].get(2), 'b')
assert.equal(decode(numbers, { maps: true }).plain.a, 1)
assert(get(numbers, ['list', 0], { maps: true }) instanceof Map)
const inScope = encode(optimize([['long string', new Map([[1, 'long string']])]]))
assert.equal(decode(inScope, { maps: true })[0][1].get(1), 'long string')

// Clashes are found in either order, and the same key twice isn't one
assert.throws(() => decode(encode(new Map([['1', 'b'], [1, 'a']]))), /both "1"/)
assert.equal(decode(Buffer.from('c402040206', 'hex'))[1], 3)
assert.equal(get(Buffer.from('c402040206', 'hex'), [1]), 3)

// The sign of zero is kept
assert(Object.is(decode(encode([-0]))[0], -0))
assert.equal(encode(0).length, 1)

// Damaged documents end in an error, or a wrong answer, but always end
const whole = encode(optimize(doc, 1))
for (let i = 0; i < whole.length; i += 3) {
    for (const byte of [0, 0x30, 0xff, whole[i] ^ 0x10]) {
        const bytes = whole.slice()
        bytes[i] = byte
        try { get(bytes, ['users', 'id-3', 'address', 'city']) } catch {}
    }
}
assert.throws(() => get(Buffer.from('30', 'hex'), ['a']), /outside of scope/)
assert.throws(() => decode(Buffer.from('30', 'hex')), /outside of scope/)
assert.throws(() => get(Buffer.from('f430110030', 'hex'), ['a']), /points to itself/)
