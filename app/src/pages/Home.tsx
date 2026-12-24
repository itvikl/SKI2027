import Countdown from '../components/Countdown'
import Forecast from '../components/Forecast'
import Plan from '../components/Plan'

export default function Home() {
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
        <a className="me-btn" href="/me.html">
          👤 אזור אישי
        </a>
      </header>
      <div className="wrap" style={{paddingBottom: 0}}>
        <div className="banner">
          🚧 זו גרסת ה-React החדשה של האתר, בבנייה. כבר כאן: התוכנית, התחזית והעוזר. המפה, האזור האישי והאדמין עדיין באתר הקיים.
        </div>
      </div>
      <Plan />
      <Forecast />
    </>
  )
}
