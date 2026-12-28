declare module "nibs" {
    // Convert a JS object to a nibs binary
    export function encode(val: any): Uint8Array
    // Decode nibs binary to a JS object (with lazy reads)
    // With maps, a map whose keys aren't all strings is decoded to a Map
    export function decode(buf: Uint8Array, options?: { maps?: boolean }): any
    // Read the value at a path without decoding the containers on the way,
    // using the document's indexes. Returns undefined if there's nothing there.
    export function get(buf: Uint8Array, path: any[], options?: { maps?: boolean }): any
    // Look for refs in the object and replace them with nibs refs.
    // Also mark large array/objects to use indexes
    // Returns a new object with the refs and indexes
    // If indexLimit and refs are omitted, automatic values will be provided.
    export function optimize(doc: any, indexLimit?: number, refs?: Map<any, number>): any
    // Convert Objects back to maps and assume integers are integers and boolean is boolean.
    export function toMap(obj: object): Map<any, any>
    // Parse a JSON or Tibs string with optional filename for error messages
    // With whole, anything after the value is an error instead of being ignored
    export function fromTibs(tibs: string, filename?: string, whole?: boolean): any
    // Encode a JS value to a Tibs string
    export function toTibs(val: any): string
    export function xxh64(input: string | Buffer, seed?: bigint | null | undefined): bigint
}
