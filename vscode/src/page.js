import { hex, rows } from '../../js/inspect.js'

const MAX_ROWS = 5000
const MAX_BYTES = 16
const MAX_TEXT = 200

const escape = text => String(text).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
const clip = (text, length) => (text.length > length ? `${text.slice(0, length)}…` : text)

const COLORS = {
    ZigZag: 'orange', Float: 'orange', Simple: 'purple', Ref: 'red',
    Bytes: 'yellow', Utf8: 'green', HexString: 'green',
}

const row = (bytes, { depth, start, end, type, label, text }) => {
    const shown = hex(bytes.subarray(start, Math.min(end, start + MAX_BYTES))).replace(/..(?!$)/g, '$& ')
    const color = COLORS[type] ? ` style="color:var(--vscode-charts-${COLORS[type]})"` : ''
    return `<tr><td class="at">${start.toString(16).padStart(6, '0')}</td>`
        + `<td class="hex">${shown}${end - start > MAX_BYTES ? ' …' : ''}</td>`
        + `<td style="padding-left:${Math.min(depth, 40) * 1.2 + 1}em">${escape(label)}</td>`
        + `<td${color}>${escape(clip(text, MAX_TEXT))}</td></tr>`
}

/** The inspector's page: no scripts, and nothing loaded from anywhere. */
export function page({ bytes, root, error, edit }) {
    let body
    if (error) {
        body = `<p class="error">This isn't a whole Nibs document. ${escape(error.message)}</p>`
    } else {
        const lines = []
        let more = false
        for (const entry of rows(root)) {
            if (lines.length === MAX_ROWS) { more = true; break }
            lines.push(row(bytes, entry))
        }
        body = `<p>${bytes.length.toLocaleString('en')} bytes · <a href="${escape(edit)}">Edit as Tibs</a></p>`
            + `<table>${lines.join('')}</table>`
            + (more ? `<p>The first ${MAX_ROWS.toLocaleString('en')} rows are shown.</p>` : '')
    }
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Nibs</title><style>
table { border-collapse: collapse; font: var(--vscode-editor-font-size) var(--vscode-editor-font-family); }
td { padding: 1px 1.5em 1px 0; vertical-align: top; white-space: pre; }
td:last-child { white-space: pre-wrap; overflow-wrap: anywhere; }
.at { color: var(--vscode-editorLineNumber-foreground); }
.hex { color: var(--vscode-descriptionForeground); }
.error { color: var(--vscode-errorForeground); }
</style></head><body>${body}</body></html>`
}
