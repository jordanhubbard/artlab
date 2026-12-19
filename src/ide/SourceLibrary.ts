// Raw source stays available in production, independently of Vite's executable bundles.
import { parseManifest } from './WorkspaceData.ts'
const sources = import.meta.glob<string>([
  '/src/**/*.{js,ts}', '/examples/**/*.{js,ts,json}',
  '!**/*.test.*', '!**/*.spec.*', '!**/__tests__/**',
], { query: '?raw', import: 'default' })

// Load module assets as versioned, lazy chunks. The editor must never parse
// these multi-megabyte bundles as editable TypeScript.
const modules = import.meta.glob<string>('/examples/*/assets/*.mjs', { query: '?raw', import: 'default' })

// Older gallery snapshots stored source paths but omitted the corresponding bytes.
const renamedExamples = new Map([
  ['lycoming-io-320', 'lycoming-o-320'],
  ['lycoming-io-360', 'superior-io-360'],
])

// An open tab can outlive a release's hashed chunks. Production also
// publishes the original example files at stable paths under the app base.
async function readSource(path: string, load: () => Promise<string>) {
  try {
    return await load()
  } catch (error) {
    if (!import.meta.env.PROD || !path.startsWith('examples/')) throw error
    const base = new URL(import.meta.env.BASE_URL, location.href)
    const response = await fetch(new URL(path, base), { cache: 'no-cache' })
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
      throw new Error(`Could not load ${path}. Reload Artlab to get the latest examples.`, { cause: error })
    }
    return response.text()
  }
}

/** Lazy, searchable source catalog; workspace edits always take precedence. */
export class SourceLibrary {
  readonly loaders: Map<string, () => Promise<string>>
  constructor(loaders: Record<string, () => Promise<string>> = sources) {
    this.loaders = new Map(Object.entries(loaders).map(([path, read]) => [path.replace(/^\//, ''), read]))
  }

  list(prefix = '') { return [...this.loaders.keys()].filter(path => path.startsWith(prefix)).sort() }
  has(path: string) { return this.loaders.has(path) }

  async read(path: string) {
    const read = this.loaders.get(path)
    if (!read) throw new Error(`Source not found: ${path}`)
    return readSource(path, read)
  }

  async missingModules(entry: string, existing: Map<string, Uint8Array<ArrayBuffer>>) {
    const missing = new Map<string, Uint8Array<ArrayBuffer>>()
    const name = entry.match(/^examples\/([^/]+)\//)?.[1]
    if (!name) return missing
    const prefix = `/examples/${renamedExamples.get(name) ?? name}/assets/`
    for (const [path, load] of Object.entries(modules)) {
      if (!path.startsWith(prefix)) continue
      const target = `examples/${name}/assets/${path.slice(prefix.length)}`
      if (!existing.has(target)) missing.set(target, new TextEncoder().encode(await readSource(path.slice(1), load)))
    }
    return missing
  }

  async assetsFor(entry: string, existing: Map<string, Uint8Array<ArrayBuffer>> = new Map()): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
    if (!this.has(entry)) return new Map()
    const example = entry.match(/^examples\/[^/]+\//)?.[0]
    if (!example) return new Map()
    const base = new URL(import.meta.env.BASE_URL, location.href)
    const response = await fetch(new URL('examples-assets.json', base))
    if (!response.ok) throw new Error('Could not load the example asset catalog')
    const catalog: unknown = await response.json()
    if (!Array.isArray(catalog) || !catalog.every((path): path is string => typeof path === 'string')) throw new Error('Invalid example asset catalog')
    const paths = catalog.filter(path => path.startsWith(example) && !existing.has(path))
    return new Map(await Promise.all(paths.map(async path => {
      const asset = await fetch(new URL(path, base))
      if (!asset.ok) throw new Error(`Could not load asset: ${path}`)
      return [path, new Uint8Array(await asset.arrayBuffer())] as const
    })))
  }

  async example(name: string) {
    const prefix = `examples/${name}/`
    const files = new Map(await Promise.all(this.list(prefix).map(async path => [path, await this.read(path)] as const)))
    const source = files.get(`${prefix}artlab.json`)
    if (source === undefined) throw new Error(`Manifest not found: ${prefix}artlab.json`)
    const manifest = parseManifest(source)
    manifest.entry = prefix + manifest.entry
    files.set('artlab.json', JSON.stringify(manifest, null, 2))
    files.delete(`${prefix}artlab.json`)
    return { manifest, artFiles: files }
  }
}
