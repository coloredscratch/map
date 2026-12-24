'use strict';
const $=id=>document.getElementById(id), tap=(id,fn)=>$(id).onclick=fn;
const glyph={
 search:'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
 erase:'M7 7l10 10M7 17L17 7',cancel:'M7 7l10 10M7 17L17 7',
 gps:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v4m0 14v4M1 12h4m14 0h4M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 orientation:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M15.4 8.6Q17 7 16.2 9.2L14 14L9 16.3Q7 17 8 15L10 10Z',
 less:'M4 12h16',more:'M4 12h16M12 4v16',
 full:'M3 9V7Q3 3 7 3H9M15 3H17Q21 3 21 7V9M21 15V17Q21 21 17 21H15M9 21H7Q3 21 3 17V15',
 about:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M11 11h1v5m-1 0h2m-1-9v.3',
 go:'M3.9 10.1 19 3.5Q21.7 2.3 20.5 5L14 20.1Q12.9 22.3 12 20L10.2 15Q10 14 9 13.7L4 12Q1.7 11.2 3.9 10.1Z',pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0'
}
function icon(k){return '<svg fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyph[k]+'"/></svg>'}
for(const k in glyph)if($(k)){$(k).innerHTML=icon(k);$(k).title=$(k).ariaLabel}
let toastId;
function toast(s){$('message').textContent=s;clearTimeout(toastId);toastId=setTimeout(()=>$('message').textContent='',4200)}
const sheet=$('sheet'),input=$('query');
function panel(on){
 document.body.classList.toggle('open',on);sheet.inert=!on;$('grip').setAttribute('aria-expanded',String(on));
 if(!on)input.blur();else sheet.scrollTop=0
}
for(let k of ['grip','handle']){
 let el=$(k),start,drag=false,opening=k==='grip';
 el.onpointerdown=e=>{start={y:e.clientY,t:performance.now()};drag=false;el.setPointerCapture(e.pointerId)};
 el.onpointermove=e=>{
  if(!start)return;
  const dy=e.clientY-start.y;if(Math.abs(dy)<5&&!drag)return;
  drag=true;let height=sheet.offsetHeight+28,offset=(opening?height:0)+dy;
  sheet.style.transition='none';sheet.style.transform='translate(-50%,'+(offset<0?offset*.1:Math.min(offset,height))+'px)';
 };
 el.onpointerup=el.onpointercancel=e=>{
  if(!start)return;let dy=e.clientY-start.y;
  let moved=e.type!='pointercancel'&&(Math.abs(dy)>42||Math.abs(dy)>12&&Math.abs(dy)/(performance.now()-start.t)>.42);
  sheet.style.transition='';sheet.style.transform='';if(drag)panel(moved?dy<0:!opening);start=null
 };
 el.onclick=e=>{if(!drag||e.detail===0)panel(opening)}
}
tap('shade',()=>panel(false));tap('end',()=>panel(true));tap('about',()=>{$('help').hidden=!$('help').hidden;if(!$('help').hidden)$('help').scrollIntoView({block:'nearest'})});
onkeydown=e=>{if(e.key==='Escape')panel(false)};
let dark,position=null,dest=null,route=[],heading=0,northUp=false,follow=true,watch=null,ready=false,seq=0,queued=false,zoom=18.45,map,routeIndex=0;
const deg=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function palette(){
 let h=new Date().getHours(),n=h<7||h>=19;if(n===dark)return;
 dark=n;document.body.classList.toggle('night',n);
 document.querySelector('meta[name=theme-color]').content=n?'#19192e':'#c6c0b6';
 if(ready)paint()
}
palette();setInterval(palette,30000);document.addEventListener('visibilitychange',palette);
const tones={land:['#c0bab0','#19192f'],green:['#98b094','#31454b'],parks:['#a1b79b','#324b50'],water:['#91aabc','#293854'],river:['#91aabc','#293854'],edge:['#d4cbbb','#39394f'],road:['#e5daca','#494962']};
function paint(){for(let k of ['parks','water','green'])map.setPaintProperty(k+'Round','line-color',tones[k][+dark]);for(let k of ['road','edge'])map.setPaintProperty(k+'Smooth','line-color',tones[k][+dark]);for(let id in tones)map.setPaintProperty(id,['road','edge','river'].includes(id)?'line-color':id==='land'?'background-color':'fill-color',tones[id][+dark])}
const lineLayout={'line-join':'round','line-cap':'round'};
const layers=[{id:'land',type:'background',paint:{'background-color':tones.land[+dark]}}];
for(let [id,source] of [['green','landcover'],['parks','landuse'],['water','water'],['river','waterway']]){
 const a={id,source:'osm','source-layer':source,type:'fill',paint:{'fill-color':tones[id][+dark]}};
 if(id==='parks')a.filter=['in','class','park','grass','cemetery','recreation_ground','village_green','garden','forest','meadow'];
 if(id==='river')Object.assign(a,{type:'line',layout:lineLayout,paint:{'line-color':tones.river[+dark],'line-width':['interpolate',['linear'],['zoom'],12,1,19,10]}});
 layers.push(a)
}
for(const polygon of layers.filter(l=>l.type==='fill')){
 const {id,paint,type,...base}=polygon;
 layers.push({...base,id:id+'Round',type:'line',layout:lineLayout,paint:{'line-color':tones[id][+dark],'line-width':['interpolate',['linear'],['zoom'],13,1,19,9],'line-blur':1.5}})
}
const classes=['motorway','trunk','primary','secondary','tertiary','minor','service','residential','living_street','unclassified','busway','raceway'];
const factor=['match',['get','class'],['motorway','trunk','primary'],1.36,['secondary','tertiary'],1.15,'service',.58,.96];
for(let id of ['edge','road']){
 const w=['interpolate',['exponential',1.74],['zoom']];
 for(let [z,v] of [[9,1],[13,4],[15,14],[17,55],[18,104],[19,192],[20,355]])w.push(z,['+',id==='edge'?2:0,['*',v,factor]]);
 layers.push({id,type:'line',source:'osm','source-layer':'transportation',filter:['all',['==','$type','LineString'],['in','class',...classes]],layout:lineLayout,paint:{'line-color':tones[id][+dark],'line-width':w,'line-blur':id==='edge'?1.7:.7}})
}
const empty=()=>({type:'FeatureCollection',features:[]});
for(const layer of layers.filter(l=>l.id==='edge'||l.id==='road')){
 const {filter,['source-layer']:unused,...other}=layer;
 layers.push({...other,id:layer.id+'Smooth',source:'curves',layout:{...lineLayout,visibility:'none'}})
}
// Display geometry only. Distances and route progress use the original line.
function mix(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]}
function roundLine(points,radius){
 if(points.length<3)return points;
 const out=[points[0]];
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1],u=meters(a,b),v=meters(b,c);
  if(u<.01||v<.01)continue;
  const trim=Math.min(radius,u*.49,v*.49),p=mix(b,a,trim/u),q=mix(b,c,trim/v);
  out.push(p);
  for(let j=1;j<16;j++){let t=j/16;out.push(mix(mix(p,b,t),mix(b,q,t),t))}
  out.push(q)
 }
 out.push(points.at(-1));return out
}
let boundsKey='',rebuild=false;
function smoothStreets(){
 if(!ready||rebuild)return;
 const z=map.getZoom(),center=map.getCenter(),src=map.getSource('curves');
 const useCurves=enabled=>{
  for(const id of ['road','edge']){
   map.setLayoutProperty(id,'visibility',enabled?'none':'visible');
   map.setLayoutProperty(id+'Smooth','visibility',enabled?'visible':'none')
  }
 };
 if(z<15.5){if(boundsKey){boundsKey='';useCurves(false)}return}
 const key=[center.lng.toFixed(4),center.lat.toFixed(4),z.toFixed(1),Math.round(map.getBearing()),innerWidth,innerHeight].join('/');
 if(key===boundsKey)return;
 let features=[],seen=new Set(),junctions=new Map();
 const area=map.getBounds(),pad=Math.max(.002,(area.getNorth()-area.getSouth())*.5);
 const roads=map.querySourceFeatures('osm',{sourceLayer:'transportation',filter:['in','class',...classes]});
 function add(points,kind){
  features.push({type:'Feature',properties:{class:kind},geometry:{type:'LineString',coordinates:points}})
 }
 for(let item of roads){
  const g=item.geometry,kind=item.properties.class;
  for(let pts of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]){
   if(pts.length<2)continue;
   let first=pts[0],last=pts.at(-1),hash=first+'|'+last+'|'+pts.length+'|'+pts[Math.floor(pts.length/2)];
   if(seen.has(hash))continue;seen.add(hash);
   let near=pts.some(p=>p[0]>area.getWest()-2*pad&&p[0]<area.getEast()+2*pad&&p[1]>area.getSouth()-pad&&p[1]<area.getNorth()+pad);
   if(!near){
    let crosses=pts.some((p,i)=>i&&Math.min(p[0],pts[i-1][0])<area.getEast()&&Math.max(p[0],pts[i-1][0])>area.getWest()&&Math.min(p[1],pts[i-1][1])<area.getNorth()&&Math.max(p[1],pts[i-1][1])>area.getSouth());
    if(crosses)add(pts,kind);continue
   }
   add(roundLine(pts,10),kind);
   for(let i=0;i<pts.length;i++){
    const p=pts[i],id=p.map(x=>x.toFixed(6)).join(',')+'/'+(item.properties.layer||0);
    if(!junctions.has(id))junctions.set(id,{p,arms:new Map()});
    const arms=junctions.get(id).arms;
    for(let q of [pts[i-1],pts[i+1]])if(q&&meters(p,q)>.05)arms.set(q.join(','),{q,kind})
   }
  }
 }
 // Tangential short joins soften the inside of same-grade junctions.
 for(const {p,arms} of junctions.values()){
  if(arms.size<2||arms.size>7)continue;
  const a=[...arms.values()];
  for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
   const x=a[i].q,y=a[j].q,u=meters(p,x),v=meters(p,y);
   let cos=(u*u+v*v-meters(x,y)**2)/(2*u*v);
   if(cos<-.998||cos>.78)continue;
   const kind=classes.indexOf(a[i].kind)>classes.indexOf(a[j].kind)?a[i].kind:a[j].kind;
   const r=Math.min(17,u*.94,v*.94),start=mix(p,x,r/u),end=mix(p,y,r/v);
   // A full quadratic fillet reaches farther into the inside corner than
   // an ordinary rounded stroke. Keep both tangent points on their arms.
   let arc=[];
   for(let n=0;n<=24;n++){let t=n/24;arc.push(mix(mix(start,p,t),mix(p,end,t),t))}
   add(arc,kind)
  }
 }
 if(!features.length){boundsKey='';useCurves(false);return}
 boundsKey=key;rebuild=true;
 src.setData({type:'FeatureCollection',features});
 const show=e=>{
  if(e.sourceId!=='curves'||!map.isSourceLoaded('curves'))return;
  map.off('sourcedata',show);rebuild=false;useCurves(map.getZoom()>=15.5)
 };
 map.on('sourcedata',show)
}

function init(){
 map=new maplibregl.Map({container:'map',attributionControl:false,center:[-73.97263,40.76564],zoom:17.2,pitch:58,maxPitch:68,minZoom:3,maxZoom:20,bearing:29,style:{version:8,sources:{osm:{type:'vector',url:'https://tiles.openfreemap.org/planet'},curves:{type:'geojson',maxzoom:19,tolerance:.01,buffer:256,data:empty()}},layers}});
 map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right');
 const credits=document.querySelector('.maplibregl-ctrl-attrib');
 function compact(){
  if(credits.classList.contains('maplibregl-compact-show')){
   observer.disconnect();credits.querySelector('summary').click()
  }
 }
 const observer=new MutationObserver(compact);
 observer.observe(credits,{attributes:true,attributeFilter:['class']});compact();
 map.on('style.load',()=>{ready=true;paint();updatePath()});
 map.on('error',e=>{console.warn(e.error?.message);if(map.getSource("osm")&&!map.isSourceLoaded('osm'))toast('Map tiles unavailable. Check your connection.')});
 map.on('move',()=>{markers();drawRibbon()});map.on('resize',()=>{markers();drawRibbon()});
 map.on('idle',smoothStreets);
 map.on('movestart',()=>{if(ready&&boundsKey&&(!follow||map.isZooming())){boundsKey='';for(let id of ['road','edge']){map.setLayoutProperty(id,'visibility','visible');map.setLayoutProperty(id+'Smooth','visibility','none')}}});
 map.on('dragstart',e=>{if(e.originalEvent){follow=false;boundsKey='';if(ready)for(let k of ['road','edge']){map.setLayoutProperty(k,'visibility','visible');map.setLayoutProperty(k+'Smooth','visibility','none')}$('gps').classList.remove('active')}});
 map.on('rotatestart',e=>{if(e.originalEvent)follow=false});
 map.on('zoomend',e=>{if(e.originalEvent)zoom=map.getZoom()});
 map.on('contextmenu',e=>{choose(e.lngLat.toArray(),'Dropped pin');panel(true)});
 markers();locate()
}
function camera(ms=400){
 if(!position||!follow)return;
 map.easeTo({center:position,offset:[0,Math.round(innerHeight*.245)],pitch:60,bearing:northUp?0:heading,zoom,duration:ms,essential:true})
}
function markers(){
 const w=innerWidth,h=innerHeight;
 function edge(id,x,y){
  let dx=x-w/2,dy=y-h/2,f=Math.min((w/2-24)/Math.max(.01,Math.abs(dx)),(h/2-24)/Math.max(.01,Math.abs(dy)));
  let a=w/2+dx*f,b=h/2+dy*f;if(b>h-48&&Math.abs(a-w/2)<90)b=h-55;
  if(a>w-70&&b>h-64)b=h-76;
  place(id,a,b);return [a,b]
 }
 function place(id,x,y){$(id).style.left=x+'px';$(id).style.top=y+'px'}
 let angle=-map.getBearing()*deg;
 const n=edge('north',w/2+Math.sin(angle),h/2-Math.cos(angle));
 $('me').hidden=!position;
 if(position){const p=map.project(position);place('me',p.x,p.y);$('me').firstElementChild.style.transform='rotate('+(heading-map.getBearing())+'deg)'}
 $('end').hidden=!dest;
 if(dest){
 const c=map.getCenter(),lon=((dest.xy[0]-c.lng+540)%360)-180;
 let a=Math.atan2(lon*Math.cos(c.lat*deg),dest.xy[1]-c.lat)+angle;
 const target=map.project([c.lng+lon,dest.xy[1]]);
 const visible=target.x>=14&&target.x<=w-14&&target.y>=14&&target.y<=h-14&&map.getBounds().contains([c.lng+lon,dest.xy[1]]);
 let e;
 if(visible){
  e=[target.x,target.y];place('end',...e)
 }else{
  const dx=target.x-w/2,dy=target.y-h/2;
  const forward=dx*Math.sin(a)-dy*Math.cos(a)>0;
  e=forward&&Number.isFinite(dx+dy)?edge('end',target.x,target.y):edge('end',w/2+Math.sin(a),h/2-Math.cos(a))
 }
 const marker=position&&map.project(position);
 $('end').classList.toggle('arrived',!!marker&&visible&&Math.hypot(marker.x-target.x,marker.y-target.y)<19);
 if(Math.hypot(n[0]-e[0],n[1]-e[1])<35){
 if(n[1]<40||n[1]>h-60)place('north',n[0]+(n[0]>w/2?-44:44),n[1]);
 else place('north',n[0],n[1]+(n[1]>h/2?-44:44))}
 }
}
function meters(a,b){return 111195*Math.hypot((a[0]-b[0])*Math.cos(b[1]*deg),a[1]-b[1])}
function cutPath(p,points,from=Math.max(0,routeIndex-2)){
 let best=Infinity,nearest=points[0],idx=routeIndex;
 const k=Math.cos(p[1]*deg);
 for(let i=from;i<points.length-1;i++){
  let a=points[i],b=points[i+1],x=(b[0]-a[0])*k,y=b[1]-a[1],t=clamp(((p[0]-a[0])*k*x+(p[1]-a[1])*y)/(x*x+y*y||1),0,1);
  let hit=[a[0]+t*(b[0]-a[0]),a[1]+t*y],d=meters(hit,p);
  if(d<best){best=d;nearest=hit;idx=i}
 }
 routeIndex=idx;
 return [p,nearest,...points.slice(idx+1)].filter((v,i,l)=>!i||meters(v,l[i-1])>.03)
}
const ribbon=document.createElement('canvas'),pen=ribbon.getContext('2d');
ribbon.id='ribbon';$('wash').after(ribbon);
let displayPath=[],motion=0,lastFix=0,raw=null,rawHeading=0;
function drawRibbon(){
 const w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,2);
 if(ribbon.width!==Math.round(w*dpr)||ribbon.height!==Math.round(h*dpr)){
  ribbon.width=Math.round(w*dpr);ribbon.height=Math.round(h*dpr)
 }
 pen.setTransform(dpr,0,0,dpr,0,0);pen.clearRect(0,0,w,h);
 if(!position||displayPath.length<2)return;
 const pts=[];
 for(let p of displayPath){
  let px=map.project(p);pts.push(px);
  if(follow&&pts.length>2&&(px.y< -h||px.y>2*h||px.x< -w||px.x>2*w))break
 }
 const path=new Path2D();path.moveTo(pts[0].x,pts[0].y);
 for(let i=1;i<pts.length;i++)path.lineTo(pts[i].x,pts[i].y);
 const width=clamp(17*2**((map.getZoom()-18)*.44),5,30);
 pen.save();pen.lineJoin='round';pen.lineCap='round';
 for(let [color,extra] of [['#ffd2e1',clamp(width*.27,3,7)],['#ff72a5',0]]){
  pen.strokeStyle=color;pen.lineWidth=width+extra;pen.stroke(path)
 }
 const first=pts[0],last=pts.at(-1),length=Math.hypot(first.x-last.x,first.y-last.y);
 pen.globalCompositeOperation='destination-out';
 for(let p of [first,last]){
  const r=Math.min(Math.max(12,length*.46),clamp(width*5.7,48,140));
  let grad=pen.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
  grad.addColorStop(0,'rgba(0,0,0,1)');grad.addColorStop(.18,'rgba(0,0,0,.94)');grad.addColorStop(.64,'rgba(0,0,0,.25)');grad.addColorStop(1,'rgba(0,0,0,0)');
  pen.fillStyle=grad;pen.fillRect(p.x-r,p.y-r,r*2,r*2)
 }
 pen.restore()
}
function updatePath(){
 if(!ready)return;
 if(!position||route.length<2){displayPath=[];$('distance').textContent='';drawRibbon();return}
 const points=cutPath(position,route);let len=0;
 for(let i=1;i<points.length;i++)len+=meters(points[i-1],points[i]);
 $('distance').textContent=len<12?'Arrived':len<161?Math.round(len*3.281)+' ft':(len/1609.344).toFixed(2)+' mi';
 displayPath=roundLine(points,10);drawRibbon()
}
function stopMotion(){
 cancelAnimationFrame(motion);motion=0;lastFix=0;
 if(raw){position=raw;heading=rawHeading}
}
function fix(c){
 const now=performance.now(),prev=position,next=[c.longitude,c.latitude],gap=now-lastFix;
 raw=next;lastFix=now;
 if(Number.isFinite(c.heading)&&c.speed>1)rawHeading=c.heading;
 cancelAnimationFrame(motion);
 if(!prev||route.length<2||gap>5500||meters(prev,next)>180||matchMedia('(prefers-reduced-motion: reduce)').matches){
  position=next;heading=rawHeading;camera(prev?650:0);markers();updatePath();return
 }
 const delta=(((rawHeading-heading)%360+540)%360)-180,initial=heading;
 const duration=clamp(gap,250,1450);
 const target=meters(prev,next)<1.25&&!(c.speed>1)?prev:next;
 const tick=time=>{
  if(!position||!route.length)return;
  const t=clamp((time-now)/duration,0,1),progress=t*.76+.24*t*t*(3-2*t);
  position=mix(prev,target,progress);heading=initial+delta*progress;
  const nearby=cutPath(position,route.slice(0,routeIndex+85));
  displayPath=roundLine(nearby,10);
  if(follow&&!map.isZooming()&&!map.isRotating()&&!map.isMoving())camera(0);
  else {markers();drawRibbon()}
  if(t<1)motion=requestAnimationFrame(tick);
  else{motion=0;updatePath();markers()}
 };
 // Recompute progress once per fix, then animate only the visible start.
 updatePath();motion=requestAnimationFrame(tick)
}
function locate(){
 if(!navigator.geolocation){$('state').textContent='Location unavailable';return}
 if(watch!==null)navigator.geolocation.clearWatch(watch);
 follow=true;$('state').textContent='Locating…';
 watch=navigator.geolocation.watchPosition(({coords:c})=>{
  fix(c);
  $('gps').classList.toggle('active',follow);$('state').textContent='';
  if(queued){queued=false;routeTo()}
 },e=>{$('state').textContent=e.code===1?'Location off':'Waiting for GPS';if(e.code===1){queued=false;watch=null;toast('Allow location in browser settings to follow your position.')}},
 {enableHighAccuracy:true,timeout:18000,maximumAge:3000})
}
tap('gps',()=>{panel(false);follow=true;if(!position||watch==null)locate();else{camera();$('gps').classList.add('active')}});
tap('me',()=>$('gps').click());
tap('stop',()=>{navigator.geolocation.clearWatch(watch);stopMotion();raw=watch=position=null;queued=false;$('gps').classList.remove('active');$('state').textContent='Location off';markers();updatePath();panel(false)});
tap('north',()=>{$('orientation').click()});
tap('orientation',()=>{northUp=!northUp;$('orientation').classList.toggle('active',northUp);if(position){follow=true;camera()}else map.easeTo({bearing:northUp?0:29});toast(northUp?'North up':'Heading up')});
for(let [id,f] of [['less',-1],['more',1]])tap(id,()=>{zoom=clamp(map.getZoom()+f*.75,3,20);if(position&&follow)camera(200);else map.easeTo({zoom,duration:200})});
if(!document.fullscreenEnabled)$('full').hidden=true;
tap('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();panel(false)}catch{panel(false);toast('Full screen unavailable')}});
function result(t){let p=document.createElement('p');p.textContent=t;$('results').replaceChildren(p)}
function choose(xy,name){
 stopMotion();seq++;queued=false;dest={xy,name};route=[];routeIndex=0;$('trip').hidden=false;$('results').replaceChildren();$('title').textContent=name;
 $('details').textContent=position?'Ready to route':'Location needed for routing';input.value='';$('erase').hidden=true;updatePath();markers();
 if(!position){map.flyTo({center:xy,zoom:17,duration:800})}
}
tap('cancel',()=>{stopMotion();seq++;queued=false;dest=null;route=[];$('trip').hidden=true;updatePath();markers()});
input.oninput=()=>{$('erase').hidden=!input.value;seq++;$('results').replaceChildren()};
tap('erase',()=>{input.value='';input.oninput();input.focus()});
document.querySelector('form').onsubmit=async e=>{
 e.preventDefault();let s=input.value.trim(),ticket=++seq;if(!s)return;
 let pair=s.split(',').map(v=>v.trim());
 if(pair.length===2&&pair.every(Boolean)&&Math.abs(+pair[0])<=90&&Math.abs(+pair[1])<=180)return choose([+pair[1],+pair[0]],s);
 result('Searching…');
 try{
 let data=await (await fetch('https://photon.komoot.io/api/?limit=5&q='+encodeURIComponent(s),{signal:AbortSignal.timeout(12000)})).json();
 if(ticket!==seq)return;
 $('results').replaceChildren();if(!data.features.length)return result('No places found. Try a city or coordinates.');
 for(let f of data.features){let p=f.properties,b=document.createElement('button'),name=[p.name,[p.housenumber,p.street].filter(Boolean).join(' '),p.city,p.state,p.country].filter(Boolean).join(', ');
 b.innerHTML=icon('pin');b.append(document.createTextNode(name));b.onclick=()=>choose(f.geometry.coordinates,name);$('results').append(b)}
 input.blur()
 }catch{if(ticket===seq)result('Search unavailable. Try latitude, longitude.')}
};
async function routeTo(){
 if(!dest)return;
 if(!position){queued=true;$('details').textContent='Waiting for GPS';locate();panel(false);return}
 const ticket=++seq;$('details').textContent='Finding route…';
 try{
 let res=await (await fetch('https://router.project-osrm.org/route/v1/driving/'+position.join(',')+';'+dest.xy.join(',')+'?overview=full&geometries=geojson',{signal:AbortSignal.timeout(18000)})).json();
 if(ticket!==seq||!position||!dest)return;if(!res.routes?.length)throw Error();
 route=res.routes[0].geometry.coordinates;routeIndex=0;follow=true;lastFix=performance.now();
 $('details').textContent=Math.ceil(res.routes[0].duration/60)+' min · driving';updatePath();camera();panel(false)
 }catch{if(ticket===seq){$('details').textContent='No route available. Try again.';panel(true)}}
}
tap('go',routeTo);
try{init()}catch(e){console.error(e);$('state').textContent='Map unavailable';toast('Open in a browser with WebGL enabled.')}
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});

