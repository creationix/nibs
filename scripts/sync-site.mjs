// Copies what the site shares with the rest of the repository into site/, the
// only folder that's served: the JavaScript library, and the README's
// specification. Run it after changing either; --check fails if it's needed.
import { readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')

const files = {}
for (const name of ['index.js', 'inspect.js', 'nibs.js', 'symbols.js', 'tibs.js', 'xxhash64.js']) {
    files[`site/lib/${name}`] = read(`js/${name}`)
}

const readme = read('README.md')
const heading = '## Binary Nibs Format Specification\n'
if (!readme.includes(heading)) throw new Error(`README.md has no "${heading.trim()}"`)
files['site/spec.md'] = `---
description: How each nibs value is laid out in bytes.
---

# Nibs format specification

<!-- Made from README.md by scripts/sync-site.mjs: change it there. -->
${readme.slice(readme.indexOf(heading) + heading.length)}`

let stale = false
for (const [path, content] of Object.entries(files)) {
    let current
    try { current = read(path) } catch {}
    if (current === content) continue
    if (process.argv.includes('--check')) {
        console.error(`${path} is out of date: run node scripts/sync-site.mjs`)
        stale = true
    } else {
        writeFileSync(new URL(path, root), content)
        console.log(`wrote ${path}`)
    }
}
if (stale) process.exit(1)
