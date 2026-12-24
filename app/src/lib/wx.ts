/** Weather (Open-Meteo) and trip-calendar helpers. Time helpers take `now` so they are testable. */

export interface DayWeather {
  date: string
  code: number
  max: number
  min: number
  snow: number
  wind: number
  gust: number
  depth: number | null
}

export type WeatherData = Record<string, DayWeather>
export type Rate = 'great' | 'ok' | 'rough'
export interface Advice {
  rate: Rate
  label: string
  tips: string[]
}

const URL_ =
  'https://api.open-meteo.com/v1/forecast?latitude=45.298&longitude=6.581&elevation=2300&timezone=Europe%2FParis&forecast_days=16' +
  '&daily=weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max&hourly=snow_depth'

const CODES: Record<number, [string, string]> = {
  0: ['☀️', 'בהיר'], 1: ['🌤️', 'בהיר ברובו'], 2: ['⛅', 'מעונן חלקית'], 3: ['☁️', 'מעונן'], 45: ['🌫️', 'ערפל'], 48: ['🌫️', 'ערפל'],
  51: ['🌦️', 'טפטוף'], 53: ['🌦️', 'טפטוף'], 55: ['🌦️', 'טפטוף'], 61: ['🌧️', 'גשם'], 63: ['🌧️', 'גשם'], 65: ['🌧️', 'גשם חזק'],
  71: ['🌨️', 'שלג קל'], 73: ['🌨️', 'שלג'], 75: ['❄️', 'שלג כבד'], 77: ['🌨️', 'גרגירי שלג'], 80: ['🌦️', 'ממטרים'], 81: ['🌧️', 'ממטרים'],
  82: ['🌧️', 'ממטרים חזקים'], 85: ['🌨️', 'ממטרי שלג'], 86: ['❄️', 'ממטרי שלג כבדים'], 95: ['⛈️', 'סופת רעמים'], 96: ['⛈️', 'סופת רעמים'], 99: ['⛈️', 'סופת רעמים'],
}
export const weatherInfo = (code: number): [string, string] => CODES[code] ?? ['❔', '—']

/** YYYY-MM-DD in Paris time. */
export const parisDate = (now: number = Date.now()) =>
  new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Paris'}).format(new Date(now))

/** Trip day number (7..14) on the Paris clock, or null outside the trip. */
export function tripDay(now: number = Date.now()): number | null {
  const m = parisDate(now).match(/^2027-01-(\d\d)$/)
  const n = m ? +m[1] : null
  return n !== null && n >= 7 && n <= 14 ? n : null
}

export type Phase = 'before' | 'during' | 'after'
export function phase(now: number = Date.now()): Phase {
  const t = parisDate(now)
  return t < '2027-01-07' ? 'before' : t > '2027-01-14' ? 'after' : 'during'
}

/** Candle lighting (8 Jan) to havdalah (9 Jan). Location sharing and sounds stay off in this window. */
export const isShabbat = (now: number = Date.now()) =>
  now >= Date.parse('2027-01-08T15:50:00Z') && now <= Date.parse('2027-01-09T17:00:00Z')

let pending: Promise<WeatherData> | null = null

export function loadWeather(): Promise<WeatherData> {
  if (pending) return pending
  pending = fetch(URL_)
    .then((r) => {
      if (!r.ok) throw new Error('weather')
      return r.json()
    })
    .then((j) => {
      const d = j.daily
      const h = j.hourly ?? {}
      const out: WeatherData = {}
      ;(d.time as string[]).forEach((t, i) => {
        let depth: number | null = null
        if (h.time && h.snow_depth) {
          const k = (h.time as string[]).indexOf(t + 'T12:00')
          if (k >= 0 && h.snow_depth[k] != null) depth = Math.round(h.snow_depth[k] * 100)
        }
        out[t] = {
          date: t,
          code: d.weather_code[i],
          max: d.temperature_2m_max[i],
          min: d.temperature_2m_min[i],
          snow: d.snowfall_sum[i],
          wind: d.wind_speed_10m_max[i],
          gust: d.wind_gusts_10m_max[i],
          depth,
        }
      })
      try {
        localStorage.setItem('ski_wx', JSON.stringify({t: Date.now(), d: out}))
      } catch {
        /* storage unavailable */
      }
      return out
    })
    .catch((e) => {
      pending = null
      try {
        const c = JSON.parse(localStorage.getItem('ski_wx') ?? 'null')
        if (c?.d) {
          pending = Promise.resolve(c.d as WeatherData)
          return pending
        }
      } catch {
        /* ignore corrupt cache */
      }
      throw e
    })
  return pending
}

/** Gear and plan advice for one day's forecast. `n` is the trip day (7..14) when known. */
export function advice(w: DayWeather, n: number | null = null): Advice {
  const tips: string[] = []
  let bad = 0
  let good = 0
  if (w.gust >= 70 || w.wind >= 50) {
    tips.push(`רוח חזקה (${Math.round(w.gust || w.wind)} קמ״ש בנשיפות): מעליות גבוהות ורכבלי הקרחון עלולים להיסגר. כדאי תוכנית חלופית בעמק מוגן`)
    bad += 2
  } else if (w.gust >= 45 || w.wind >= 35) {
    tips.push('רוח בינונית: בגבהים זה מרגיש קר יותר. מסכת פנים וצווארון')
    bad++
  }
  if (w.min <= -15) {
    tips.push(`קר מאוד (${Math.round(w.min)}°): חימום לידיים, מסכת פנים ושכבה תרמית נוספת`)
    bad++
  }
  if (w.snow >= 15) {
    tips.push(`שלג כבד (${w.snow.toFixed(0)} ס״מ): סיכון מפולות גבוה, נשארים על המסלולים ובודקים את דוח המפולות`)
    bad++
  } else if (w.snow >= 5) {
    tips.push(`שלג טרי (${w.snow.toFixed(0)} ס״מ): תנאים מצוינים לגלישה, וכדאי לצאת מוקדם לפני שהמסלולים נכבשים`)
    good++
  }
  if ([61, 63, 65, 80, 81, 82, 51, 53, 55].includes(w.code)) {
    tips.push('גשם: בגדים עמידים למים וכפפות רזרבה')
    bad++
  }
  if ([0, 1].includes(w.code)) {
    tips.push('שמש: קרם הגנה ומשקפי שמש, גם כשקר')
    good++
  }
  if ([45, 48].includes(w.code)) {
    tips.push('ערפל: ראות נמוכה, גולשים בקבוצה ולא מתפזרים')
    bad++
  }
  if (n === 12 && (w.gust >= 60 || w.wind >= 45))
    tips.push('יום הקרחון (Péclet/Orelle) תלוי ברוח. אם הרכבלים סגורים, מעבירים אותו ליום אחר או גולשים ב-Les Menuires')
  if (n === 11 && w.code >= 45 && w.code <= 48) tips.push('יום מריבל וקורשוול דורש ראות. בערפל כדאי להישאר בעמק של ואל טורנס')
  const rate: Rate = bad >= 2 ? 'rough' : good >= 1 && bad === 0 ? 'great' : 'ok'
  return {rate, label: rate === 'great' ? 'תנאים מצוינים' : rate === 'rough' ? 'תנאים קשים' : 'תנאים סבירים', tips}
}
