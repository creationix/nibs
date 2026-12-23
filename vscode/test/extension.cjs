// Runs the built extension against a small stand-in for the editor's API.
const assert = require('node:assert')
const Module = require('node:module')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')

const files = new Map()
const registered = { commands: {} }
class Uri {
    constructor(parts) { Object.assign(this, { scheme: 'file', path: '', query: '' }, parts) }
    static from(parts) { return new Uri(parts) }
    static parse(text) { const url = new URL(text); return new Uri({ scheme: url.protocol.slice(0, -1), path: decodeURIComponent(url.pathname) }) }
    static joinPath(uri) { return new Uri({ ...uri, path: uri.path.replace(/\/[^/]*$/, '') }) }
    with(parts) { return new Uri({ ...this, ...parts }) }
    toString() { return `${this.scheme}://${encodeURI(this.path)}` }
}
const watcher = { onDidChange() {}, onDidCreate() {}, dispose() {} }
const vscode = {
    Uri,
    RelativePattern: class {},
    FileChangeType: { Changed: 1 },
    FileSystemError: { NoPermissions: message => new Error(message) },
    EventEmitter: class { event = () => {}; fire() {} },
    commands: { registerCommand: (name, run) => { registered.commands[name] = run }, executeCommand: async () => {} },
    window: {
        registerCustomEditorProvider: (_, provider) => { registered.editor = provider },
        showTextDocument: async uri => { registered.shown = uri },
        showSaveDialog: async ({ defaultUri }) => defaultUri,
        showErrorMessage: message => { registered.error = message },
    },
    workspace: {
        registerFileSystemProvider: (_, provider) => { registered.files = provider },
        createFileSystemWatcher: () => watcher,
        openTextDocument: async uri => ({ getText: () => files.get(uri.path) }),
        fs: {
            readFile: async uri => files.get(uri.path),
            writeFile: async (uri, bytes) => { files.set(uri.path, bytes) },
            stat: async () => ({ type: 1, ctime: 0, mtime: 0 }),
        },
    },
}
const load = Module._load
Module._load = (name, ...rest) => (name === 'vscode' ? vscode : load(name, ...rest))
require('../dist/extension.js').activate({ subscriptions: [] })

const hex = bytes => Buffer.from(bytes).toString('hex')
const text = bytes => new TextDecoder().decode(bytes)

async function main() {
    const uri = Uri.parse('file:///my%20docs/a.nibs')
    files.set(uri.path, Buffer.from('fc0eb43331323014000102030204 0608'.replace(' ', ''), 'hex'))

    // Open as Tibs, and save it back unchanged, then changed
    await registered.commands['nibs.openAsTibs'](uri.toString())
    const tibs = registered.shown
    assert.equal(tibs.path, '/my docs/a.nibs.tibs')
    const shown = await registered.files.readFile(tibs)
    assert.equal(text(shown), '([&3, &1, &2, &0], 1, 2, 3, 4)\n')
    assert.equal((await registered.files.stat(tibs)).size, shown.length)
    const before = hex(files.get(uri.path))
    await registered.files.writeFile(tibs, shown)
    assert.equal(hex(files.get(uri.path)), before)
    await registered.files.writeFile(tibs, new TextEncoder().encode('[#1,2,3]'))
    assert.equal(hex(files.get(uri.path)), 'd713000102020406')
    // Text that doesn't parse, or isn't one value, leaves the file alone
    for (const bad of ['[1,', '1 2', '1,2', '']) {
        await assert.rejects(registered.files.writeFile(tibs, new TextEncoder().encode(bad)), SyntaxError)
    }
    assert.equal(hex(files.get(uri.path)), 'd713000102020406')

    // The inspector, on a good file and a cut one
    const panel = { webview: {}, onDidDispose() {} }
    await registered.editor.resolveCustomEditor({ uri }, panel)
    assert.match(panel.webview.html, /Array\(7\).*ArrayIndex\(width=1,count=3\)/)
    files.set('/bad.nibs', Buffer.from('9541', 'hex'))
    await registered.editor.resolveCustomEditor({ uri: Uri.parse('file:///bad.nibs') }, panel)
    assert.match(panel.webview.html, /only 1 are left/)

    // Text in a document can't become markup
    files.set('/html.nibs', Buffer.concat([Buffer.from([0x98]), Buffer.from('<script>')]))
    await registered.editor.resolveCustomEditor({ uri: Uri.parse('file:///html.nibs') }, panel)
    assert.doesNotMatch(panel.webview.html, /<script/)

    // JSON to Nibs
    files.set('/b.json', '{"hello":"world"}\n')
    await registered.commands['nibs.saveAsNibs'](Uri.parse('file:///b.json'))
    assert.equal(hex(files.get('/b.nibs')), 'cc0c9568656c6c6f95776f726c64')
    assert.equal(registered.error, undefined)

    for (const file of ['tibs.tmlanguage.json', 'codeblock.json']) JSON.parse(readFileSync(join(__dirname, '..', file), 'utf8'))
}
main().catch(error => { console.error(error); process.exit(1) })
