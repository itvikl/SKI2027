const ESC: Record<string, string> = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}

/** Escape text for use inside an HTML string. */
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"]/g, (c) => ESC[c])

const ENT: Record<string, string> = {'&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' '}

/**
 * Plain text of an HTML snippet (plan texts contain badges and emphasis). Tags are removed and the
 * result is always escaped again by esc() before it reaches the page, so this never produces markup.
 */
export function strip(html: unknown): string {
  return String(html ?? '')
    .replace(/<\/(span|em|b|strong)>/g, '$& ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (e) => ENT[e])
    .replace(/\s+/g, ' ')
    .trim()
}

/** Normalise a Hebrew question: drop niqqud and punctuation, lower-case, collapse spaces. */
export const norm = (q: string): string =>
  q
    .replace(/[\u0591-\u05C7]/g, '')
    .replace(/["'״׳`?!.,;:()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

export const pad = (n: number) => String(n).padStart(2, '0')
