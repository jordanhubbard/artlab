import { readSavedProject } from './WorkspaceData.ts'
import type { PackageManifest } from './WorkspaceData.ts'

export interface Workspace {
  manifest: PackageManifest
  artFiles: Map<string, string>
  assetFiles: Map<string, Uint8Array<ArrayBuffer>>
}

let connection: Promise<IDBDatabase> | undefined

function database() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('artlab', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('projects')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => { db.close(); connection = undefined }
      resolve(db)
    }
  })
  return connection
}

export async function saveProject(workspace: Workspace, activeFile: string | null) {
  // Capture the current workspace before yielding to another load or edit.
  const snapshot = {
    manifest: workspace.manifest, activeFile,
    artFiles: Object.fromEntries(workspace.artFiles),
    assetFiles: Object.fromEntries(workspace.assetFiles),
  }
  const db = await database()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('projects', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    tx.objectStore('projects').put(snapshot, 'current')
  })
}

export async function restoreProject() {
  const db = await database()
  const saved = await new Promise<unknown>((resolve, reject) => {
    const request = db.transaction('projects').objectStore('projects').get('current')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  if (saved !== undefined) return readSavedProject(saved)
  // Older versions only persisted text. The next save migrates it to IndexedDB.
  const legacy = localStorage.getItem('artlab:project')
  return legacy ? readSavedProject(JSON.parse(legacy)) : null
}
