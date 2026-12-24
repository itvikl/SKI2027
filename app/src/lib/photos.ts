/** Shrinks a photo to a JPEG data URL of at most ~430 KB so it fits in a Firestore document. Returns null if it cannot. */
export async function shrinkPhoto(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = no
      i.src = url
    })
    let max = 1400
    let q = 0.72
    for (let t = 0; t < 6; t++) {
      const r = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * r)
      c.height = Math.round(img.height * r)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      const d = c.toDataURL('image/jpeg', q)
      if (d.length <= 430000) return d
      max *= 0.8
      q = Math.max(0.4, q - 0.06)
    }
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}
