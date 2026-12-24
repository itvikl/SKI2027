/** Registers the service worker (offline shell) and downloads map tiles for the trip area on request. */

export function registerOffline() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return
  addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}))
}

const TILE_HOST = ['a', 'b', 'c']
// Val Thorens and Les Menuires, with the surrounding lifts.
const AREA = {south: 45.25, north: 45.36, west: 6.47, east: 6.66}

const tileX = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z)
const tileY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z)
}

export function tileUrls(minZ = 11, maxZ = 14): string[] {
  const out: string[] = []
  for (let z = minZ; z <= maxZ; z++) {
    for (let x = tileX(AREA.west, z); x <= tileX(AREA.east, z); x++) {
      for (let y = tileY(AREA.north, z); y <= tileY(AREA.south, z); y++) {
        out.push(`https://${TILE_HOST[(x + y) % 3]}.tile.opentopomap.org/${z}/${x}/${y}.png`)
      }
    }
  }
  return out
}

export async function savedTileCount(): Promise<number> {
  if (!('caches' in window)) return 0
  return (await (await caches.open('tiles-v1')).keys()).length
}

/** Downloads the overview tiles (zoom 11 to 14); closer zoom levels are kept as you view them. Slow on purpose, so as not to hammer the free tile server. */
export async function saveMapArea(onProgress: (done: number, total: number) => void, signal?: AbortSignal): Promise<void> {
  const cache = await caches.open('tiles-v1')
  const urls = tileUrls()
  let done = 0
  const worker = async () => {
    for (;;) {
      if (signal?.aborted) return
      const u = urls.pop()
      if (!u) return
      try {
        if (!(await cache.match(u))) {
          // The tile server sends no CORS headers, so the answer is opaque. It still works as an image offline.
          const r = await fetch(u, {mode: 'no-cors'})
          await cache.put(u, r)
          await new Promise((ok) => setTimeout(ok, 120))
        }
      } catch {
        /* skip the tile; it will load online later */
      }
      onProgress(++done, total)
    }
  }
  const total = urls.length
  await Promise.all([worker(), worker(), worker()])
}
