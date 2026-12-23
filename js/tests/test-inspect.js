import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import * as Nibs from '../index.js'
import { inspect, print, rows, hex } from '../inspect.js'

const fixtures = Nibs.fromTibs(readFileSync(new URL('../../fixtures/encoder-fixtures.tibs', import.meta.url), 'utf8'))

// Tibs written from each fixture's bytes encodes to the same bytes again
let count = 0
for (const [group, list] of Object.entries(fixtures)) {
    for (let i = 0; i < list.length; i += 2) {
        const bytes = list[i + 1]
        const root = inspect(bytes)
        for (const width of [0, 80]) {
            const again = Nibs.encode(Nibs.fromTibs(print(root, { width })))
            assert.equal(hex(again), hex(bytes), `${group} ${print(root)}`)
        }
        // The listing covers every byte once, in order
        let offset = 0
        for (const row of rows(root)) {
            assert.equal(row.start, offset)
            offset = row.end
        }
        assert.equal(offset, bytes.length)
        count++
    }
}
assert.ok(count > 50)

const at = tibs => inspect(Nibs.encode(Nibs.fromTibs(tibs)))
const refs = at('([{&0:"red",1:<beef>,true:nan},&1],"color",[#1,2])')
assert.equal(print(refs, { width: 0 }), '([{&0:"red",1:<beef>,true:nan},&1],"color",[#1,2])')
assert.equal(print(refs, { width: 0, resolve: true }), '[{"color":"red",1:<beef>,true:nan},[1,2]]')
assert.equal(print(refs, { width: 0, format: 'json' }), '[{"color":"red","1":"beef","true":null},[1,2]]')

// What's damaged says where, and never hangs
const bad = text => () => print(inspect(Nibs.fromTibs(`<${text}>`)), { resolve: true })
assert.throws(bad(''), /end of data/)
assert.throws(bad('0000'), /extra bytes/)
assert.throws(bad('95 41'), /only 1 are left/)
assert.throws(bad('40'), /Reserved type/)
assert.throws(bad('c1 00'), /no value/)
assert.throws(bad('33'), /points to nothing/)
assert.throws(bad('f4 30 11 00 30'), /contains itself/)
assert.throws(() => inspect(new Uint8Array(5000).fill(0xbf)))
