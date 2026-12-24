/* מנוע ניתוב: בונה מסלול בין נקודות לפי גרף מעליות ופיסטות מ-OpenStreetMap, לפי רמת קושי מרבית. */
const Router=(()=>{
 let G=null,adj=null;
 const DL='gbrk';
 const hav=(a,b)=>{const R=6371000,r=Math.PI/180,dp=(b[0]-a[0])*r,dl=(b[1]-a[1])*r,h=Math.sin(dp/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dl/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
 async function load(url){
  G=await (await fetch(url||'data/graph.json')).json();
  adj=Array.from({length:G.n.length},()=>[]);
  G.e.forEach(e=>adj[e[0]].push([e[1],e[2]/10,e[3]]));
  return G;
 }
 class Heap{constructor(){this.a=[]}
  push(k,v){const a=this.a;a.push([k,v]);let i=a.length-1;while(i>0){const p=(i-1)>>1;if(a[p][0]<=a[i][0])break;[a[p],a[i]]=[a[i],a[p]];i=p}}
  pop(){const a=this.a,t=a[0],l=a.pop();if(a.length){a[0]=l;let i=0;for(;;){let m=i,x=2*i+1,y=x+1;if(x<a.length&&a[x][0]<a[m][0])m=x;if(y<a.length&&a[y][0]<a[m][0])m=y;if(m===i)break;[a[m],a[i]]=[a[i],a[m]];i=m}}return t}
  get size(){return this.a.length}}
 function dij(src,dst,maxDif){
  const n=G.n.length,dist=new Float64Array(n).fill(1e18),pu=new Int32Array(n).fill(-1),pi=new Int32Array(n).fill(-2),pc=new Float64Array(n);
  dist[src]=0;const q=new Heap();q.push(0,src);
  while(q.size){const [d,u]=q.pop();if(u===dst)break;if(d>dist[u])continue;
   for(const [v,c,i] of adj[u]){
    if(i>=0){const f=G.f[i];if(f[0]===1&&f[1]>maxDif)continue}
    const lift=i>=0&&G.f[i][0]===0;
    const extra=lift&&(pu[u]===-1||pi[u]!==i)?90:0;
    const nd=d+c+extra;
    if(nd<dist[v]){dist[v]=nd;pu[v]=u;pi[v]=i;pc[v]=c;q.push(nd,v)}}}
  if(dist[dst]>=1e17)return null;
  const path=[];let x=dst;while(x!==src){path.push({u:pu[x],v:x,i:pi[x],c:pc[x]});x=pu[x]}
  path.reverse();return {cost:dist[dst],path};
 }
 function rdp(p,eps){
  if(p.length<3)return p;const a=p[0],b=p[p.length-1],ky=111320,kx=111320*Math.cos(a[0]*Math.PI/180);
  const ax=a[1]*kx,ay=a[0]*ky,dx=b[1]*kx-ax,dy=b[0]*ky-ay,L2=dx*dx+dy*dy;
  const dist=q=>{const px=q[1]*kx,py=q[0]*ky;if(!L2)return Math.hypot(px-ax,py-ay);const t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/L2));return Math.hypot(px-(ax+t*dx),py-(ay+t*dy))};
  let m=1,md=-1;for(let i=1;i<p.length-1;i++){const d=dist(p[i]);if(d>md){md=d;m=i}}
  if(md>eps)return rdp(p.slice(0,m+1),eps).slice(0,-1).concat(rdp(p.slice(m),eps));
  return [a,b];
 }
 /* stops: מערך של אינדקסי צמתים. מחזיר מקטע בפורמט של routes.json, או null אם אין דרך */
 function build(stops,maxDif,label,time){
  let path=[],tot=0;
  for(let k=0;k<stops.length-1;k++){const r=dij(stops[k],stops[k+1],maxDif);if(!r)return null;tot+=r.cost;path=path.concat(r.path)}
  if(!path.length)return null;
  const N=G.n,steps=[],coords=[N[path[0].u]];
  for(const {u,v,i,c} of path){
   coords.push(N[v]);const f=i>=0?G.f[i]:null,d=hav(N[u],N[v]);
   if(!f){if(steps.length)steps[steps.length-1].len+=d;continue}
   const nm=f[2];
   if(f[0]===0){const l=steps[steps.length-1];
    if(l&&l.i===i){l.len+=d;l.min+=c/60}else steps.push({i,t:'lift',name:nm,type:f[1],len:d,min:c/60})}
   else{const dl=DL[f[1]],l=steps[steps.length-1];
    if(l&&l.t==='piste'&&(l.name===nm||nm==='')){l.len+=d;l.min+=c/60;if(dl==='k'||(dl==='r'&&'gb'.includes(l.d)))l.d=dl}
    else if(nm===''&&l&&d<300){l.len+=d;l.min+=c/60}
    else steps.push({i,t:'piste',name:nm||'מעבר',d:dl,len:d,min:c/60})}
  }
  const out=[];
  for(const s of steps){const l=out[out.length-1];
   if(l&&l.t==='piste'&&s.t==='piste'&&l.name===s.name){l.len+=s.len;l.min+=s.min}else out.push(s)}
  const ski=out.filter(s=>s.t==='piste').reduce((a,s)=>a+s.len,0)/1000;
  const pl=coords.map(p=>[Math.round(p[0]*1e5)/1e5,Math.round(p[1]*1e5)/1e5]);
  return {label,time,min:Math.round(tot/60),ski_km:Math.round(ski*10)/10,lifts:out.filter(s=>s.t==='lift').length,
   steps:out.map(s=>({t:s.t,name:s.name,type:s.type||null,d:s.d||null,len:Math.round(s.len),min:Math.round(s.min*10)/10})),
   coords:rdp(pl,4)};
 }
 const LEVELS=[{k:'blue',max:1,name:'קל: ירוק וכחול'},{k:'red',max:2,name:'בינוני: עד אדום'},{k:'black',max:3,name:'קשה: כולל שחור'}];
 /* מחזיר עד 3 חלופות (לפי רמת קושי), בלי כפילויות */
 function alternatives(stops,label,time){
  const seen=new Set(),res=[];
  for(const L of LEVELS){
   const s=build(stops,L.max,label,time);
   if(!s){res.push({level:L,seg:null});continue}
   const sig=s.steps.map(x=>x.name).join('|');
   if(seen.has(sig)){res.push({level:L,seg:null,same:true});continue}
   seen.add(sig);res.push({level:L,seg:s});
  }
  return res;
 }
 function nearest(lat,lon,maxM){let b=-1,bd=1e9;G.n.forEach((p,i)=>{const d=hav([lat,lon],p);if(d<bd){bd=d;b=i}});return bd<=maxM?b:-1}
 const lifts=()=>G.f.map((f,i)=>({i,type:f[1],name:f[2],bot:f[3],top:f[4],kind:f[0]})).filter(f=>f.kind===0&&f.name&&f.name!=='?');
 return {load,build,alternatives,nearest,lifts,get G(){return G},hav};
})();
