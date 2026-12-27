const fs = require('node:fs/promises')
const path = require('node:path')

// Only a bounded group of metadata reads can be outstanding. Read-only bundled
// assets stay indexed for the lifetime of a release; uploads also expire to
// pick up files copied by an operator or changed by another application worker.
function createAssetIndex(root, { ttlMs = Infinity, siblingsFirst = false } = {}) {
  let cached
  let expiresAt = 0

  async function scan() {
    const files = []
    const folders = []
    const directFiles = new Map()
    async function visit(directory) {
      const here = path.join(root, directory)
      const entries = await fs.readdir(here, { withFileTypes: true })
      const folderFor = name => ({ name, path: directory ? directory + '/' + name : name })
      if (siblingsFirst) {
        for (const entry of entries) {
          if (entry.isDirectory()) folders.push(folderFor(entry.name))
        }
      }
      const regular = entries.filter(entry => entry.isFile() && !entry.name.startsWith('.pailink-upload-'))
      const local = []
      for (let i = 0; i < regular.length; i += 32) {
        const batch = await Promise.all(regular.slice(i, i + 32).map(async ({ name }) => {
          const relative = directory ? directory + '/' + name : name
          try {
            const stat = await fs.lstat(path.join(root, relative))
            if (stat.isFile()) return { name, path: relative, size: stat.size, modified: stat.mtime }
          } catch (error) {
            if (error.code !== 'ENOENT') throw error
          }
          return null
        }))
        for (const file of batch) {
          if (file) local.push(file)
        }
      }
      const byName = new Map(local.map(file => [file.name, file]))
      directFiles.set(directory, local.sort(byModified))
      for (const entry of entries) {
        if (entry.isFile()) {
          const file = byName.get(entry.name)
          if (file) files.push(file)
        }
        if (!entry.isDirectory()) continue
        const child = folderFor(entry.name)
        if (!siblingsFirst) folders.push(child)
        try {
          await visit(child.path)
        } catch (error) {
          if (error.code !== 'ENOENT') throw error
        }
      }
    }
    await visit('')
    files.sort(byModified)
    return { files, folders, directFiles }
  }

  function snapshot() {
    if (!cached || Date.now() >= expiresAt) {
      const pending = scan()
      cached = pending
      expiresAt = Infinity
      pending.then(() => {
        if (cached === pending) expiresAt = Date.now() + ttlMs
      }, () => {
        if (cached === pending) cached = null
      })
    }
    return cached
  }

  async function page(folder, search, pageNumber, limit) {
    const index = await snapshot()
    const start = (pageNumber - 1) * limit
    if (!search) {
      const rows = index.directFiles.get(folder) || []
      return { rows: rows.slice(start, start + limit), total: rows.length }
    }
    const rows = []
    let total = 0
    for (const file of index.files) {
      if (folder && !file.path.startsWith(folder + '/')) continue
      if (!file.name.toLowerCase().includes(search)) continue
      if (total >= start && rows.length < limit) rows.push(file)
      total += 1
    }
    return { rows, total }
  }

  return { snapshot, page, invalidate() { cached = null } }
}

const byModified = (a, b) => b.modified - a.modified

module.exports = { createAssetIndex }
