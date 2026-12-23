// Syntax highlighting for the site's code: Tibs and JSON, the spec's annotated
// bytes, and a little C and JavaScript. It colours the tokens of the text already
// in each block, so a page without JavaScript shows the same code, uncoloured.

const MAX = 200_000 // Characters past which text is left plain, to stay quick

const escapeHtml = text => text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const span = (cls, text) => `<span class="${cls}">${escapeHtml(text)}</span>`

/** Wraps each match in the class of the group that matched, by the group's name. */
function paint(source, pattern) {
  let html = ''
  let at = 0
  for (const match of source.matchAll(pattern)) {
    html += escapeHtml(source.slice(at, match.index))
    at = match.index + match[0].length
    const [name, text] = Object.entries(match.groups).find(([, value]) => value !== undefined)
    html += span(name, text)
  }
  return html + escapeHtml(source.slice(at))
}

const COMMENT = String.raw`(?<comment>\/\/[^\n]*|\/\*[\s\S]*?\*\/)`
const NUMBER = String.raw`(?<number>(?:(?<!\w)-)?\b(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b|-?\binf\b|\bnan\b)`

const TIBS = new RegExp([
  COMMENT,
  String.raw`(?<key>"(?:[^"\\\n]|\\.)*"(?=\s*:))`,
  String.raw`(?<string>"(?:[^"\\\n]|\\.)*")`,
  String.raw`(?<bytes><[0-9a-fA-F\s]*>)`,
  String.raw`(?<ref>&\d+)`,
  String.raw`(?<mark>(?<=[[{])#)`,
  NUMBER,
  String.raw`(?<simple>\b(?:true|false|null)\b)`,
].join('|'), 'g')

const CODE = new RegExp([
  COMMENT,
  String.raw`(?<string>"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')`,
  NUMBER,
  String.raw`(?<simple>\b(?:import|from|const|return|enum|void|double|u?int64_t)\b)`,
].join('|'), 'g')

export const tibs = source => (source.length > MAX ? escapeHtml(source) : paint(source, TIBS))

/** The spec's listings: bytes, an arrow and what they are; a line of only an arrow gives the value. */
function listing(source) {
  return source.split('\n').map(line => {
    const at = line.indexOf('-->')
    if (at < 0) return escapeHtml(line)
    const bytes = line.slice(0, at)
    const said = line.slice(at + 3)
    return span('hex', bytes) + span('comment', '-->') + tibs(said)
  }).join('\n')
}

const LANGUAGES = {
  tibs, json: tibs, lua: listing,
  js: source => (/^import|^const /m.test(source) ? paint(source, CODE) : tibs(source)),
  c: source => paint(source, CODE),
  'c++': source => paint(source, CODE),
}

export function highlight(root = document) {
  for (const code of root.querySelectorAll('pre > code[class*="language-"]')) {
    const language = LANGUAGES[code.className.match(/language-(\S+)/)[1]]
    if (language) code.innerHTML = language(code.textContent)
  }
}

/**
 * Colours a textarea as it's typed in: its own text is transparent, over a <pre>
 * of the same shape. Returns a function to call after setting its value.
 * @param {HTMLTextAreaElement} area
 * @param {() => boolean} [plain] whether what's in it isn't Tibs
 */
export function editable(area, plain = () => false) {
  const box = document.createElement('div')
  box.className = 'editor'
  const pre = document.createElement('pre')
  pre.setAttribute('aria-hidden', 'true')
  area.replaceWith(box)
  box.append(pre, area)
  const scroll = () => { pre.scrollTop = area.scrollTop; pre.scrollLeft = area.scrollLeft }
  const repaint = () => {
    // A final newline keeps the <pre> as tall as the textarea when the text ends with one
    if (plain()) pre.textContent = `${area.value}\n`
    else pre.innerHTML = tibs(`${area.value}\n`)
    scroll()
  }
  area.addEventListener('input', repaint)
  area.addEventListener('scroll', scroll)
  repaint()
  return repaint
}

highlight()
