// The converter. Everything happens in the page: no document leaves it.
import { encode, fromTibs, optimize } from '/lib/index.js'
import { hex, inspect, print } from '/lib/inspect.js'
import { showListing } from '/listing.js'
import { editable, tibs } from '/highlight.js'

const $ = id => document.getElementById(id)
const input = $('input')
const status = $('status')
const MAX_FILE = 20_000_000
const MAX_HEX = 100_000   // Bytes of an opened file that are put in the box as hex
const MAX_LINK = 8_000    // Characters of a link
const MAX_SHOWN = 1_000_000
const STORE = 'nibs-converter'
const EXAMPLE = `[
  { "color": "red", "fruits": ["apple", "strawberry"], "id": "c0ffee" },
  { "color": "green", "fruits": ["apple"], "id": "decade" },
  { "color": "yellow", "fruits": ["apple", "banana"], "id": "facade" }
]`

/** A binary file too large to edit as hex, while it's the input. @type {{name:string,bytes:Uint8Array}|null} */
let opened = null
let name = 'document'
/** @type {{bytes:Uint8Array,root:import('/lib/inspect.js').Node}|null} */
let result = null

const kind = () => document.querySelector('[name=kind]:checked').value
const repaint = editable(input, () => kind() === 'bytes')
const view = () => document.querySelector('[name=view]:checked').value
const setRadio = (group, value) => {
  const radio = document.querySelector(`[name=${group}][value="${CSS.escape(value)}"]`)
  if (radio) radio.checked = true
}

function toBase64(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}
const fromBase64 = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

function readBytes(text) {
  const compact = text.replace(/\s+/g, '').replace(/^<|>$/g, '')
  if (!compact) throw new Error('Paste hex or Base64, or open a file')
  if (/^[0-9a-f]+$/i.test(compact) && compact.length % 2 === 0) {
    return Uint8Array.from(compact.match(/../g), byte => parseInt(byte, 16))
  }
  if (!/^[\w+/-]+=*$/.test(compact)) throw new Error("That isn't hex or Base64")
  try { return fromBase64(compact) } catch { throw new Error("That isn't whole hex or Base64") }
}

/** Whether a document was written with refs or indexes of its own, which optimizing would lose. */
function hasOwnLayout(root) {
  const nodes = [root]
  for (let node; (node = nodes.pop());) {
    if (node.index || node.type === 'Ref') return true
    if (node.children) for (const child of node.children) nodes.push(child)
  }
  return false
}

function convert() {
  if (opened) return opened.bytes
  if (kind() === 'bytes') return readBytes(input.value)
  if (!input.value.trim()) throw new Error('Type or paste JSON or Tibs, or open a file')
  const value = fromTibs(input.value, 'input', true)
  const plain = encode(value)
  const own = hasOwnLayout(inspect(plain))
  $('kept').hidden = !own
  const refs = $('refs').checked
  const indexes = $('indexes').checked
  if (own || !(refs || indexes)) return plain
  const limit = indexes ? Math.max(1, Number($('limit').value) || 12) : Infinity
  return encode(optimize(value, limit, refs ? undefined : new Map()))
}

function update() {
  repaint()
  $('options').hidden = kind() === 'bytes'
  $('kept').hidden = true
  try {
    const bytes = convert()
    result = { bytes, root: inspect(bytes) }
  } catch (error) {
    result = null
    status.textContent = error instanceof RangeError && /stack/i.test(error.message) ? 'This document is too large to convert here' : error.message
    status.classList.add('error')
  }
  if (result) {
    status.classList.remove('error')
    status.textContent = sizes(result)
  }
  show()
  remember()
}

function sizes({ bytes, root }) {
  const count = n => `${n.toLocaleString()} byte${n === 1 ? '' : 's'}`
  try {
    const json = new TextEncoder().encode(print(root, { format: 'json', width: 0 })).length
    return `${count(bytes.length)} as Nibs, ${count(json)} as compact JSON (${Math.round(bytes.length / json * 100)}%)`
  } catch {
    return `${count(bytes.length)} as Nibs`
  }
}

function text(format) {
  const { bytes, root } = result
  switch (format) {
    case 'listing':
    case 'hex': return hex(bytes)
    case 'base64': return toBase64(bytes)
    case 'json': return print(root, { format: 'json' })
  }
  return print(root, { resolve: $('resolve').checked })
}

function show() {
  const format = view()
  const listing = format === 'listing'
  $('result').hidden = !result
  $('listing').hidden = !listing
  $('output').hidden = listing
  $('more').hidden = true
  $('resolve-row').hidden = format !== 'tibs'
  $('lossy').hidden = format !== 'json'
  for (const id of ['copy', 'save', 'share']) $(id).disabled = !result
  if (!result) return
  if (listing) return showListing($('listing'), $('more'), result.bytes, result.root)
  try {
    const whole = text(format)
    const shown = whole.length > MAX_SHOWN ? `${whole.slice(0, MAX_SHOWN)}\n… Copy to get the rest` : whole
    if (format === 'tibs' || format === 'json') $('output').innerHTML = tibs(shown)
    else $('output').textContent = shown
  } catch (error) {
    $('output').textContent = error.message
  }
}

// What's in the box outlives a reload, as when the site is updated
const state = () => ({
  kind: kind(), view: view(), input: input.value,
  refs: $('refs').checked, indexes: $('indexes').checked, limit: $('limit').value,
})
function remember() {
  try {
    if (opened) sessionStorage.removeItem(STORE)
    else sessionStorage.setItem(STORE, JSON.stringify(state()))
  } catch {}
}
function restore(saved) {
  setRadio('kind', String(saved.kind))
  setRadio('view', String(saved.view))
  input.value = String(saved.input ?? '')
  $('refs').checked = Boolean(saved.refs)
  $('indexes').checked = Boolean(saved.indexes)
  if (Number(saved.limit) >= 1) $('limit').value = saved.limit
}

/** A link holds the document after its #, which browsers don't send to the server. */
function fromLink() {
  if (!location.hash.startsWith('#d=')) return false
  try {
    restore(JSON.parse(new TextDecoder().decode(fromBase64(location.hash.slice(3)))))
    history.replaceState(null, '', location.pathname)
    return true
  } catch { return false }
}

function setOpened(file) {
  opened = file
  input.readOnly = Boolean(file)
}

async function openFile(file) {
  if (!file) return
  if (file.size > MAX_FILE) {
    status.textContent = 'Files up to 20 MB can be opened here'
    status.classList.add('error')
    return
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  name = file.name.replace(/\.[^.]*$/, '') || 'document'
  let content = null
  if (!/\.nibs$/i.test(file.name)) {
    try { content = new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch {}
  }
  setOpened(null)
  setRadio('kind', content === null ? 'bytes' : 'text')
  if (content !== null) {
    input.value = content
  } else if (bytes.length <= MAX_HEX) {
    input.value = hex(bytes).replace(/(.{64})(?=.)/g, '$1\n')
  } else {
    setOpened({ name: file.name, bytes })
    input.value = `${file.name}, ${bytes.length.toLocaleString()} bytes`
  }
  update()
}

async function copy(button, value) {
  const label = button.dataset.label ??= button.textContent
  try {
    await navigator.clipboard.writeText(value)
    button.textContent = 'Copied'
  } catch {
    button.textContent = "Couldn't copy"
  }
  setTimeout(() => { button.textContent = label }, 1500)
}

let timer = 0
input.addEventListener('input', () => {
  clearTimeout(timer)
  timer = setTimeout(update, input.value.length > 100_000 ? 600 : 100)
})
for (const radio of document.querySelectorAll('[name=kind]')) {
  radio.addEventListener('change', () => {
    // Carry the document across, in the form the other side takes
    if (result) {
      try {
        const next = radio.value === 'bytes' ? hex(result.bytes).replace(/(.{64})(?=.)/g, '$1\n') : print(result.root)
        setOpened(null)
        input.value = next
      } catch {}
    } else if (opened) {
      setOpened(null)
      input.value = ''
    }
    update()
  })
}
for (const radio of document.querySelectorAll('[name=view]')) radio.addEventListener('change', () => { show(); remember() })
for (const id of ['refs', 'indexes', 'limit']) $(id).addEventListener('input', update)
$('resolve').addEventListener('change', show)
$('open').addEventListener('click', () => $('file').click())
$('file').addEventListener('change', event => { void openFile(event.target.files[0]); event.target.value = '' })
$('copy').addEventListener('click', event => {
  try { void copy(event.currentTarget, text(view())) } catch {}
})
$('share').addEventListener('click', event => {
  const data = toBase64(new TextEncoder().encode(JSON.stringify(state()))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  if (opened || data.length > MAX_LINK) {
    status.textContent = 'This document is too large for a link. Save the file instead.'
    return
  }
  void copy(event.currentTarget, `${location.origin}/convert#d=${data}`)
})
$('save').addEventListener('click', () => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([result.bytes], { type: 'application/octet-stream' }))
  link.download = `${name}.nibs`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
})

const drop = $('drop')
addEventListener('dragover', event => { event.preventDefault(); drop.classList.add('dropping') })
addEventListener('dragleave', event => { if (!event.relatedTarget) drop.classList.remove('dropping') })
addEventListener('drop', event => {
  event.preventDefault()
  drop.classList.remove('dropping')
  void openFile(event.dataTransfer.files[0])
})
addEventListener('hashchange', () => { if (fromLink()) { setOpened(null); update() } })

// A new version of the site waits while someone is typing, or has a file open
const updates = window.appUpdate
const busy = () => opened || document.activeElement === input
updates?.addEventListener('updatefound', event => { if (busy()) event.preventDefault() })
input.addEventListener('blur', () => { if (updates?.waiting && !opened) { remember(); void updates.reload() } })

if (!fromLink()) {
  let saved = null
  try { saved = JSON.parse(sessionStorage.getItem(STORE)) } catch {}
  restore(saved ?? { kind: 'text', view: 'listing', input: EXAMPLE, refs: true })
}
update()
