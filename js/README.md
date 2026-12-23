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
// It doesn't matter of you used a map or an object when encoding.
// This does mean non-string keys get stringified.
const hello = decoded.hello
```

### Lazy Reading

The JS implementation of nibs takes advantage getter functions to make objects and arrays appear like normal, but only decode when properties are actually read.  It will cache the result as you traverse an object and replace the getter with the decoded value.

### Inspecting Documents

`nibs/inspect.js` reads a document as it is laid out in bytes. It keeps what plain JavaScript values have no place for: refs, indexes, offsets, and keys that aren't strings.

```js
import { inspect, print, rows } from 'nibs/inspect.js'

const root = inspect(encoded)
print(root) // Tibs, with refs and indexes as they are
print(root, { format: 'json' }) // JSON, with refs resolved
for (const row of rows(root)) console.log(row.start, row.label, row.text)
```
