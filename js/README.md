# Nibs for JavaScript

This is a generic nibs serializtion implementaion for any modern JavaScript runtime.

![Unit Tests](https://github.com/creationix/nibs/actions/workflows/test-js.yaml/badge.svg)

[![npm version](https://badge.fury.io/js/nibs.svg)](https://badge.fury.io/js/nibs)

## Install

```sh
npm i nibs
```

## Usage

Nibs is packaged as an ES module.  You can import the exports individually:

```js
import { 
    encode, // JS Value -> Nibs Uint8Array
    decode, // Nibs Uint8Array -> Lazy JS Value
} from 'nibs'
```

Or you can grab the entire namespace:

```js
import * as Nibs from 'nibs'
```

Encoding turns any supported JS value into a memory buffer.

```js
const encoded = Nibs.encode({ hello: "world" })
```

Decoding turns any memory buffer into a nibs object.

```js
const decoded = decode(encoded)

// All nibs maps decode to JavaScript objects.
// It doesn't matter if you used a map or an object when encoding.
// This does mean non-string keys get stringified.
const hello = decoded.hello
```

If two keys of a map would become the same string, such as `1` and `"1"`, `decode` throws. Use the `maps` option to keep the keys' types: a map whose keys aren't all strings is then decoded to a `Map`, with its values decoded at once.

```js
const bytes = encode(new Map([[1, 'a'], ['1', 'b']]))
decode(bytes, { maps: true }) // Map { 1 => 'a', '1' => 'b' }
```

### Lazy Reading

The JS implementation of nibs takes advantage getter functions to make objects and arrays appear like normal, but only decode when properties are actually read.  It will cache the result as you traverse an object and replace the getter with the decoded value.

### Reading One Value

`decode` visits every entry of a container when it's first read. To read a few values from a large document, `get` follows a path straight through the bytes, and uses the indexes that `optimize` adds to large lists and maps. It returns `undefined` if there's nothing at the path.

```js
import { get, encode, optimize } from 'nibs'

const bytes = encode(optimize(users))
get(bytes, [1234, 'name'])
```

Keys match by type: `1` finds the number, and `"1"` the string.

### Inspecting Documents

`nibs/inspect.js` reads a document as it is laid out in bytes. It keeps what plain JavaScript values have no place for: refs, indexes, offsets, and keys that aren't strings.

```js
import { inspect, print, rows } from 'nibs/inspect.js'

const root = inspect(encoded)
print(root) // Tibs, with refs and indexes as they are
print(root, { format: 'json' }) // JSON, with refs resolved
for (const row of rows(root)) console.log(row.start, row.label, row.text)
```
