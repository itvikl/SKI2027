import type {PackCat, Profile} from './types'
import type {WeatherData} from './wx'

const RAIN = [61, 63, 65, 80, 81, 82, 51, 53, 55]

/** Extra gear suggestions from the user's profile and the forecast for the trip days, minus what they already have. */
export function suggestions(prof: Profile, cats: PackCat[], extra: {t: string}[], wx: WeatherData | null): string[] {
  const s: string[] = []
  if (prof.lvl === 'beg') s.push('מגני ברכיים ושוקיים (אופציונלי)', 'שיעור סקי לשריין מראש (ESF)')
  if (prof.lvl === 'adv') s.push('כפפות חזקות לגלישה מהירה', 'משקפיים עם עדשה לראות לא טובה')
  if (prof.gear === 'own') s.push('תיק או כיסוי לציוד לטיסה', 'חידוד קנטים ושעווה לפני הטיסה')
  else s.push('מידות נעליים, גובה ומשקל לשכירות (שמורים בטלפון)', 'להזמין ציוד מראש בלה מנוויר')
  if (prof.off) s.push('משדר מפולות', 'אתי מפולות', 'מוט גישוש')
  if (wx) {
    const tr = Object.values(wx).filter((w) => w.date >= '2027-01-07' && w.date <= '2027-01-14')
    if (tr.some((w) => w.min <= -12)) s.push('חימום לידיים וכפפות חמות', 'מסכת פנים')
    if (tr.some((w) => w.gust >= 50)) s.push('צווארון או מסכת רוח')
    if (tr.some((w) => RAIN.includes(w.code))) s.push('מעיל עמיד למים וכפפות רזרבה')
  }
  const have = new Set(cats.flatMap((c) => c.items).concat(extra.map((x) => x.t)))
  return [...new Set(s)].filter((x) => !have.has(x))
}

export const hasTripForecast = (wx: WeatherData | null) => !!wx && Object.keys(wx).some((k) => k >= '2027-01-07' && k <= '2027-01-14')
