# Changelog

## 2.5.0

- New `get(bytes, path)` reads one value, using the document's indexes. `decode` visits every entry of each container it reads, indexed or not (#15).
- `decode` throws when two keys of a map would become the same string, such as `1` and `"1"`. One of them was dropped without an error (#16).
- `decode(bytes, { maps: true })` decodes a map whose keys aren't all strings to a `Map`, with its keys as they were.
- `-0` comes back as `-0`, instead of `0`. It's stored as a float.

## 2.4.2

- Indexed maps of more than 32 KB can be encoded. They threw "There was no winner".

## 2.4.1

Everything since 2.3.0: 2.4.0 was tagged, but never published to npm.

- Arrays and ref scopes with more than 256 bytes of items are written with the right index, as the Lua version writes them. Those written by 2.3.0 and before had a wrong one: encode them again, as this version doesn't read them.
- Values after bytes in a list or map can be read.
- `optimize` leaves bytes as they are, instead of turning them into maps.
- BigInts that don't fit in 64 bits throw a `RangeError`, instead of wrapping. Whole numbers that large are stored as floats.
- Tibs refs can have more than one digit.
- `fromTibs` takes a third argument, `whole`, to reject text after the value.
- `nibs/inspect.js` reads a document with its refs, indexes and byte offsets, and writes it as Tibs, JSON or an annotated listing.
- The library loads in browsers: it no longer imports `node:util`.
