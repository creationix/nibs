import { hex, rows } from '/lib/inspect.js'

const PAGE = 1000
const MAX_BYTES = 8
const MAX_TEXT = 160

function cell(row, className, text) {
  const td = row.insertCell()
  td.className = className
  td.textContent = text
  return td
}

/** Fills a table with a document's annotated bytes, a page of rows at a time. */
export function showListing(table, more, bytes, root) {
  const source = rows(root)
  const body = document.createElement('tbody')
  let next = source.next()
  const page = () => {
    for (let i = 0; i < PAGE && !next.done; i++, next = source.next()) {
      const { depth, start, end, type, label, text } = next.value
      const row = body.insertRow()
      row.dataset.type = type
      cell(row, 'at', start.toString(16).padStart(4, '0'))
      const shown = hex(bytes.subarray(start, Math.min(end, start + MAX_BYTES))).replace(/..(?!$)/g, '$& ')
      cell(row, 'hex', end - start > MAX_BYTES ? `${shown} …` : shown)
      cell(row, 'label', label).style.setProperty('--depth', Math.min(depth, 24))
      cell(row, 'text', text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text)
    }
    if (more) more.hidden = next.done
  }
  if (more) more.onclick = page
  page()
  table.replaceChildren(body)
}
