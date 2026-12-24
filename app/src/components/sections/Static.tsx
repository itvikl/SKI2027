import {useEffect, useRef, useState} from 'react'
import {Link} from 'react-router-dom'

const Head = ({tag, title, lead}: {tag: string; title: string; lead?: React.ReactNode}) => (
  <>
    <h2><small>{tag}</small>{title}</h2>
    {lead && <p className="lead">{lead}</p>}
  </>
)

export function Place() {
  return (
    <section className="wrap">
      <Head tag="THE PLACE" title="הכפר הגבוה באירופה" lead="ואל טורנס יושבת על 2,300 מטר, מה שאומר שלג מובטח גם בלב העונה. מכאן מתחברים לאזור 3 העמקים, אחד ממתחמי הסקי הגדולים בעולם." />
      <div className="stats">
        {[['2,300m', 'גובה הכפר'], ['3,230m', 'פסגת Cime Caron'], ['~600km', 'מסלולים ב-3 העמקים'], ['8', "חבר'ה בלי בלמים"]].map(([b, s]) => (
          <div className="stat" key={s}><b>{b}</b><span>{s}</span></div>
        ))}
      </div>
    </section>
  )
}

export function Shabbat() {
  return (
    <section className="wrap" id="shabbat" style={{paddingTop: 20}}>
      <Head tag="SHABBAT" title="זמני שבת בואל טורנס" lead="שבת פרשת וארא (8–9 בינואר 2027). שבת היא יום מנוחה בתוכנית: בלי גלישה ובלי רכבלים." />
      <img className="simg" src="/img/shabbat.jpg" alt="שולחן שבת בצריף מושלג" loading="lazy" />
      <div className="shab">
        <div><span>הדלקת נרות · שישי 8.1</span><b>16:50</b><span>18 דקות לפני השקיעה</span></div>
        <div><span>צאת שבת · שבת 9.1</span><b>18:00</b><span>50 דקות אחרי השקיעה</span></div>
      </div>
      <p className="wxnote">הזמנים לפי Hebcal לקואורדינטות של ואל טורנס, ולא מביאים בחשבון את ההרים שחוסמים את האופק. שווה לשאול את הרב של הקבוצה על מנהג ההדלקה והצאת, ואם צריך לקבוע זמן שונה בגלל ההרים.</p>
    </section>
  )
}

export function Night() {
  return (
    <section className="wrap" id="night" style={{paddingTop: 20}}>
      <Head tag="AFTER SKI & NIGHTLIFE" title="La Folie Douce וחיי לילה" lead="אפרס-סקי על ההר, ובערב ברים ומועדונים. ישנים עד 11 ויוצאים כמעט כל לילה, בלה מנוויר ביום חמישי ובואל טורנס בשאר הימים. הרשימה המלאה והמקומות על המפה בעמוד המפה." />
      <div className="fdcard">
        <b>🎉 La Folie Douce Val Thorens</b>
        <p>המסעדה והמסיבה על ההר, בראש המעלית Pionniers, כ-4 דקות מהכפר. לפי OpenStreetMap היא פתוחה בעונה בין 09:00 ל-17:00. מכוונים אליה ביום רביעי 13.1, ויורדים בריצה האחרונה בפיסטה Plein Sud.</p>
        <Link className="chip on" to="/map" style={{textDecoration: 'none', display: 'inline-block'}}>למפה ולחיי הלילה</Link>
      </div>
      <p className="wxnote">הרשימה לקוחה מ-OpenStreetMap ולא נבדקה. שעות הפתיחה הן לפי הנתונים שיש שם, וחלק מהמקומות בלי שעות. כשרות וסוגי המשקאות לא ידועים לי, וצריך לבדוק מול כל מקום. בליל שבת (שישי 8.1) ובשבת עד 18:00 אין יציאות, וחיי הלילה חוזרים במוצאי שבת.</p>
    </section>
  )
}

export function Teaser() {
  return (
    <section className="wrap teaser" id="teaser" style={{paddingTop: 20}}>
      <Head tag="TEASER" title="הטיזר של הטיול" lead="22 שניות להרים את האווירה. אפשר להוריד ולשלוח בקבוצה." />
      <video src="/vid/teaser.mp4" controls playsInline preload="none" poster="/img/og.jpg" />
      <div className="share"><a className="alt" href="/vid/teaser.mp4" download>הורדת הסרטון</a></div>
    </section>
  )
}

export function Reel() {
  return (
    <>
      <div className="reel">
        <video src="/vid/summit.mp4" autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />
        <h3>Send <em>it</em></h3>
      </div>
      <div className="hz" />
    </>
  )
}

const ADR: [string, number, string][] = [['7', 3, 'חמישי'], ['8', 2, 'שישי'], ['9', 0, 'שבת'], ['10', 4, 'ראשון'], ['11', 5, 'שני'], ['12', 5, 'שלישי'], ['13', 4, 'רביעי'], ['14', 1, 'חמישי']]
const ADR_COL = ['#2b4a63', '#16a34a', '#84cc16', '#ffd000', '#ff8a00', '#dc2626']

export function Adrenaline() {
  const ref = useRef<HTMLDivElement>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && (setOn(true), io.disconnect()), {threshold: 0.3})
    io.observe(ref.current)
    return () => io.disconnect()
  }, [])
  return (
    <section className="wrap" id="adr" style={{paddingTop: 60}}>
      <Head tag="ADRENALINE" title="מד האדרנלין" lead="עד כמה כל יום עוצמתי. שבת היא יום מנוחה ולכן היא מסומנת בזהב." />
      <div className="adr" ref={ref}>
        {ADR.map(([d, v, w]) => (
          <div key={d} className={v === 0 ? 'sab' : ''}>
            <b>{v === 0 ? '🕯️' : v}</b>
            <i style={{background: ADR_COL[v], height: on ? (v === 0 ? 35 : v * 18) + '%' : 0}} />
            <span>{d}.1<br />{w}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

const TIPS: [string, string][] = [
  ['🎿 סקי פס', 'כדאי לקנות פס 3 עמקים מראש אונליין. זה חוסך תור ולרוב גם כסף.'],
  ['🌙 ישנים עד 11', 'הערבים בברים והבקרים איטיים, אז הגלישה מתחילה בערך ב-11:30. מנצלים את השעות עד סגירת המעליות, בערך 16:30. רק בימים של נסיעה, שבת ויום הנסיעה הביתה קמים מוקדם.'],
  ['🪖 קסדה', 'חובה אצלנו. ואם מישהו ירד מחוץ למסלולים, ציוד מפולות הוא תנאי להצטרפות.'],
  ['📍 נקודת מפגש', 'קובעים נקודת מפגש לכל יום ומשתפים מיקום בווטסאפ, כי אין קליטה בכל מקום.'],
  ['🧴 קרם הגנה', 'בגובה 3,000 מטר השמש חזקה והשלג מחזיר אותה. מורחים גם בחורף.'],
  ['🛂 מסמכים', 'דרכון בתוקף, ביטוח נסיעות שמכסה ספורט חורף, וכרטיס אשראי בינלאומי.'],
]
export function Tips() {
  return (
    <section className="wrap" id="tips" style={{paddingTop: 20}}>
      <Head tag="GOOD TO KNOW" title="טיפים מהירים" lead="כמה דברים שכדאי לדעת לפני שמגיעים." />
      <div className="tips">{TIPS.map(([b, p]) => <div className="tip" key={b}><b>{b}</b><p>{p}</p></div>)}</div>
    </section>
  )
}
