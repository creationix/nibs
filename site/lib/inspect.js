// Reads a nibs document as it is laid out in bytes. `decode` in nibs.js gives
// plain JavaScript values, which have no place for refs, indexes, byte offsets
// or keys that aren't strings. This keeps all of them, for viewers and editors.

const TYPES = {
    0: 'ZigZag', 1: 'Float', 2: 'Simple', 3: 'Ref',
    8: 'Bytes', 9: 'Utf8', 10: 'HexString', 11: 'List',
    12: 'Map', 13: 'Array', 14: 'Trie', 15: 'Scope',
}
const SIMPLE = ['false', 'true', 'null']
const MAX_DEPTH = 1000
const MAX_TEXT = 50_000_000

/**
 * @typedef {object} Node
 * @property {string} type The name of the nibs type
 * @property {number} start Offset of the first byte
 * @property {number} body Offset of the first byte after the nibs pair
 * @property {number} end Offset after the last byte
 * @property {number|bigint} big The pair's big number
 * @property {any} [value] What a value with no children holds: for a Ref, its id
 * @property {Node[]} [children] Items; keys and values in turn; or a scope's value, then its refs
 * @property {{start:number,body:number,end:number,width:number,count:number,entries:(number|bigint)[]}} [index]
 * @property {Node[]} [refs] The refs that a Ref looks its id up in
 */

/**
 * Parse a whole nibs document.
 * @param {Uint8Array} bytes
 * @returns {Node}
 */
export function inspect(bytes) {
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const root = parse(data, 0, data.byteLength, undefined, 0)
    if (root.end !== data.byteLength) {
        throw new Error(`${data.byteLength - root.end} extra bytes after the document, at offset ${root.end}`)
    }
    return root
}

function readUint(data, offset, width, limit) {
    if (offset + width > limit) throw new Error(`Unexpected end of data at offset ${offset}`)
    switch (width) {
        case 1: return data.getUint8(offset)
        case 2: return data.getUint16(offset, true)
        case 4: return data.getUint32(offset, true)
        case 8: return data.getBigUint64(offset, true)
    }
    throw new Error(`Invalid pointer width ${width} at offset ${offset}`)
}

function readPair(data, offset, limit) {
    const head = readUint(data, offset, 1, limit)
    const low = head & 15
    if (low < 12) return { small: head >> 4, big: low, body: offset + 1 }
    const width = 1 << (low - 12)
    return { small: head >> 4, big: readUint(data, offset + 1, width, limit), body: offset + 1 + width }
}

function readIndex(data, start, limit) {
    const { small: width, big, body } = readPair(data, start, limit)
    const count = Number(big)
    const end = body + width * count
    if (end > limit) throw new Error(`The index at offset ${start} runs past the end of its container`)
    const entries = []
    for (let offset = body; offset < end; offset += width) entries.push(readUint(data, offset, width, end))
    if (count === 0 && ![1, 2, 4, 8].includes(width)) throw new Error(`Invalid pointer width ${width} at offset ${start}`)
    return { start, body, end, width, count, entries }
}

/** @returns {Node} */
function parse(data, start, limit, refs, depth) {
    if (depth > MAX_DEPTH) throw new Error(`Nested too deeply at offset ${start}`)
    const { small, big, body } = readPair(data, start, limit)
    const type = TYPES[small]
    if (!type) throw new Error(`Reserved type ${small} at offset ${start}`)
    /** @type {Node} */
    const node = { type, start, body, end: body, big }
    if (small < 8) {
        switch (type) {
            case 'ZigZag': {
                const n = BigInt(big)
                node.value = (n >> 1n) ^ -(n & 1n)
                break
            }
            case 'Float': {
                const view = new DataView(new ArrayBuffer(8))
                view.setBigUint64(0, BigInt(big))
                node.value = view.getFloat64(0)
                break
            }
            case 'Simple':
                node.value = SIMPLE[Number(big)]
                if (node.value === undefined) throw new Error(`Invalid simple value ${big} at offset ${start}`)
                break
            case 'Ref':
                node.value = Number(big)
                node.refs = refs
        }
        return node
    }

    const end = node.end = body + Number(big)
    if (end > limit) throw new Error(`The ${type} at offset ${start} says it is ${big} bytes long, but only ${limit - body} are left`)
    if (small < 11) {
        const slice = new Uint8Array(data.buffer, data.byteOffset + body, end - body)
        node.value = type === 'Bytes' ? slice : type === 'Utf8' ? new TextDecoder('utf-8', { ignoreBOM: true }).decode(slice) : hex(slice)
        return node
    }

    const children = node.children = []
    let offset = body
    if (type === 'Scope') {
        const scope = []
        children.push(parse(data, body, end, scope, depth + 1))
        node.index = readIndex(data, children[0].end, end)
        offset = node.index.end
        while (offset < end) {
            const ref = parse(data, offset, end, scope, depth + 1)
            scope.push(ref)
            children.push(ref)
            offset = ref.end
        }
        return node
    }
    if (type === 'Array' || type === 'Trie') {
        node.index = readIndex(data, body, end)
        offset = node.index.end
    }
    while (offset < end) {
        const child = parse(data, offset, end, refs, depth + 1)
        children.push(child)
        offset = child.end
    }
    if ((type === 'Map' || type === 'Trie') && children.length % 2) {
        throw new Error(`The ${type} at offset ${start} has a key with no value`)
    }
    return node
}

/** @param {Uint8Array} bytes */
export function hex(bytes) {
    let out = ''
    for (const byte of bytes) out += byte.toString(16).padStart(2, '0')
    return out
}

/**
 * Write a parsed document as text.
 *
 * Tibs keeps everything the document has: refs as `&0`, scopes as `(value,refs…)`
 * and indexes as `[#…]` and `{#…}`. With `resolve`, refs are replaced by what they
 * point to and index marks are left out.
 *
 * JSON always resolves, and has no way to write some values: bytes become hex
 * strings, keys become strings, and nan and the infinities become null.
 *
 * @param {Node} root
 * @param {{format?:'tibs'|'json', resolve?:boolean, width?:number}} [options]
 *   `width` is the longest line to aim for; 0 writes everything on one.
 * @returns {string}
 */
export function print(root, { format = 'tibs', resolve = format === 'json', width = 80 } = {}) {
    const json = format === 'json'
    const colon = width ? ': ' : ':'
    const comma = width ? ', ' : ','
    // Refs being written now, to stop at one that contains itself
    const open = new Set()
    let written = 0

    function leaf(node) {
        switch (node.type) {
            case 'ZigZag': return node.value.toString()
            case 'Simple': return node.value
            case 'Float':
                if (Number.isFinite(node.value)) return Object.is(node.value, -0) ? '-0.0' : String(node.value)
                if (json) return 'null'
                return node.value > 0 ? 'inf' : node.value < 0 ? '-inf' : 'nan'
            case 'Bytes': return json ? `"${hex(node.value)}"` : `<${hex(node.value)}>`
            case 'Ref': return `&${node.value}`
        }
        return JSON.stringify(node.value)
    }

    function write(node, indent) {
        if (resolve && node.type === 'Ref') {
            const target = node.refs?.[node.value]
            if (!target) throw new Error(`The ref &${node.value} at offset ${node.start} points to nothing`)
            if (open.has(target)) throw new Error(`The ref &${node.value} at offset ${node.start} contains itself`)
            open.add(target)
            const text = write(target, indent)
            open.delete(target)
            return text
        }
        if (resolve && node.type === 'Scope') return write(node.children[0], indent)
        const text = node.children ? container(node, indent) : leaf(node)
        written += node.children ? node.children.length + 2 : text.length
        if (written > MAX_TEXT) throw new Error('The document is too large to write as text')
        return text
    }

    function container(node, indent) {
        const inner = indent + '  '
        const keyed = node.type === 'Map' || node.type === 'Trie'
        const items = []
        for (let i = 0; i < node.children.length; i++) {
            let text = write(node.children[i], inner)
            if (keyed) {
                if (json && text[0] !== '"') text = JSON.stringify(text)
                text += colon + write(node.children[++i], inner)
            }
            items.push(text)
        }
        const [left, right] = keyed ? '{}' : node.type === 'Scope' ? '()' : '[]'
        const mark = node.index && node.type !== 'Scope' && !resolve ? '#' : ''
        const line = left + mark + items.join(comma) + right
        if (!width || !items.length || (line.length + indent.length <= width && !line.includes('\n'))) return line
        return `${left}${mark}\n${inner}${items.join(`,\n${inner}`)}\n${indent}${right}`
    }

    return write(root, '')
}

/**
 * The document as an annotated listing, in the order of its bytes: a row for
 * each value or container's pair, and one for each index.
 * @param {Node} root
 * @returns {Generator<{depth:number,start:number,end:number,type:string,label:string,text:string}>}
 */
export function* rows(root, depth = 0) {
    const bits = (root.body - root.start - 1) * 8
    const label = `${root.type}${bits ? `-${bits}` : ''}(${root.type === 'Float' ? `0x${root.big.toString(16)}` : root.big})`
    if (!root.children) {
        yield { depth, start: root.start, end: root.end, type: root.type, label, text: print(root, { width: 0, resolve: false }) }
        return
    }
    yield { depth, start: root.start, end: root.body, type: root.type, label, text: '' }
    const { index } = root
    const indexRow = index && {
        depth: depth + 1, start: index.start, end: index.end, type: 'Index',
        label: `${root.type === 'Trie' ? 'TrieIndex' : 'ArrayIndex'}(width=${index.width},count=${index.count})`,
        text: root.type === 'Trie' ? `seed ${index.entries[0]}` : index.entries.join(' '),
    }
    if (indexRow && root.type !== 'Scope') yield indexRow
    for (const [i, child] of root.children.entries()) {
        if (i === 1 && root.type === 'Scope') yield indexRow
        yield* rows(child, depth + 1)
    }
    if (indexRow && root.type === 'Scope' && root.children.length === 1) yield indexRow
}
