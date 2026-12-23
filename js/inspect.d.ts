export interface Index {
    start: number
    body: number
    end: number
    width: number
    count: number
    entries: (number | bigint)[]
}
export interface Node {
    type: 'ZigZag' | 'Float' | 'Simple' | 'Ref' | 'Bytes' | 'Utf8' | 'HexString' | 'List' | 'Map' | 'Array' | 'Trie' | 'Scope'
    /** Offsets of the value's first byte, the first after its nibs pair, and the end */
    start: number
    body: number
    end: number
    big: number | bigint
    value?: any
    /** Items; keys and values in turn; or a scope's value, then its refs */
    children?: Node[]
    index?: Index
    refs?: Node[]
}
/** Parse a document as it is laid out in bytes, keeping refs, indexes and offsets */
export function inspect(bytes: Uint8Array): Node
/** Write a parsed document as Tibs, which keeps everything, or as JSON */
export function print(root: Node, options?: { format?: 'tibs' | 'json', resolve?: boolean, width?: number }): string
/** An annotated listing of a parsed document, in the order of its bytes */
export function rows(root: Node, depth?: number): Generator<{ depth: number, start: number, end: number, type: string, label: string, text: string }>
export function hex(bytes: Uint8Array): string
