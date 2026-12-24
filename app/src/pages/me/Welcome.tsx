import {useEffect, useState} from 'react'
import Avatar from './Avatar'

/** Full-screen greeting right after signing in. Closes on tap or after 3.5 seconds. */
export default function Welcome({name, photo}: {name: string; photo?: string}) {
  const [open, setOpen] = useState(true)
  const [reg] = useState(() => {
    const r = sessionStorage.getItem('ski_justreg') === '1'
    sessionStorage.removeItem('ski_justreg')
    return r
  })
  useEffect(() => {
    const t = setTimeout(() => setOpen(false), 3500)
    return () => clearTimeout(t)
  }, [])
  if (!open) return null
  return (
    <div id="welcome" onClick={() => setOpen(false)} role="status">
      <div>
        <Avatar photo={photo} name={name} size="lg" />
        <h1>ברוך הבא {name}</h1>
        <div className="mut">{reg ? 'נרשמת בהצלחה. הסיסמה נשמרה.' : 'טוב לראות אותך שוב'} · ואל טורנס 2027</div>
      </div>
    </div>
  )
}
