import {useState} from 'react'
import {Link} from 'react-router-dom'
import Countdown from '../components/Countdown'
import Forecast from '../components/Forecast'
import Plan from '../components/Plan'
import Crew from '../components/sections/Crew'
import Pack from '../components/sections/Pack'
import Playlist from '../components/sections/Playlist'
import SkiBoard, {PersonModal, usePub} from '../components/sections/SkiBoard'
import {Adrenaline, Night, Place, Reel, Shabbat, Teaser, Tips} from '../components/sections/Static'
import './home-extra.css'

export default function Home() {
  const pub = usePub()
  const [who, setWho] = useState<{pid: string; name: string} | null>(null)
  const open = (pid: string, name: string) => setWho({pid, name})
  return (
    <>
      <header className="hero" id="top">
        <div className="tag">VAL THORENS · 3 VALLÉES · FRANCE</div>
        <h1>
          ואל טורנס
          <br />
          2027
        </h1>
        <div className="sub">8 חברים · 7 לילות · שלג אחד גדול</div>
        <div className="sub" style={{marginTop: 6, fontWeight: 600}}>
          7–14 בינואר 2027
        </div>
        <Countdown />
        <Link className="me-btn" to="/me">
          👤 אזור אישי
        </Link>
      </header>
      <Place />
      <SkiBoard data={pub} onOpen={open} />
      <Plan />
      <Shabbat />
      <Night />
      <Teaser />
      <Forecast />
      <Reel />
      <Adrenaline />
      <Playlist />
      <Crew onOpen={open} />
      <Pack />
      <Tips />
      {who && <PersonModal data={pub} pid={who.pid} name={who.name} onClose={() => setWho(null)} />}
    </>
  )
}
