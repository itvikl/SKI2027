/* העוזר של הטיול: "AI" בלי AI. שאלות קבועות וזיהוי מילות מפתח, ותשובות שנשלפות מהתוכנית,
   מזג האוויר והמיקום החי של החברים (Firestore). נטען כמודול בשני הדפים (index.html ו-me.html). */
import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore,collection,doc,getDoc,getDocs,onSnapshot} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const CFG={apiKey:"AIzaSyBVvU1q6ivDbA1ETe7IegBMuxjpMLc3Vms",authDomain:"ski2027-b048d.firebaseapp.com",projectId:"ski2027-b048d",storageBucket:"ski2027-b048d.firebasestorage.app",messagingSenderId:"358795943072",appId:"1:358795943072:web:0e559d6a901adf953d3dc5"};
const app=getApps()[0]||initializeApp(CFG);
const db=getFirestore(app),auth=getAuth(app);
const WXm=window.WX;

/* ---------- עזרים ---------- */
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const strip=h=>{const t=document.createElement('template');t.innerHTML=String(h==null?'':h).replace(/<\/(span|em|b|strong)>/g,'$& ');return t.content.textContent.replace(/\s+/g,' ').trim()};
const norm=q=>q.replace(/[\u0591-\u05C7]/g,'').replace(/["'״׳`?!.,;:()]/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
const pad=n=>String(n).padStart(2,'0');
const rad=x=>x*Math.PI/180;
const hav=(a,b)=>{const R=6371000,dp=rad(b.lat-a.lat),dl=rad(b.lon-a.lon),h=Math.sin(dp/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dl/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
const bearing=(a,b)=>{const y=Math.sin(rad(b.lon-a.lon))*Math.cos(rad(b.lat)),x=Math.cos(rad(a.lat))*Math.sin(rad(b.lat))-Math.sin(rad(a.lat))*Math.cos(rad(b.lat))*Math.cos(rad(b.lon-a.lon));return(Math.atan2(y,x)*180/Math.PI+360)%360};
const DIRS=['צפונה','צפון-מזרחה','מזרחה','דרום-מזרחה','דרומה','דרום-מערבה','מערבה','צפון-מערבה'];
const dirName=b=>DIRS[Math.round(b/45)%8];
const dm=m=>m<1000?Math.round(m/10)*10+' מ׳':(m/1000).toFixed(1)+' ק״מ';
const ago=ts=>{const s=Math.max(0,Math.round((Date.now()-ts)/1000));return s<60?'לפני '+s+' שנ׳':s<3600?'לפני '+Math.round(s/60)+' דק׳':'לפני '+Math.round(s/3600)+' שע׳'};
const HM=ms=>new Date(ms).toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
const mapsPlace=(l)=>'https://www.google.com/maps/search/?api=1&query='+l.lat+','+l.lon;
const mapsNav=(l)=>'https://www.google.com/maps/dir/?api=1&travelmode=walking&destination='+l.lat+','+l.lon;
const GOT=ts=>ts&&typeof ts.toMillis==='function'?ts.toMillis():(typeof ts==='number'?ts:0);

/* ---------- נתונים ---------- */
const S={days:{},people:[],loc:{},me:null,pack:null,checks:null,exps:[],polls:[],votes:[],notice:null,myPos:null,poi:null};
(typeof DAYS!=='undefined'?DAYS:[]).forEach(d=>{S.days[d.n]={n:d.n,w:d.w,t:strip(d.t),s:strip(d.s),st:strip(d.st||''),m:strip(d.m||''),notes:'',slots:d.slots.map(x=>[strip(x[0]),strip(x[1])])}});
const dayList=()=>Object.values(S.days).sort((a,b)=>a.n-b.n);
const day=n=>S.days[n];
let unsubs=[];
const onErr=()=>{};

onSnapshot(collection(db,'plan'),s=>{s.forEach(x=>{const o=x.data(),d=S.days[x.id];if(!d)return;
 if(typeof o.t==='string'&&o.t)d.t=strip(o.t);if(typeof o.s==='string'&&o.s)d.s=strip(o.s);if(typeof o.m==='string'&&o.m)d.m=strip(o.m);if(typeof o.notes==='string')d.notes=strip(o.notes);
 if(Array.isArray(o.slots)&&o.slots.length)d.slots=o.slots.filter(z=>z&&z.h!=null).map(z=>[strip(z.h),strip(z.x)])})},onErr);
onSnapshot(collection(db,'people'),s=>{S.people=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.ord||0)-(b.ord||0));window.ASSIST_PEOPLE=S.people},onErr);

/* הודעת קבוצה מהאדמין: סרגל עליון + התראה מקומית אם אושרה */
onSnapshot(doc(db,'trip','notice'),s=>{const d=s.data();if(!d||!d.t){if(barMode==='n'){bar.className='';barMode=''}return}S.notice=d;showNotice(d)},onErr);

onAuthStateChanged(auth,async u=>{
 unsubs.forEach(f=>f());unsubs=[];S.me=null;S.loc={};S.checks=null;S.exps=[];S.polls=[];S.votes=[];renderChips();sosBar();
 if(!u||!u.email)return;
 try{
  const inv=await getDoc(doc(db,'invites',u.email.toLowerCase()));
  if(!inv.exists())return;
  S.me={uid:u.uid,pid:inv.data().pid,name:inv.data().name||'',email:u.email};
 }catch(e){return}
 const sub=(ref,fn)=>unsubs.push(onSnapshot(ref,fn,onErr));
 sub(collection(db,'loc'),s=>{S.loc={};s.forEach(x=>{const d=x.data();S.loc[d.pid||x.id]=d});sosBar();refreshLive()});
 sub(doc(db,'trip','pack'),s=>{S.pack=s.data()});
 sub(doc(db,'checks',u.uid),s=>{S.checks=s.data()||{}});
 sub(collection(db,'expenses'),s=>{S.exps=s.docs.map(d=>({id:d.id,...d.data()}))});
 sub(collection(db,'polls'),s=>{S.polls=s.docs.map(d=>({id:d.id,...d.data()}))});
 sub(collection(db,'myvotes'),s=>{S.votes=s.docs.map(d=>d.data())});
 renderChips();
});

/* ---------- חלוקת הוצאות (משותף גם ל-me.html) ---------- */
window.Split={
 /* exps: [{by,amt,w:[pid]}] -> {pid:net}. חיובי = מגיע לו כסף */
 balances(exps){const net={};exps.forEach(e=>{const w=(e.w&&e.w.length?e.w:[e.by]),sh=e.amt/w.length;net[e.by]=(net[e.by]||0)+e.amt;w.forEach(p=>{net[p]=(net[p]||0)-sh})});return net},
 /* מינימום העברות: [{from,to,amt}] */
 settle(net){const c=Object.entries(net).filter(([,v])=>Math.abs(v)>=0.01).map(([k,v])=>[k,v]),
  pos=c.filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]),neg=c.filter(x=>x[1]<0).map(x=>[x[0],-x[1]]).sort((a,b)=>b[1]-a[1]),out=[];
  let i=0,j=0;while(i<pos.length&&j<neg.length){const a=Math.min(pos[i][1],neg[j][1]);if(a>=0.01)out.push({from:neg[j][0],to:pos[i][0],amt:a});pos[i][1]-=a;neg[j][1]-=a;if(pos[i][1]<0.01)i++;if(neg[j][1]<0.01)j++}return out}
};

/* ---------- ממשק ---------- */
const st=document.createElement('style');
st.textContent=`
#as-fab{position:fixed;left:14px;bottom:14px;z-index:60;background:#ffd000;color:#111;border:0;border-radius:99px;padding:12px 18px;font:inherit;font-weight:900;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.45);min-height:44px}
#as-panel{position:fixed;left:14px;bottom:70px;z-index:61;width:min(400px,calc(100vw - 28px));max-height:min(640px,calc(100vh - 100px));display:flex;flex-direction:column;background:#0b1a2b;color:#e8f1fb;border:1px solid #1f3a57;border-radius:18px;box-shadow:0 20px 60px rgba(0,0,0,.6);font-family:inherit;direction:rtl}
#as-panel[hidden]{display:none}
#as-panel .as-h{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid #1f3a57}
#as-panel .as-h button{background:none;border:0;color:#8fa9c4;font-size:18px;cursor:pointer;min-width:36px;min-height:36px}
#as-log{overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;flex:1;min-height:160px}
.as-m{max-width:94%;padding:9px 12px;border-radius:14px;line-height:1.5;font-size:15px;word-break:break-word}
.as-m.u{align-self:flex-start;background:#2a5584;border-end-start-radius:4px}
.as-m.b{align-self:flex-end;background:#12304d;border-end-end-radius:4px}
.as-m b{color:#ffd000}.as-m small{color:#8fa9c4;display:block;margin-top:4px}
.as-m .as-row{padding:6px 0;border-top:1px solid #1f3a57}.as-m .as-row:first-of-type{border-top:0}
.as-m a{color:#8fd3ff}
.as-m .as-btn{display:inline-block;margin:6px 6px 0 0;background:#1b3553;color:#e8f1fb;border:1px solid #2a5584;border-radius:99px;padding:5px 12px;font:inherit;font-size:13px;font-weight:700;text-decoration:none;cursor:pointer}
.as-m .as-live{font-size:12px;color:#35c27a}
.as-m .as-tip{margin-top:6px;padding:6px 8px;border-radius:8px;background:#0b1a2b;font-size:13px}
.as-m .as-rate{display:inline-block;border-radius:99px;padding:1px 10px;font-size:12px;font-weight:800;color:#111}
#as-chips{display:flex;gap:6px;overflow-x:auto;padding:8px 12px;border-top:1px solid #1f3a57;flex-wrap:nowrap}
#as-chips button{white-space:nowrap;background:#12304d;color:#e8f1fb;border:1px solid #1f3a57;border-radius:99px;padding:6px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}
#as-f{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #1f3a57}
#as-f input{flex:1;background:#09182a;border:1px solid #1f3a57;color:#e8f1fb;border-radius:10px;padding:9px 11px;font:inherit;min-width:0}
#as-f button{background:#ffd000;color:#111;border:0;border-radius:10px;padding:9px 14px;font:inherit;font-weight:800;cursor:pointer}
#as-bar{position:fixed;top:0;inset-inline:0;z-index:300;display:none;gap:10px;align-items:center;justify-content:center;padding:10px 14px;font-weight:800;direction:rtl;text-align:center;flex-wrap:wrap}
#as-bar.on{display:flex}#as-bar.n{background:#ffd000;color:#111}#as-bar.s{background:#c0392b;color:#fff}
#as-bar button{background:#111;color:#fff;border:0;border-radius:99px;padding:5px 14px;font:inherit;font-weight:700;cursor:pointer}
@media(max-width:560px){#as-panel{left:8px;right:8px;width:auto;bottom:64px;max-height:calc(100vh - 80px)}#as-fab{bottom:10px}}
`;
document.head.appendChild(st);
const root=document.createElement('div');
root.innerHTML=`<div id="as-bar" role="alert"></div>
<button id="as-fab" aria-expanded="false" aria-controls="as-panel">🤖 עוזר</button>
<div id="as-panel" role="dialog" aria-label="העוזר של הטיול" hidden>
 <div class="as-h"><b>🤖 העוזר של הטיול</b><button id="as-x" aria-label="סגור">✕</button></div>
 <div id="as-log" aria-live="polite"></div>
 <div id="as-chips"></div>
 <form id="as-f"><input id="as-i" placeholder="למשל: איפה אוכלים צהריים?" autocomplete="off" aria-label="שאלה לעוזר"><button>שלח</button></form>
</div>`;
document.body.appendChild(root);
const $=id=>document.getElementById(id);
const panel=$('as-panel'),log=$('as-log'),fab=$('as-fab');
let greeted=false;
function openP(open){
 panel.hidden=!open;fab.setAttribute('aria-expanded',open);
 if(open){if(!greeted){greeted=true;greet()}$('as-i').focus({preventScroll:true})}else stopWatch();
}
fab.onclick=()=>openP(panel.hidden);$('as-x').onclick=()=>{openP(false);fab.focus()};
addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)$('as-x').click()});
function say(html,cls){const m=document.createElement('div');m.className='as-m '+cls;m.innerHTML=html;log.appendChild(m);log.scrollTop=log.scrollHeight;return m}
function greet(){
 const ph=WXm.phase();
 let h='שלום! אני העוזר של הטיול. אני לא AI אמיתי: אני מכיר את התוכנית, מזג האוויר והמיקום של החברים, ועונה על שאלות קבועות. נסו אחת מהן למטה, או כתבו משלכם.';
 if(WXm.isShabbat())h+='<small>🕯️ שבת שלום. בשבת אין שיתוף מיקום.</small>';
 else if(ph==='before'){const d=Math.ceil((Date.parse('2027-01-07T00:00:00+01:00')-Date.now())/864e5);h+='<small>נשארו '+d+' ימים לטיול.</small>'}
 say(h,'b');renderChips();
}
const CHIPS=[
 ['🍽️ איפה אוכלים צהריים?','איפה אוכלים צהריים'],['🌙 ארוחת ערב?','איפה אוכלים ארוחת ערב'],['📅 מה התוכנית היום?','מה התוכנית היום'],
 ['⏰ מתי קמים מחר?','מתי קמים מחר'],['🌤️ מה מזג האוויר?','מה מזג האוויר'],['🕯️ מתי נכנסת שבת?','מתי נכנסת שבת'],
 ['🍺 ברים ומועדונים','איפה יוצאים בלילה'],['🚠 מתי המעליות נסגרות?','מתי המעליות נסגרות'],['🏨 איפה ישנים?','איפה ישנים'],['🆘 מספרי חירום','מספרי חירום']];
function renderChips(){
 const c=$('as-chips');if(!c)return;
 const extra=S.me?[['📍 איפה כולם עכשיו?','איפה כולם עכשיו'],['🎒 מה חסר לי לארוז?','מה חסר לי לארוז'],['💶 כמה אני חייב?','כמה אני חייב'],['🗳️ הצבעות פתוחות','הצבעות פתוחות'],['🏆 מי גולש הכי הרבה?','מי גולש הכי הרבה']]:[];
 const peopleChips=S.me?S.people.filter(p=>p.id!==S.me.pid).slice(0,3).map(p=>['🧭 איך מגיעים ל'+(p.k||p.n)+'?','איך מגיעים ל'+(p.k||p.n)]):[];
 const notif=('Notification' in window&&Notification.permission==='default')?[['🔔 הפעל התראות','__notif']]:[];
 c.innerHTML=[...extra,...peopleChips,...CHIPS,...notif].map(x=>`<button data-q="${esc(x[1])}">${esc(x[0])}</button>`).join('');
}
$('as-chips').onclick=e=>{const q=e.target.dataset.q;if(!q)return;if(q==='__notif'){Notification.requestPermission().then(renderChips);return}ask(q)};
$('as-f').onsubmit=e=>{e.preventDefault();const v=$('as-i').value.trim();if(v){$('as-i').value='';ask(v)}};
window.AssistantAsk=q=>{openP(true);ask(q)};
if(/[?&]asdebug\b/.test(location.search))window.__asState=S; // לבדיקות בלבד

/* ---------- סרגל הודעות ו-SOS ---------- */
const bar=$('as-bar');let barMode='',barDismissed={};
function showNotice(d){
 const id=String(d.id||GOT(d.ts)||d.t);let seen='';try{seen=localStorage.getItem('ski_notice')||''}catch(e){}
 if(seen!==id){
  try{if('Notification' in window&&Notification.permission==='granted'&&seen!=='')new Notification('ואל טורנס 2027',{body:d.t,tag:'ski-notice'})}catch(e){}
  bar.className='on n';barMode='n';bar.innerHTML='<span>📢 '+esc(d.t)+'</span><button>הבנתי</button>';
  bar.querySelector('button').onclick=()=>{try{localStorage.setItem('ski_notice',id)}catch(e){}bar.className='';barMode=''};
 }
}
function sosBar(){
 if(barMode==='n')return;
 const a=S.me?Object.entries(S.loc).filter(([pid,l])=>l.sos&&pid!==S.me.pid&&Date.now()-GOT(l.ts)<4*3600e3):[];
 if(!a.length){if(barMode==='s'){bar.className='';barMode=''}return}
 barMode='s';const names=a.map(([pid,l])=>personName(pid,l)).join(', ');
 bar.className='on s';bar.innerHTML='<span>🆘 SOS מ-'+esc(names)+'</span><button data-sos="'+esc(a[0][0])+'">איפה הוא?</button>';
 bar.querySelector('button').onclick=()=>{const p=S.people.find(x=>x.id===a[0][0]);openP(true);ask('איפה '+(p?p.k||p.n:names))};
}
function personName(pid,l){const p=S.people.find(x=>x.id===pid);return p?(p.k||p.n):((l&&l.name)||'חבר')}

/* ---------- מיקום עצמי ---------- */
let watchId=null;
function startWatch(){if(watchId!==null||!navigator.geolocation||WXm.isShabbat())return;
 watchId=navigator.geolocation.watchPosition(p=>{S.myPos={lat:p.coords.latitude,lon:p.coords.longitude,alt:p.coords.altitude,ts:p.timestamp};throttledRefresh()},()=>{},{enableHighAccuracy:true,maximumAge:5000})}
function stopWatch(){if(watchId!==null){navigator.geolocation.clearWatch(watchId);watchId=null}}
function myPos(){
 return new Promise(res=>{
  const mine=S.me&&S.loc[S.me.pid];
  if(S.myPos&&Date.now()-S.myPos.ts<90e3)return res(S.myPos);
  if(mine&&Date.now()-GOT(mine.ts)<120e3)return res({lat:mine.lat,lon:mine.lon,ts:GOT(mine.ts)});
  if(!navigator.geolocation)return res(null);
  navigator.geolocation.getCurrentPosition(p=>{S.myPos={lat:p.coords.latitude,lon:p.coords.longitude,alt:p.coords.altitude,ts:p.timestamp};startWatch();res(S.myPos)},()=>res(null),{enableHighAccuracy:true,timeout:9000,maximumAge:15000});
 });
}

/* ---------- גרף המסלולים (נטען רק כשצריך) ---------- */
let routerP=null;
function loadRouter(){
 if(routerP)return routerP;
 routerP=new Promise((ok,no)=>{
  const go=()=>Router.load().then(ok,no);
  if(typeof Router!=='undefined')return go();
  const s=document.createElement('script');s.src='js/router.js';s.onload=go;s.onerror=()=>no(new Error('router'));document.head.appendChild(s);
 }).catch(e=>{routerP=null;throw e});
 return routerP;
}
const DL={g:'ירוקה',b:'כחולה',r:'אדומה',k:'שחורה'},DLC='gbrk';
function describeWhere(l){
 const out=[];
 const A=[[45.30004,6.57844,'Les Balcons de Val Thorens'],[45.32258,6.53605,'Le Jetay']];
 A.forEach(a=>{const d=hav(l,{lat:a[0],lon:a[1]});if(d<400)out.push('ליד '+a[2]+' ('+dm(d)+')')});
 if(typeof Router!=='undefined'&&Router.G){
  const n=Router.nearest(l.lat,l.lon,200);
  if(n>=0){const G=Router.G;const e=G.e.find(x=>(x[0]===n||x[1]===n)&&x[3]>=0&&G.f[x[3]][2]&&G.f[x[3]][2]!=='?');
   if(e){const f=G.f[e[3]];out.unshift(f[0]===0?'ליד/על המעלית '+f[2]:'על הפיסטה '+(DL[DLC[f[1]]]||'')+' '+f[2])}}
 }
 if(l.alt!=null&&!isNaN(l.alt))out.push('גובה ~'+Math.round(l.alt)+' מ׳');
 return out;
}

/* ---------- זיהוי חבר בשאלה ---------- */
function findPerson(q){
 const words=q.split(' ');
 const hit=(w,n)=>w===n||(w.length>n.length&&w.length<=n.length+2&&w.endsWith(n)&&/^[בלהומשכ]+$/.test(w.slice(0,w.length-n.length)));
 for(const p of S.people){
  const names=[p.k,p.n,...String(p.n||'').split(' ')].map(x=>norm(String(x||''))).filter(x=>x.length>=2);
  if(names.some(n=>n.includes(' ')?q.includes(n):words.some(w=>hit(w,n))))return p;
 }
 return null;
}

/* ---------- זיהוי יום ---------- */
const WD={ראשון:10,שני:11,שלישי:12,רביעי:13,שישי:8,שבת:9};
function pickDay(q){
 const t=WXm.tripDay(),ph=WXm.phase();
 let rel=0,hasRel=false;
 if(/מחרתיים/.test(q)){rel=2;hasRel=true}else if(/מחר/.test(q)){rel=1;hasRel=true}else if(/אתמול/.test(q)){rel=-1;hasRel=true}else if(/היום|עכשיו|כרגע|הערב|הבוקר/.test(q)){hasRel=true}
 const m=q.match(/(?:ב-?|יום |ה-?)(1[0-4]|[7-9])(?!\d)/)||q.match(/(?:^| )(1[0-4]|[7-9]) (?:1(?: |$)|בינואר|ינואר)/);
 if(m)return{n:+m[1],explicit:true};
 for(const k of Object.keys(WD)){if(new RegExp('(?:^| |ב|ל|מ)'+k+'(?: |$)').test(q)&&!/אחרי שבת|מוצאי שבת|צאת שבת|כניסת שבת|לפני שבת|זמני שבת|שבת נכנסת|שבת יוצאת/.test(q))return{n:WD[k],explicit:true}}
 if(/חמישי/.test(q))return{n:/אחרון|הביתה|חזרה|חוזרים|טסים/.test(q)?14:7,explicit:true};
 if(hasRel){
  if(ph==='during'&&t!=null){const n=t+rel;return day(n)?{n,explicit:false,rel:true}:{n:null,out:true}}
  return{n:null,rel:true,notStarted:ph==='before'};
 }
 return{n:null};
}

/* ---------- בניית תשובות ---------- */
const dtitle=d=>'יום '+d.w+' '+d.n+'.1 · '+d.t;
const hourOf=h=>{const m=String(h).match(/^(\d{1,2}):(\d\d)/);if(m)return+m[1]+(+m[2])/60;return({'בוקר':8,'בדרך':10,'צהריים':13,'ערב':20}[h]??null)};
const row=(h,x)=>`<div class="as-row"><b>${esc(h)}</b> ${esc(x)}</div>`;
const slotsRows=(d,pred)=>d.slots.filter(pred).map(s=>row(s[0],s[1])).join('');
function dayCard(d,pred,title){
 const rows=slotsRows(d,pred||(()=>true));
 return `<b>${esc(title||dtitle(d))}</b>${rows||'<small>אין שורות מתאימות בתוכנית של היום הזה.</small>'}`;
}
function dayHint(p){
 if(p.out)return 'היום הזה לא בתוכנית הטיול (7–14 בינואר).';
 if(p.notStarted)return 'הטיול עוד לא התחיל. הנה כל הימים:';
 return '';
}
/* מאתר בתוכנית: מחזיר HTML או null */
function byDays(q,pred,none){
 const p=pickDay(q);
 if(p.n){const d=day(p.n);return dayCard(d,pred)}
 if(p.out)return esc(dayHint(p));
 const all=dayList().map(d=>{const r=slotsRows(d,pred);return r?`<div style="margin-top:8px"><b>${esc(dtitle(d))}</b>${r}</div>`:''}).join('');
 return all||(none||'לא מצאתי את זה בתוכנית.');
}
const LUNCH=/צהריים|צהרים|צוהריים|צוהרים|צריף|קידוש/;
const lunchPred=s=>LUNCH.test(s[1])||LUNCH.test(s[0])||/צהר|צהר/.test(s[0]);
const dinnerPred=s=>{const h=hourOf(s[0]);return/ארוחת ערב|ארוחה|סעודה|סעודת|ראקלט|פונדו|טוסט/.test(s[1])&&(h==null?s[0]==='ערב':h>=17)};
const barPred=s=>/ברים|(?:^| )בר(?: |$)|מועדון|אפרס|פאב|לילה/.test(s[1])&&(hourOf(s[0])||0)>=17;
const liftPred=s=>/מעליות|מעלית|נסגרות|רכבל|גונדולה/.test(s[1]);

async function ensurePoi(){if(S.poi)return S.poi;try{S.poi=await (await fetch('data/poi.json')).json()}catch(e){S.poi=[]}return S.poi}

/* כרטיס "חי": הפונקציה מחושבת מחדש בכל עדכון מיקום */
const live=new Set();
function liveCard(fn){
 const m=say('<small>טוען...</small>','b');const o={el:m,fn};live.add(o);o.run=async()=>{try{const h=await o.fn();m.innerHTML=h+'<div class="as-live">🔄 מתעדכן בזמן אמת · '+HM(Date.now())+'</div>'}catch(e){m.innerHTML='לא הצלחתי לחשב כרגע.'}};
 return o.run();
}
function refreshLive(){[...live].forEach(o=>{if(!document.body.contains(o.el)){live.delete(o);return}if(!panel.hidden)o.run()})}
let thr=0;function throttledRefresh(){const n=Date.now();if(n-thr>8000){thr=n;refreshLive()}}
setInterval(()=>{if(!panel.hidden&&live.size)refreshLive()},20000);

const needLogin='כדי לראות מיקום חברים צריך להיכנס באזור האישי (עם האימייל שהאדמין רשם). <a class="as-btn" href="me.html">לאזור האישי</a>';
const noShare=p=>esc(personName(p.id))+' לא משתף מיקום כרגע. כדי שיראו אותו, הוא צריך להפעיל "שיתוף מיקום" באזור האישי ולהשאיר את הדף פתוח.';

async function whereHtml(p){
 const l=S.loc[p.id];if(!l)return noShare(p);
 try{await loadRouter()}catch(e){}
 const me=await myPos();
 const age=Date.now()-GOT(l.ts);
 let h=`<b>📍 ${esc(personName(p.id))}</b>${l.sos?' <b style="color:#ff6b5e">🆘 SOS</b>':''}<br>עודכן ${ago(GOT(l.ts))}${age>20*60e3?' <b style="color:#ff8d84">(ישן, ייתכן שכבר זז)</b>':''}`;
 const w=describeWhere(l);if(w.length)h+='<br>'+w.map(esc).join(' · ');
 if(me){const d=hav(me,l);h+=`<br>מרחק ממך: <b>${dm(d)}</b> ${dirName(bearing(me,l))}`}
 h+=`<br><a class="as-btn" href="${mapsPlace(l)}" target="_blank" rel="noopener">פתח במפות</a><a class="as-btn" href="${mapsNav(l)}" target="_blank" rel="noopener">נווט בהליכה</a><button class="as-btn" data-route="${esc(p.id)}">איך מגיעים בסקי</button>`;
 return h;
}
async function routeHtml(p){
 const l=S.loc[p.id];if(!l)return noShare(p);
 const me=await myPos();
 if(!me)return 'אני צריך את המיקום שלך כדי לחשב מסלול. אשרו גישה למיקום בדפדפן ונסו שוב.';
 const nm=personName(p.id),d=hav(me,l),age=Date.now()-GOT(l.ts);
 let h=`<b>🧭 המסלול אל ${esc(nm)}</b><br>מרחק בקו אווירי: <b>${dm(d)}</b> ${dirName(bearing(me,l))} · מיקומו עודכן ${ago(GOT(l.ts))}`;
 if(age>20*60e3)h+='<br><b style="color:#ff8d84">המיקום שלו ישן, כדאי לבדוק איתו בווטסאפ.</b>';
 try{
  await loadRouter();
  const a=Router.nearest(me.lat,me.lon,450),b=Router.nearest(l.lat,l.lon,450);
  if(a<0||b<0)throw new Error('off');
  if(a===b||d<120)return h+'<br>אתם כמעט באותה נקודה. הוא ממש לידך 🙂';
  const alts=Router.alternatives([a,b],'אל '+nm,'');
  const ok=alts.filter(x=>x.seg);
  if(!ok.length)throw new Error('none');
  const f=ok[0],s=f.seg;
  const LT={gondola:'🚠',cable_car:'🚡',chair_lift:'💺',platter:'⛷️',drag_lift:'⛷️',mixed_lift:'💺'};
  h+=`<br>⏱ כ-<b>${s.min}</b> דק׳ · ⛷ ${s.ski_km} ק״מ סקי · 🚠 ${s.lifts} מעליות <small>(${esc(f.level.name)})</small>`;
  h+=s.steps.map(x=>x.t==='lift'?row('🚠',(LT[x.type]||'')+' מעלית '+x.name+', עולים ('+Math.max(1,Math.round(x.min))+' דק׳)'):row('⛷️','פיסטה '+DL[x.d]+' '+x.name+' ('+(x.len/1000).toFixed(1)+' ק״מ)')).join('');
  if(ok.length>1)h+='<small>יש גם חלופה ברמת קושי אחרת באתר, במפה למעלה.</small>';
  h+='<small>המסלול מחושב מהנקודה הקרובה ביותר לכל אחד מכם על הפיסטות והמעליות. הוא לא כולל הליכה, ולא בודק אילו מעליות פתוחות כרגע.</small>';
 }catch(e){
  h+='<br>לא מצאתי מסלול סקי שמחבר ביניכם (אחד מכם כנראה בכפר, במבנה או מחוץ למסלולים). אפשר ללכת ברגל:';
 }
 h+=`<br><a class="as-btn" href="${mapsNav(l)}" target="_blank" rel="noopener">נווט בהליכה בגוגל מפות</a>`;
 return h;
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-route]');if(!b)return;const p=S.people.find(x=>x.id===b.dataset.route);if(p){say('איך מגיעים ל'+esc(personName(p.id))+' בסקי?','u');liveCard(()=>routeHtml(p))}});

/* ---------- הכוונות ---------- */
const needMe=()=>S.me?null:needLogin;
const INTENTS=[
 {re:/חירום|sos|עזרה|הצלה|פציעה|נפצעתי|נפצע|תאונה|אמבולנס|מד"?א|פצוע|ביטוח|הצלבה/,run:()=>
  `<b>🆘 חירום בהר</b>${row('112','חירום אירופי, עובד מכל סלולרי גם בלי כרטיס של המפעיל המקומי')}${row('15','SAMU, שירות רפואי דחוף בצרפת')}${row('18','כבאים והצלה (Pompiers)')}<small>בהר, הדרך הכי מהירה היא לעצור גולש אחר, או להודיע לצוות מעלית. בטלפון חייגו 112 וציינו שם פיסטה או מעלית. לפני הטיול בדקו שהביטוח מכסה סקי והצלה במסוק. ובאזור האישי יש כפתור SOS לשיתוף מיקום עם הקבוצה.</small>`},
 {re:/איפה כולם|איפה החבר|איפה הקבוצה|מי איפה|מיקום חברים|מיקום של כולם|איפה כל/,run:async()=>{
  if(WXm.isShabbat())return '🕯️ שבת: אין שיתוף מיקום.';
  if(!S.me)return needLogin;
  const arr=S.people.filter(p=>S.loc[p.id]&&p.id!==S.me.pid);
  if(!arr.length)return 'אף אחד לא משתף מיקום כרגע. כל אחד צריך להפעיל "שיתוף מיקום" באזור האישי.';
  liveCard(async()=>{
   try{await loadRouter()}catch(e){}
   const me=await myPos();
   return '<b>📍 איפה כולם</b>'+S.people.filter(p=>p.id!==S.me.pid).map(p=>{const l=S.loc[p.id];if(!l)return row(personName(p.id),'לא משתף מיקום');
    const w=describeWhere(l)[0]||'';return row(personName(p.id),(l.sos?'🆘 ':'')+ago(GOT(l.ts))+(me?' · '+dm(hav(me,l))+' '+dirName(bearing(me,l)):'')+(w?' · '+w:''))}).join('')});
  return null}},
 {re:/זמני שבת|מתי נכנסת שבת|מתי יוצאת שבת|הדלקת נרות|צאת שבת|הבדלה|כניסת שבת|מתי שבת|שבת נכנסת|שבת יוצאת/,run:()=>{
  const c=Date.parse('2027-01-08T15:50:00Z'),n=Date.now(),d=c-n;
  let h='<b>🕯️ זמני שבת בואל טורנס</b>'+row('16:50','הדלקת נרות, שישי 8.1')+row('18:00','צאת שבת, שבת 9.1');
  if(d>0){const dd=Math.floor(d/864e5),hh=Math.floor(d%864e5/36e5),mm=Math.floor(d%36e5/6e4);h+=`<small>עד הדלקת נרות: ${dd?dd+' ימים, ':''}${hh} שעות ו-${mm} דקות.</small>`}
  return h+'<small>לפי Hebcal. ההרים חוסמים את האופק, ולכן כדאי לשאול את הרב.</small>'}},
 {re:/(?:^| )[בלה]?(?:מזג|תחזית|שלג|גשם|קר|חם|רוח|שמש|טמפרטורה|מעונן|ערפל|מעלות)(?: |$)/,run:async q=>{
  const p=pickDay(q);let date;
  if(p.n)date='2027-01-'+pad(p.n);else date=WXm.parisDate(new Date(Date.now()+(/מחרתיים/.test(q)?2:/מחר/.test(q)?1:0)*864e5));
  let data;try{data=await WXm.load()}catch(e){return 'לא הצלחתי לטעון תחזית כרגע.'}
  const keys=Object.keys(data);
  const card=(w,n)=>{const [ic,nm]=WXm.info(w.code),a=WXm.advice(w,n);const col={great:'#35c27a',ok:'#ffd000',rough:'#ff6b5e'}[a.rate];
   return `<b>${ic} ${esc(nm)}</b> <span class="as-rate" style="background:${col}">${a.label}</span><br>${Math.round(w.max)}° / ${Math.round(w.min)}° · ❄ ${w.snow.toFixed(0)} ס״מ חדשים${w.depth!=null?' · מצע ~'+w.depth+' ס״מ':''} · רוח ${Math.round(w.wind)} (נשיפות ${Math.round(w.gust)}) קמ״ש${a.tips.map(t=>`<div class="as-tip">${esc(t)}</div>`).join('')}`};
  if(p.n){const w=data['2027-01-'+pad(p.n)];
   if(!w)return `התחזית ליום ${day(p.n).w} ${p.n}.1 עוד לא זמינה. היא מגיעה עד 16 יום קדימה, והיום האחרון כרגע הוא ${keys[keys.length-1].slice(8)}.${keys[keys.length-1].slice(5,7)}.`;
   return '<b>'+esc(dtitle(day(p.n)))+'</b><br>'+card(w,p.n)}
  const w=data[date];if(!w)return 'אין תחזית לתאריך הזה.';
  const tn=+date.slice(8);const trip=date.startsWith('2027-01')&&day(tn)?tn:null;
  const tripDays=keys.filter(k=>k>='2027-01-07'&&k<='2027-01-14');
  let h='<b>'+date.slice(8)+'.'+date.slice(5,7)+'</b><br>'+card(w,trip);
  if(WXm.phase()==='before'){h+=tripDays.length?'<small>ימי הטיול שכבר בתחזית: '+tripDays.map(k=>+k.slice(8)+'.1').join(', ')+'. שאלו למשל "מה מזג האוויר ב-8".</small>':'<small>ימי הטיול עוד לא נכנסו לטווח התחזית (16 יום).</small>'}
  return h}},
 {re:/מתי קמים|מתעוררים|ארוחת בוקר|מתי יוצאים|מתי מתחילים|שעת יציאה|מתי גולשים|מתי הולכים|שעת התעוררות|(?:^| )ב?בוקר/,run:q=>{
  const p=pickDay(q);if(p.n){const d=day(p.n);return dayCard(d,(s,i)=>d.slots.indexOf(s)<2,'בוקר ב'+dtitle(d))+'<small>בדרך כלל ישנים עד 11. רק בימי נסיעה, שבת וחזרה הביתה קמים מוקדם.</small>'}
  if(p.out)return esc(dayHint(p));
  return '<b>⏰ הקמה והיציאה להר</b>'+dayList().map(d=>row(d.n+'.1',(d.slots[0]?d.slots[0][0]+' · '+d.slots[0][1]:''))).join('')+'<small>בדרך כלל ישנים עד 11. אפשר לשאול למשל "מתי קמים מחר".</small>'}},
 {re:/ארוחת ערב|לאכול בערב|אוכלים בערב|מה אוכלים בערב|לארוחת ערב|סעודה|סעודת|ראקלט|פונדו|ארוחה חגיגית/,run:q=>byDays(q,dinnerPred,'לא מצאתי ארוחת ערב בתוכנית.')},
 {re:/צהריים|צהרים|צוהריים|לאכול|אוכלים|(?:^| )אוכל(?: |$)|מסעדה|כשר|כשרות|רעב/,run:q=>byDays(q,lunchPred,'לא מצאתי ארוחת צהריים בתוכנית.')+'<small>מי שמקפיד על כשרות מביא אוכל או מזמין מראש, כמו שכתוב בתוכנית.</small>'},
 {re:/(?:^| )בר(?: |$)|ברים|מועדון|פאב|לילה|לצאת|יוצאים|אפרס|folie|פולי/,run:async q=>{
  const p=pickDay(q);
  if(p.n===8||(p.n===9&&/לילה|שבת/.test(q)&&WXm.isShabbat()))return '🕯️ בליל שבת (שישי 8.1) ובשבת עד 18:00 אין יציאות. חיי הלילה חוזרים במוצאי שבת.';
  const poi=await ensurePoi();const area=p.n===7?'men':'vt';
  const arr=poi.filter(x=>x.a===area&&x.k!=='fd').slice(0,8);
  let h=p.n?dayCard(day(p.n),barPred,'ערב ב'+dtitle(day(p.n))):'<b>🍺 חיי לילה</b>'+dayList().filter(d=>d.slots.some(barPred)).map(d=>row(d.n+'.1',d.slots.filter(barPred).map(s=>s[0]+' '+s[1]).join(' · '))).join('');
  h+=`<br><b>${p.n===7?'Les Menuires':'Val Thorens'}</b>`+arr.map(x=>row({club:'🎧',pub:'🍺',bar:'🍸'}[x.k]||'',x.n+(x.h?' · '+x.h:' · שעות לא ידועות'))).join('');
  return h+'<small>לפי OpenStreetMap. כשרות וסוגי משקאות צריך לבדוק מול כל מקום. בדף הראשי יש מפה עם כולם.</small>'}},
 {re:/מעלית|מעליות|רכבל|גונדולה|נסגר|מעלית אחרונה|סגירה/,run:()=>{
  const rows=dayList().map(d=>{const s=d.slots.filter(x=>/נסגרות|המעלית האחרונה/.test(x[1]));return s.length?row(d.n+'.1',s.map(x=>x[0]+' · '+x[1]).join(' · ')):''}).join('');
  return `<b>🚠 סגירת המעליות</b><br>לפי התוכנית, המעליות נסגרות בערך ב-16:30, ולכן חייבים לחזור לעמק שלנו לפני.${rows}<small>מצב הפתיחה בזמן אמת של המעליות אינו אצלי. בודקים אותו באתרים הרשמיים: <a href="https://www.valthorens.com" target="_blank" rel="noopener">valthorens.com</a> · <a href="https://www.les3vallees.com" target="_blank" rel="noopener">les3vallees.com</a></small>`}},
 {re:/ישנים|לינה|מלון|דירה|כתובת|צ.?ק ?אין|צ.?ק ?אאוט|jetay|balcons|בלקונס|ז.?טה|אירוח/,run:q=>{
  const t=WXm.tripDay();let w=(/jetay|ז.?טה/.test(q))?'j':(/balcons|בלקונס/.test(q))?'b':null;
  if(!w&&t!=null)w=(t<9||(t===9&&new Date().getHours()<19))?'j':'b';
  const J=row('🏨 Le Jetay','Rue des Oiseaux, Les Fontanettes, Les Menuires. חמישי 7.1 עד מוצאי שבת. הרכבלים הקרובים (Roc 1, Menuires, Pointe de la Masse) במרחק 230 עד 470 מ׳.'),
   B=row('🏨 Les Balcons de Val Thorens ★4','321 Rue des Balcons, 73440 Val Thorens. ממוצאי שבת 9.1 עד חמישי 14.1. קבלה 24 שעות, שאטל חינם, צ׳ק-אין מ-17:00 וצ׳ק-אאוט עד 10:00.');
  return '<b>איפה ישנים</b>'+(w==='j'?J:w==='b'?B:J+B)+(w?'':'<small>במוצאי שבת עוברים בין המקומות.</small>')}},
 {re:/ליון|טיסה|שדה תעופה|נחיתה|איך מגיעים לואל|נסיעה|הסעה|(?:^| )רכב(?: |$)|לנחות/,run:()=>{
  const sl=(n,re)=>day(n).slots.filter(x=>re.test(x[1])||re.test(x[0])).map(x=>row(n+'.1 · '+x[0],x[1])).join('');
  return '<b>✈️ טיסות ונסיעות</b>'+sl(7,/ליון|נסיעה|נחיתה|הסעה/)+sl(14,/נסיעה|טיסה|ליון/)+'<small>ליון עד לה מנוויר כ-3 עד 3.5 שעות, והחזרה 3.5 עד 4 שעות, תלוי בפקקים.</small>'}},
 {re:/סקי ?פס|(?:^| )פס(?: |$)|שכירות ציוד|ציוד סקי|חנות|שיעור|esf|קסדה|מפולות/,run:q=>{
  const rows=dayList().map(d=>{const s=d.slots.filter(x=>/פס 3|סקי פס|ציוד סקי|חנות|מחזירים ציוד|ציוד/.test(x[1]));return s.length?row(d.n+'.1 · '+s[0][0],s[0][1]):''}).join('');
  return '<b>🎿 פס וציוד</b>'+rows+'<small>כדאי לקנות פס 3 עמקים מראש אונליין. קסדה חובה, ואם מישהו יורד מחוץ למסלולים, ציוד מפולות הוא תנאי להצטרפות.</small>'}},
 {re:/מה חסר|ארוז|לארוז|רשימת ציוד|מה לקחת|מה צריך להביא|מה להביא/,run:()=>{
  const cats=(S.pack&&S.pack.cats&&S.pack.cats.length?S.pack.cats:(typeof PACK_DEFAULT!=='undefined'?PACK_DEFAULT:[]));
  if(!S.me)return '<b>🎒 מה לוקחים</b>'+cats.map(c=>row(c.n,c.items.join(', '))).join('')+'<small>אחרי כניסה לאזור האישי אגיד לך בדיוק מה עוד חסר לך.</small>';
  const done=(S.checks&&S.checks.done)||{},ex=(S.checks&&S.checks.extra)||[];
  const miss=cats.flatMap(c=>c.items.filter(t=>!done[itemKey(t)]).map(t=>[c.n,t]));
  const mex=ex.filter(x=>!x.d).map(x=>x.t);
  if(!miss.length&&!mex.length)return '🎉 הכול ארוז. מוכן לטיסה!';
  const by={};miss.forEach(([c,t])=>(by[c]=by[c]||[]).push(t));
  return '<b>🎒 מה עוד חסר לך</b>'+Object.keys(by).map(c=>row(c,by[c].join(', '))).join('')+(mex.length?row('הדברים שלי',mex.join(', ')):'')+'<small>מסמנים באזור האישי. שם יש גם המלצות לפי הפרופיל שלך ומזג האוויר.</small>'}},
 {re:/חייב|חובות|הוצאות|כסף|שילמתי|מגיע לי|לשלם|חלוקת|התחשבנות|קופה/,run:()=>{
  if(!S.me)return needLogin;
  if(!S.exps.length)return 'עוד לא נרשמו הוצאות. מוסיפים באזור האישי, בכרטיס "הוצאות משותפות".';
  const net=Split.balances(S.exps),set=Split.settle(net),nm=pid=>{const p=S.people.find(x=>x.id===pid);return p?(p.k||p.n):'?'};
  const mine=net[S.me.pid]||0,total=S.exps.reduce((a,e)=>a+e.amt,0);
  let h=`<b>💶 התחשבנות</b><br>סך ההוצאות: <b>${total.toFixed(2)} €</b><br>`;
  h+=Math.abs(mine)<0.01?'אתה מאוזן, לא חייב ולא מגיע לך כלום.':mine>0?`מגיעים לך <b>${mine.toFixed(2)} €</b>`:`אתה חייב <b>${(-mine).toFixed(2)} €</b>`;
  const my=set.filter(x=>x.from===S.me.pid||x.to===S.me.pid);
  return h+my.map(x=>row(x.from===S.me.pid?'לשלם':'לקבל',(x.from===S.me.pid?nm(x.to):nm(x.from))+' · '+x.amt.toFixed(2)+' €')).join('')}},
 {re:/הצבעה|הצבעות|סקר|לבחור|מצביעים|הצביע/,run:()=>{
  if(!S.me)return needLogin;
  const open=S.polls.filter(p=>!p.closed);
  if(!open.length)return 'אין הצבעות פתוחות. אפשר לפתוח באזור האישי.';
  return '<b>🗳️ הצבעות פתוחות</b>'+open.map(p=>{const c=p.opts.map(()=>0);S.votes.forEach(v=>{const i=v.v&&v.v[p.id];if(i!=null&&c[i]!=null)c[i]++});
   const mine=(S.votes.find(v=>v.uid===S.me.uid)||{v:{}}).v[p.id];const top=c.indexOf(Math.max(...c));
   return row(p.q,(Math.max(...c)?'מוביל: '+p.opts[top]+' ('+c[top]+')':'עוד אין קולות')+(mine==null?' · עוד לא הצבעת':' · הצבעת: '+p.opts[mine]))}).join('')+'<small>מצביעים באזור האישי.</small>'}},
 {re:/מי גולש|הכי הרבה|לוח|טבלה|מקום ראשון|מוביל|מנצח|שיא|מהירות|קמ"ש|קילומטרים|סיכום הטיול/,run:async()=>{
  let docs=[];try{docs=(await getDocs(collection(db,'skipub'))).docs.map(d=>d.data())}catch(e){return 'לא הצלחתי לטעון את לוח הגלישה.'}
  const rows=docs.map(p=>{let km=0,rn=0,v=0,mx=0;Object.values(p.days||{}).forEach(d=>{km+=d.rk||0;rn+=d.rn||0;v+=d.v||0;if(d.mx>mx)mx=d.mx});return{n:p.name,km,rn,v,mx}}).filter(r=>r.rn>0).sort((a,b)=>b.km-a.km);
  if(!rows.length)return 'עוד אין נתוני גלישה. הם מתחילים להופיע כשרושמים באזור האישי.';
  const med=['🥇','🥈','🥉'];
  const fast=rows.slice().sort((a,b)=>b.mx-a.mx)[0];
  return '<b>🏆 לוח הגלישה</b>'+rows.slice(0,5).map((r,i)=>row(med[i]||i+1,r.n+' · '+r.km.toFixed(1)+' ק״מ · '+r.rn+' ירידות')).join('')+(fast&&fast.mx?`<small>הכי מהיר: ${esc(fast.n)} עם ${fast.mx} קמ״ש.</small>`:'')}},
 {re:/כמה זמן|עד הטיול|ספירה|ימים לטיול|כמה ימים|נשאר/,run:()=>{
  const d=Date.parse('2027-01-07T00:00:00+01:00')-Date.now();
  if(d<=0)return WXm.phase()==='during'?'הטיול כבר התחיל! 🎿':'הטיול כבר נגמר. מתכננים את השנה הבאה?';
  return `⏳ עד הטיול: <b>${Math.floor(d/864e5)}</b> ימים, ${Math.floor(d%864e5/36e5)} שעות ו-${Math.floor(d%36e5/6e4)} דקות.`}},
 {re:/תוכנית|לוז|לו"ז|מה עושים|מה יש|מה מתוכנן|תכנון|מה היום|מה מחר|סדר יום|מה בתוכנית/,run:q=>{
  const p=pickDay(q);
  if(p.n){const d=day(p.n);return dayCard(d)+(d.m?`<small>🎯 משימה: ${esc(d.m)}</small>`:'')+(d.notes?`<small>הערה: ${esc(d.notes)}</small>`:'')}
  if(p.out)return esc(dayHint(p));
  return (p.notStarted?esc(dayHint(p))+'<br>':'')+'<b>הימים בתוכנית</b>'+dayList().map(d=>row(d.n+'.1 '+d.w,d.t)).join('')+'<small>שאלו למשל "מה התוכנית ביום שלישי" או "מה עושים ב-12".</small>'}},
];
/* בדיקת חבר + שאלות מיקום */
const ROUTE_RE=/איך מגיעים|איך אני מגיע|איך מגיע|איך להגיע|לנווט|נווט|ניווט|להגיע אל|להגיע ל|מסלול אל|דרך אל|כיוון/;
const WHERE_RE=/איפה|מיקום|נמצא|נמצאת|עכשיו|כרגע|מרחק|קרוב|רחוק/;

function fallback(q){
 const stop=new Set(['מה','איך','מתי','איפה','האם','יש','את','של','על','עם','אל','זה','זאת','לי','לנו','אני','אנחנו','הוא','היא','כל','גם','או','אם','לא','כן','אבל','רק','כמה']);
 const toks=q.split(' ').map(w=>w.replace(/^[בלהוכמש]+(?=.{3,})/,'')).filter(w=>w.length>=3&&!stop.has(w));
 const hits=[];
 dayList().forEach(d=>{
  const meta=norm([d.t,d.s,d.st,d.m,d.notes].join(' '));
  toks.forEach(()=>0);
  const ms=toks.filter(t=>meta.includes(t)).length;
  if(ms)hits.push({sc:ms*1.5,html:`<div class="as-row"><b>${esc(dtitle(d))}</b> ${esc(d.s)}</div>`});
  d.slots.forEach(s=>{const t=norm(s[0]+' '+s[1]),sc=toks.filter(w=>t.includes(w)).length;if(sc)hits.push({sc,html:row(d.n+'.1 · '+s[0],s[1])})});
 });
 hits.sort((a,b)=>b.sc-a.sc);
 if(!hits.length)return 'לא הבנתי 🤔 אני עונה על שאלות על התוכנית, מזג אוויר, שבת, לינה, ברים, וגם איפה החברים (אחרי כניסה לאזור האישי). נסו אחת מהשאלות למטה.';
 return '<b>מצאתי בתוכנית:</b>'+hits.slice(0,4).map(h=>h.html).join('');
}

async function answer(raw){
 const q=norm(raw);
 const person=findPerson(q);
 if(person&&(ROUTE_RE.test(q)||WHERE_RE.test(q)||!INTENTS.some(i=>i.re.test(q)))){
  if(WXm.isShabbat())return '🕯️ שבת: אין שיתוף מיקום, ולכן אין לי איפה לחפש.';
  if(!S.me)return needLogin;
  if(S.me.pid===person.id)return 'זה אתה 🙂 המיקום שלך נראה במפות של הטלפון.';
  const isRoute=ROUTE_RE.test(q);
  await liveCard(()=>isRoute?routeHtml(person):whereHtml(person));
  if(isRoute)startWatch();
  return null;
 }
 for(const i of INTENTS){if(i.re.test(q)){const r=await i.run(q);return r}}
 return fallback(q);
}
async function ask(text){
 say(esc(text),'u');
 const t=document.createElement('div');t.className='as-m b';t.textContent='...';log.appendChild(t);log.scrollTop=log.scrollHeight;
 let r;try{r=await answer(text)}catch(e){r='משהו השתבש, נסו שוב.'}
 t.remove();
 if(r)say(r,'b');
 log.scrollTop=log.scrollHeight;
}
