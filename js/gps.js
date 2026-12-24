/* GPS: מסנן נקודות ומפצל ירידות (גלישה) ומעליות לפי שינוי גובה, ומחשב לכל קטע זמנים, ירידה אנכית ומהירויות. */
window.GPS=(function(){
 const R=6371000,rad=x=>x*Math.PI/180;
 function dist(a,b){const dl=rad(b.lat-a.lat),dn=rad(b.lon-a.lon),x=Math.sin(dl/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
 // pts: [{lat,lon,alt,ts(ms),acc?}] -> [{t,km,a,b,v,mx,av,mn,h}]
 //  a/b התחלה וסיום (ms), v ירידה אנכית במטרים (או עלייה במעלית), mx/av/mn קמ"ש, h גובה מקסימלי
 function segments(pts){
  const k=[];
  for(const p of pts){
   if(p.acc!=null&&p.acc>35)continue;
   if(p.alt==null||isNaN(p.alt))continue;
   const l=k[k.length-1];
   if(!l||dist(l,p)>=12)k.push({lat:p.lat,lon:p.lon,alt:p.alt,ts:p.ts||null});
  }
  const W=3,sm=k.map((p,i)=>{let s=0,n=0;for(let j=Math.max(0,i-W);j<=Math.min(k.length-1,i+W);j++){s+=k[j].alt;n++}return s/n});
  // מהירות רגעית לכל צעד (קמ"ש), מוחלקת על 3 צעדים
  const st=k.map((p,i)=>{if(!i||!p.ts||!k[i-1].ts)return null;const dt=(p.ts-k[i-1].ts)/1000;return dt>0.5?dist(k[i-1],p)/dt*3.6:null});
  const spd=st.map((_,i)=>{const w=[st[i-1],st[i],st[i+1]].filter(x=>x!=null);return w.length?w.reduce((a,b)=>a+b,0)/w.length:null});
  const segs=[];let cur=null,state=null;
  for(let i=1;i<k.length;i++){
   const d=dist(k[i-1],k[i]);if(d>400)continue;
   const trend=sm[i]-sm[Math.max(0,i-5)];
   if(trend<-2.5)state='run';else if(trend>2.5)state='lift';
   else if(!state)continue;
   if(!cur||cur.t!==state){cur={t:state,m:0,a:k[i-1].ts,b:null,up:0,dn:0,sp:[],h:k[i-1].alt};segs.push(cur)}
   cur.m+=d;cur.b=k[i].ts;
   const dz=sm[i]-sm[i-1];if(dz>0)cur.up+=dz;else cur.dn-=dz;
   if(k[i].alt>cur.h)cur.h=k[i].alt;
   if(spd[i]!=null&&spd[i]<150)cur.sp.push(spd[i]);
  }
  return segs.filter(s=>s.m>=150).map(s=>{
   const km=Math.round(s.m/100)/10,o={t:s.t,km};
   if(s.a&&s.b&&s.b>s.a){o.a=s.a;o.b=s.b;o.av=Math.round(s.m/((s.b-s.a)/1000)*3.6*10)/10}
   o.v=Math.round(s.t==='run'?s.dn:s.up);o.h=Math.round(s.h);
   if(s.sp.length){const srt=s.sp.slice().sort((x,y)=>x-y),mv=srt.filter(x=>x>=3);
    o.mx=Math.round(srt[Math.min(srt.length-1,Math.floor(srt.length*.98))]*10)/10; // אחוזון 98 נגד קפיצות GPS
    if(mv.length)o.mn=Math.round(mv[0]*10)/10}
   return o}).filter(s=>s.km>0);
 }
 function parseGPX(txt){
  const d=new DOMParser().parseFromString(txt,'application/xml'),out=[];
  d.querySelectorAll('trkpt').forEach(e=>{const ele=e.querySelector('ele'),tm=e.querySelector('time');out.push({lat:+e.getAttribute('lat'),lon:+e.getAttribute('lon'),alt:ele?+ele.textContent:null,ts:tm?Date.parse(tm.textContent):null})});
  return out;
 }
 return{segments,parseGPX,dist};
})();
