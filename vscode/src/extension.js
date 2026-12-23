// Runs on the desktop and in vscode.dev alike, so it reads files only through
// vscode.workspace.fs. The nibs library is this repository's own, bundled in.
import * as vscode from 'vscode'
import { encode, fromTibs } from '../../js/index.js'
import { inspect, print } from '../../js/inspect.js'
import { page } from './page.js'

const SCHEME = 'nibs-tibs'

/** The address of a .nibs file seen as text: its own, kept in the query, with .tibs after its name. */
const toTibsUri = uri => vscode.Uri.from({ scheme: SCHEME, path: `${uri.path}.tibs`, query: uri.toString() })
const toNibsUri = uri => vscode.Uri.parse(uri.query, true)

/** Binary .nibs files as Tibs text. Saving the text writes the binary file. */
class TibsFiles {
    #changed = new vscode.EventEmitter()
    onDidChangeFile = this.#changed.event

    async readFile(uri) {
        const bytes = await vscode.workspace.fs.readFile(toNibsUri(uri))
        return new TextEncoder().encode(bytes.length ? `${print(inspect(bytes))}\n` : '')
    }

    async writeFile(uri, content) {
        const bytes = encode(parseDocument(new TextDecoder().decode(content), uri))
        await vscode.workspace.fs.writeFile(toNibsUri(uri), bytes)
        this.#changed.fire([{ type: vscode.FileChangeType.Changed, uri }])
    }

    async stat(uri) {
        const { type, ctime, mtime, permissions } = await vscode.workspace.fs.stat(toNibsUri(uri))
        return { type, ctime, mtime, permissions, size: (await this.readFile(uri)).length }
    }

    watch(uri) {
        return watchFile(toNibsUri(uri), () => this.#changed.fire([{ type: vscode.FileChangeType.Changed, uri }]))
    }

    #unsupported() { throw vscode.FileSystemError.NoPermissions('Only the text of a .nibs file is here') }
    readDirectory() { return [] }
    createDirectory() { this.#unsupported() }
    delete() { this.#unsupported() }
    rename() { this.#unsupported() }
}

function watchFile(uri, changed) {
    const folder = vscode.Uri.joinPath(uri, '..')
    const name = uri.path.slice(uri.path.lastIndexOf('/') + 1).replace(/[[\]{}*?]/g, '[$&]')
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, name))
    watcher.onDidChange(changed)
    watcher.onDidCreate(changed)
    return watcher
}

function parseDocument(text, uri) {
    return fromTibs(text, uri.path.slice(uri.path.lastIndexOf('/') + 1), true)
}

/** What a .nibs file opens in: its bytes, annotated. */
class Inspector {
    async openCustomDocument(uri) { return { uri, dispose() {} } }

    async resolveCustomEditor({ uri }, panel) {
        panel.webview.options = { enableScripts: false, enableCommandUris: ['nibs.openAsTibs'], localResourceRoots: [] }
        const edit = `command:nibs.openAsTibs?${encodeURIComponent(JSON.stringify([uri.toString()]))}`
        const show = async () => {
            let bytes, root, error
            try {
                bytes = await vscode.workspace.fs.readFile(uri)
                root = inspect(bytes)
            } catch (e) {
                error = e
            }
            panel.webview.html = page({ bytes, root, error, edit })
        }
        const watcher = watchFile(uri, show)
        panel.onDidDispose(() => watcher.dispose())
        await show()
    }
}

function activeUri() {
    const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input
    return input?.uri
}

async function openAsTibs(target) {
    const uri = typeof target === 'string' ? vscode.Uri.parse(target, true) : target ?? activeUri()
    if (!uri) return
    try {
        await vscode.window.showTextDocument(toTibsUri(uri), { preview: false })
    } catch (error) {
        vscode.window.showErrorMessage(`Can't show this file as Tibs: ${error.message}`)
    }
}

async function saveAsNibs(target) {
    const uri = target ?? activeUri()
    if (!uri) return
    try {
        const document = await vscode.workspace.openTextDocument(uri)
        const bytes = encode(parseDocument(document.getText(), uri))
        const defaultUri = uri.with({ path: uri.path.replace(/\.(tibs|json)$/, '') + '.nibs' })
        const chosen = await vscode.window.showSaveDialog({
            defaultUri: uri.scheme === 'untitled' ? undefined : defaultUri,
            filters: { Nibs: ['nibs'] },
        })
        if (!chosen) return
        await vscode.workspace.fs.writeFile(chosen, bytes)
        await vscode.commands.executeCommand('vscode.openWith', chosen, 'nibs.inspector')
    } catch (error) {
        vscode.window.showErrorMessage(`Can't save this as Nibs: ${error.message}`)
    }
}

export function activate(context) {
    context.subscriptions.push(
        vscode.workspace.registerFileSystemProvider(SCHEME, new TibsFiles(), { isCaseSensitive: true }),
        vscode.window.registerCustomEditorProvider('nibs.inspector', new Inspector()),
        vscode.commands.registerCommand('nibs.openAsTibs', openAsTibs),
        vscode.commands.registerCommand('nibs.saveAsNibs', saveAsNibs),
    )
}
