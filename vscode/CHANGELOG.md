# Changelog

## 0.1.1

- Indexed maps (`{#…}`) of more than 32 KB can be saved. They were refused with "There was no winner".

## 0.1.0

- Binary `.nibs` files open in an inspector that shows what each byte is.
- "Open as Tibs" edits a `.nibs` file as text, and saving writes the binary file.
- "Save as Nibs…" encodes a Tibs or JSON file.
- Highlighting takes the index mark in maps (`{#…}`), and scopes that hold more than one value.
- The extension's source is now in [creationix/nibs](https://github.com/creationix/nibs), under `vscode/`.

## 0.0.4

- Bytes are written in angle brackets: `<deadbeef>`.
