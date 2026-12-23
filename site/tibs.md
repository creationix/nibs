---
description: Tibs is the text form of Nibs, a superset of JSON.
---

# Tibs, the text form

Any JSON document is a Tibs document. Tibs adds what Nibs can hold and JSON can't, so a Nibs file can be written as text, edited, and turned back into the same structure.

```tibs
{
  "name": "Nibs",
  7: "keys can be any value",
  "bytes": <deadbeef>,
  "limits": [-9223372036854775808, 9223372036854775807],
  "floats": [3.14, inf, -inf, nan],
  "indexed list": [#1, 2, 3],
  "indexed map": {#"a": 1, "b": 2},
}
```

## What it adds to JSON

| Syntax | Meaning |
| --- | --- |
| `<dead beef>` | Bytes in hex. Spaces are allowed. |
| `{1: 2, true: 3}` | Keys of any type |
| `9007199254740993` | Whole numbers to 64 bits, kept exactly |
| `inf`, `-inf`, `nan` | The floats JSON leaves out |
| `[#1, 2]` | A list stored with an index, a Nibs `Array`, for lookups in constant time |
| `{#"a": 1}` | A map stored with an index, a Nibs `Trie` |
| `(value, a, b)` | A scope: a value, then the values its references point to |
| `&0` | A reference to the first of those |
| `[1, 2,]` | A trailing comma |

## References

Values that repeat can be stored once. This document says `"color"` and `"apple"` twice:

```tibs
[{"color": "red", "fruit": "apple"}, {"color": "green", "fruit": "apple"}]
```

With a scope, each is written once and pointed to by its position, counted from zero:

```tibs
([{&0: "red", &1: &2}, {&0: "green", &1: &2}], "color", "fruit", "apple")
```

Reading either gives the same value. The [converter](/convert) finds the repeats for you.
