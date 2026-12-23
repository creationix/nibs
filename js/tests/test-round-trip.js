import assert from 'node:assert'
import * as Nibs from '../index.js'

const roundTrip = tibs => Nibs.toTibs(Nibs.decode(Nibs.encode(Nibs.fromTibs(tibs))))

// A value after bytes is found: bytes have a length to skip
assert.equal(roundTrip('[<dead>,1]'), '[<dead>,1]')
assert.equal(roundTrip('{"a":<dead>,"b":1}'), '{"a":<dead>,"b":1}')

// Refs of more than one digit
assert.equal(Nibs.toTibs(Nibs.fromTibs('[&12,1]')), '[&12,1]')
assert.throws(() => Nibs.fromTibs('[&,1]'), SyntaxError)

// Indexes with pointers wider than a byte hold a count of entries, not of bytes
const numbers = Array.from({ length: 500 }, (_, i) => i * 7)
const indexed = Nibs.encode(Nibs.optimize(numbers, 12, new Map()))
assert.deepEqual([...Nibs.decode(indexed)], numbers)

const words = Array.from({ length: 200 }, (_, i) => `some string number ${i}`)
const repeated = [...words, ...words, ...words]
assert.deepEqual([...Nibs.decode(Nibs.encode(Nibs.optimize(repeated)))], repeated)

// Integers past 64 bits aren't silently wrapped
assert.throws(() => Nibs.encode(2n ** 63n), RangeError)
assert.equal(Nibs.decode(Nibs.encode(-(2n ** 63n))), -(2n ** 63n))
assert.equal(Nibs.decode(Nibs.encode(1e20)), 1e20)
assert.equal(Nibs.decode(Nibs.encode(-Infinity)), -Infinity)

// Optimizing leaves bytes as bytes
assert.equal(Nibs.toTibs(Nibs.optimize(Nibs.fromTibs('[<deadbeef>,1]'))), '[<deadbeef>,1]')

// A whole text holds one value
assert.equal(Nibs.fromTibs(' 1 \n', 'a', true), 1)
assert.equal(Nibs.fromTibs('1 2'), 1)
assert.throws(() => Nibs.fromTibs('1 2', 'a', true), /"2" at a:1:3/)
