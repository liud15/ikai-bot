import fs from 'fs'
import path from 'path'

// Caché compartido en memoria con validación O(1) por mtimeMs + size.
// Evita releer y parsear archivos estáticos pesados (e.g. characters.json) en cada comando.
const jsonCache = new Map()

function stripBom(raw) {
  return raw && raw.charCodeAt(0) === 0xFEFF ? raw.slice(1) : raw
}

/**
 * Carga y cachea un archivo JSON estático invalidando automáticamente si cambia mtimeMs o size.
 * Los plugins que mutan el resultado antes de guardarlo en disco deben pasar `{ clone: true }`.
 */
export function loadCachedJson(filePath, { clone = false } = {}) {
  const resolved = path.resolve(filePath)
  const stat = fs.statSync(resolved)
  const cached = jsonCache.get(resolved)

  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return clone ? structuredClone(cached.data) : cached.data
  }

  const raw = fs.readFileSync(resolved, 'utf-8')
  const data = JSON.parse(stripBom(raw))
  jsonCache.set(resolved, {
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    data,
  })
  return clone ? structuredClone(data) : data
}

export function invalidateJsonCache(filePath) {
  if (!filePath) {
    jsonCache.clear()
    return
  }
  jsonCache.delete(path.resolve(filePath))
}

export function getStaticCacheStats() {
  const entries = []
  for (const [file, info] of jsonCache.entries()) {
    entries.push({ file, sizeBytes: info.size, mtimeMs: info.mtimeMs })
  }
  return entries
}
