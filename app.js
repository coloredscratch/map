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
const sheet=$('sheet'),input=$('query'),shade=$('shade');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const motionDuration=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--motion-duration'));
const rotationDuration=motionDuration*1.5;
const easeOut=t=>1-(1-t)**3;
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
  drag=true;let height=sheet.offsetHeight+40,offset=(opening?height:0)+dy;
  sheet.style.transition='none';sheet.style.transform='translate(-50%,'+(offset<0?offset*.1:Math.min(offset,height))+'px)';
  shade.style.transition='none';shade.style.visibility='visible';
  shade.style.opacity=String(1-clamp(offset/height,0,1));
 };
 el.onpointerup=el.onpointercancel=e=>{
  if(!start)return;let dy=e.clientY-start.y;
  let moved=e.type!='pointercancel'&&(Math.abs(dy)>42||Math.abs(dy)>12&&Math.abs(dy)/(performance.now()-start.t)>.42);
  sheet.style.transition='';sheet.style.transform='';
  shade.style.transition='';shade.style.visibility='';shade.style.opacity='';
  if(drag)panel(moved?dy<0:!opening);start=null
 };
 el.onclick=e=>{if(!drag||e.detail===0)panel(opening)}
}
tap('shade',()=>panel(false));tap('end',()=>panel(true));tap('about',()=>{$('help').hidden=!$('help').hidden;if(!$('help').hidden)$('help').scrollIntoView({block:'nearest'})});
onkeydown=e=>{if(e.key==='Escape')panel(false)};
let dark,position=null,dest=null,route=[],heading=0,northUp=false,follow=true,watch=null,ready=false,searchSeq=0,queued=false,zoom=18.45,map,routeIndex=0;
let routeRequest=null,offRouteFixes=0,lastRouteRequest=-Infinity;
const deg=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const routeColor='#ff72a5';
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
function moveCamera(options,ms=motionDuration,fly=false){
 const settings={...options,duration:reducedMotion.matches?0:ms,easing:easeOut};
 if(fly&&!reducedMotion.matches)map.flyTo(settings);else map.easeTo(settings)
}
function camera(ms){
 if(!position||!follow)return;
 const offset=Math.round(innerHeight*(northUp ? .09 : .245));
 moveCamera({center:position,offset:[0,offset],pitch:60,bearing:northUp?0:heading,zoom},ms)
}
function navSize(){return clamp(43*2**((map.getZoom()-18.45)*.33),26,54)}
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
 if(position){
  const p=map.project(position);
  $('me').style.setProperty('--nav-size',navSize()+'px');
  $('me').style.transform='translate3d('+p.x+'px,'+p.y+'px,0)';
  $('me').firstElementChild.style.transform='rotate('+(heading-map.getBearing())+'deg)'
 }
 $('end').hidden=!dest;
 if(dest){
 const end=route.at(-1)||dest.xy,c=map.getCenter(),lon=((end[0]-c.lng+540)%360)-180;
 let a=Math.atan2(lon*Math.cos(c.lat*deg),end[1]-c.lat)+angle;
 const target=map.project([c.lng+lon,end[1]]);
 const visible=target.x>=14&&target.x<=w-14&&target.y>=14&&target.y<=h-14&&map.getBounds().contains([c.lng+lon,end[1]]);
 let e;
 if(visible){
  e=[target.x,target.y];place('end',...e)
 }else{
  const dx=target.x-w/2,dy=target.y-h/2;
  const forward=dx*Math.sin(a)-dy*Math.cos(a)>0;
  e=forward&&Number.isFinite(dx+dy)?edge('end',target.x,target.y):edge('end',w/2+Math.sin(a),h/2-Math.cos(a))
 }
 $('end').classList.toggle('destination-pin',visible);
 if(Math.hypot(n[0]-e[0],n[1]-e[1])<35){
 if(n[1]<40||n[1]>h-60)place('north',n[0]+(n[0]>w/2?-44:44),n[1]);
 else place('north',n[0],n[1]+(n[1]>h/2?-44:44))}
 }
}
function meters(a,b){return 111195*Math.hypot((a[0]-b[0])*Math.cos(b[1]*deg),a[1]-b[1])}
function matchRoute(p,points,index){
 let best=null,ahead=0;
 const k=Math.cos(p[1]*deg);
 // Match near the current progress so crossings and later parallel roads
 // cannot trim away the intervening turns.
 for(let i=Math.max(0,index-2);i<points.length-1&&ahead<150;i++){
  let a=points[i],b=points[i+1],x=(b[0]-a[0])*k,y=b[1]-a[1],t=clamp(((p[0]-a[0])*k*x+(p[1]-a[1])*y)/(x*x+y*y||1),0,1);
  const hit=mix(a,b,t),distance=meters(hit,p);
  if(!best||distance<best.distance)best={point:hit,distance,index:i};
  if(i>=index)ahead+=meters(i===index?hit:a,b)
 }
 return best
}
const ribbon=document.createElement('canvas'),pen=ribbon.getContext('2d');
ribbon.id='ribbon';$('wash').after(ribbon);
let displayPath=[],motion=0,lastFix=0,raw=null,rawHeading=0;
let gpsSamples=[],gpsSegment=null,gpsTangent=[0,0,0],gpsCursor=0,gpsFrameTime=0,gpsDelay=380;
function drawRibbon(){
 const w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,2);
 if(ribbon.width!==Math.round(w*dpr)||ribbon.height!==Math.round(h*dpr)){
  ribbon.width=Math.round(w*dpr);ribbon.height=Math.round(h*dpr)
 }
 pen.setTransform(dpr,0,0,dpr,0,0);pen.clearRect(0,0,w,h);
 if(!position||displayPath.length<2)return;
 const path=new Path2D();
 const onSurface=p=>Number.isFinite(p.x+p.y)&&map.transform.isPointOnMapSurface(p);
 const diameter=navSize(),outline=diameter*.14;
 const roadStart=map.project(displayPath[0]),car=map.project(position),end=map.project(displayPath.at(-1));
 const startOnSurface=onSurface(roadStart),endOnSurface=onSurface(end);
 const gap=Math.hypot(car.x-roadStart.x,car.y-roadStart.y);
 const endDistance=endOnSurface?Math.hypot(end.x-roadStart.x,end.y-roadStart.y):Infinity;
 // Shift only the fading start. Ease the offset back to zero along the
 // road so the line never needs a perpendicular connector to the car.
 const blendLength=Math.min(diameter*3.5,endDistance*.75);
 const shift=startOnSurface&&onSurface(car)&&gap>0?Math.min(gap,diameter*1.5,blendLength/2.5)/gap:0;
 const dx=(car.x-roadStart.x)*shift,dy=(car.y-roadStart.y)*shift;
 const start=shift?{x:roadStart.x+dx,y:roadStart.y+dy}:roadStart;
 let traveled=0,previous=roadStart,previousOnSurface=startOnSurface;
 function extend(point){
  const length=Math.hypot(point.x-previous.x,point.y-previous.y);
  if(shift&&traveled<blendLength&&length>0){
   const span=Math.min(length,blendLength-traveled),steps=Math.ceil(span/5);
   for(let i=1;i<=steps;i++){
    const distance=span*i/steps,t=distance/length,u=(traveled+distance)/blendLength;
    const weight=1-u*u*(3-2*u);
    path.lineTo(previous.x+(point.x-previous.x)*t+dx*weight,previous.y+(point.y-previous.y)*t+dy*weight)
   }
   traveled+=length;
   if(span===length)return
  }
  path.lineTo(point.x,point.y)
 }
 if(startOnSurface)path.moveTo(start.x,start.y);
 for(let i=1;i<displayPath.length;i++){
  const point=map.project(displayPath[i]),visible=onSurface(point);
  // Points behind a pitched camera project upside down. Clip the segment
  // before stroking it so it cannot form a straight line across the map.
  if(visible!==previousOnSurface){
   let near=displayPath[visible?i:i-1],far=displayPath[visible?i-1:i],edge=visible?point:previous;
   for(let n=0;n<12;n++){
    const middle=mix(near,far,.5),pixel=map.project(middle);
    if(onSurface(pixel)){near=middle;edge=pixel}else far=middle
   }
   if(visible){traveled=blendLength;path.moveTo(edge.x,edge.y)}else extend(edge)
  }
  if(visible)extend(point);
  previous=point;previousOnSurface=visible
 }
 pen.save();pen.lineJoin='round';pen.lineCap='round';
 for(let [color,width] of [['#ffd2e1',diameter],[routeColor,diameter-outline]]){
  pen.strokeStyle=color;pen.lineWidth=width;pen.stroke(path)
 }
 // Keep the destination cap clear of the start fade on short routes.
 const endClearance=endOnSurface?Math.hypot(start.x-end.x,start.y-end.y)-diameter/2:Infinity;
 const radius=Math.min(diameter*2.7,endClearance);
 if(startOnSurface&&radius>1){
  const fade=pen.createRadialGradient(start.x,start.y,0,start.x,start.y,radius);
  fade.addColorStop(0,'rgba(0,0,0,1)');
  fade.addColorStop(.18,'rgba(0,0,0,.94)');
  fade.addColorStop(.64,'rgba(0,0,0,.25)');
  fade.addColorStop(1,'rgba(0,0,0,0)');
  pen.globalCompositeOperation='destination-out';
  pen.fillStyle=fade;pen.fillRect(start.x-radius,start.y-radius,radius*2,radius*2)
 }
 pen.restore()
}
function updatePath(showDistance=true,render=true){
 if(!ready)return;
 const routeMatch=position&&matchRoute(position,route,routeIndex);
 displayPath=routeMatch?[routeMatch.point,...route.slice(routeMatch.index+1)]:[];
 if(routeMatch?.distance<=22)routeIndex=routeMatch.index;
 if(showDistance){
  let len=routeMatch?.distance||0;
  for(let i=1;i<displayPath.length;i++)len+=meters(displayPath[i-1],displayPath[i]);
  $('distance').textContent=!routeMatch?'':len<12?'Arrived':len<161?Math.round(len*3.281)+' ft':(len/1609.344).toFixed(2)+' mi';
 }
 if(render){markers();drawRibbon()}
}
function checkOffRoute(c){
 if(route.length<2)return;
 const match=matchRoute(raw,route,routeIndex);
 const tolerance=Math.max(30,(c.accuracy||0)+10);
 offRouteFixes=c.accuracy<=50&&match.distance>tolerance?offRouteFixes+1:0;
 if(offRouteFixes>=2&&!routeRequest&&performance.now()-lastRouteRequest>=15000)routeTo(true)
}
function stopMotion(){
 cancelAnimationFrame(motion);motion=0;lastFix=0;
 gpsSamples=[];gpsSegment=null;gpsTangent=[0,0,0];
 if(raw){position=raw;heading=rawHeading}
}
const angleDelta=(from,to)=>((to-from)%360+540)%360-180;
function gpsSegmentEnd(){
 const [a,b,c]=gpsSamples;
 // Carry speed through nearby samples without extending past a reported fix.
 return gpsSegment??=b.coords.map((value,axis)=>{
  const incoming=(value-a.coords[axis])/(b.time-a.time);
  if(!c)return incoming;
  const outgoing=(c.coords[axis]-value)/(c.time-b.time);
  return incoming*outgoing>0?2*incoming*outgoing/(incoming+outgoing):0
 })
}
function glideGPS(time){
 const elapsed=Math.max(0,time-gpsFrameTime);
 gpsFrameTime=Math.max(gpsFrameTime,time);
 const last=gpsSamples.at(-1),clockError=time-gpsDelay-gpsCursor-elapsed;
 // Adjust playback speed gently as the GPS update interval changes.
 const rate=clamp(1+clockError/420,.65,1.35)*clamp((last.time-gpsCursor)/40,.15,1);
 gpsCursor=Math.min(last.time,gpsCursor+elapsed*rate);
 while(gpsSamples.length>1&&gpsCursor>=gpsSamples[1].time){
  gpsTangent=gpsSegmentEnd();
  gpsSamples.shift();gpsSegment=null
 }
 const [a,b]=gpsSamples;
 let coords=a.coords;
 if(b){
  const end=gpsSegmentEnd(),duration=b.time-a.time,t=clamp((gpsCursor-a.time)/duration,0,1),t2=t*t,t3=t2*t;
  coords=a.coords.map((value,axis)=>{
   const slope=(b.coords[axis]-value)/duration;
   const start=gpsTangent[axis]*slope>0?
    Math.sign(slope)*Math.min(Math.abs(gpsTangent[axis]),2*Math.abs(slope)):0;
   return (2*t3-3*t2+1)*value+(t3-2*t2+t)*duration*start+
    (-2*t3+3*t2)*b.coords[axis]+(t3-t2)*duration*end[axis]
  })
 }
 position=coords.slice(0,2);
 const turn=angleDelta(heading,coords[2]);
 heading+=turn*(1-Math.exp(-elapsed/115));
 const atTarget=!b&&Math.abs(turn)<.1;
 if(atTarget)heading=coords[2];
 const track=follow&&!map.isMoving();
 updatePath(atTarget,!track);
 if(track)camera(0);
 motion=atTarget?0:requestAnimationFrame(glideGPS)
}
function fix(c){
 const now=performance.now(),next=[c.longitude,c.latitude],gap=now-lastFix;
 raw=next;lastFix=now;
 if(Number.isFinite(c.heading)&&c.speed>1)rawHeading=c.heading;
 checkOffRoute(c);
 const previous=gpsSamples.at(-1);
 const point=previous?[previous.coords[0]+angleDelta(previous.coords[0],next[0]),next[1]]:next;
 const relocate=previous&&meters(previous.coords,point)>180;
 if(!position||!previous||gap>5500||relocate||reducedMotion.matches){
  const smoothTurn=!!position&&!reducedMotion.matches;
  cancelAnimationFrame(motion);motion=0;
  gpsSamples=[{time:now,coords:[...point,rawHeading]}];
  gpsSegment=null;gpsTangent=[0,0,0];gpsCursor=now;gpsDelay=380;
  position=point;
  if(!smoothTurn)heading=rawHeading;
  updatePath();camera(0);
 }else if(now>previous.time){
  const atRest=!(c.speed>1)&&meters(previous.coords,point)<1.25;
  const longitude=atRest?previous.coords[0]:point[0],latitude=atRest?previous.coords[1]:point[1];
  const bearing=previous.coords[2]+angleDelta(previous.coords[2],rawHeading);
  gpsSamples.push({time:now,coords:[longitude,latitude,bearing]});
  gpsDelay+=(clamp(gap+110,260,1200)-gpsDelay)*.5;
  updatePath()
 }
 if(!motion&&(gpsSamples.length>1||Math.abs(angleDelta(heading,rawHeading))>=.1)){
  gpsFrameTime=now;motion=requestAnimationFrame(glideGPS)
 }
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
tap('stop',()=>{navigator.geolocation.clearWatch(watch);cancelRouting();stopMotion();raw=watch=position=null;$('gps').classList.remove('active');$('state').textContent='Location off';updatePath();panel(false)});
tap('north',()=>{$('orientation').click()});
tap('orientation',()=>{northUp=!northUp;$('orientation').classList.toggle('active',northUp);if(position){follow=true;camera(rotationDuration)}else moveCamera({bearing:northUp?0:29},rotationDuration);toast(northUp?'North up':'Heading up')});
for(let [id,f] of [['less',-1],['more',1]])tap(id,()=>{zoom=clamp(map.getZoom()+f*.75,3,20);if(position&&follow)camera();else moveCamera({zoom})});
if(!document.fullscreenEnabled)$('full').hidden=true;
tap('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();panel(false)}catch{panel(false);toast('Full screen unavailable')}});
function result(t){let p=document.createElement('p');p.textContent=t;$('results').replaceChildren(p)}
function cancelRouting(){
 routeRequest?.abort();routeRequest=null;queued=false;offRouteFixes=0;lastRouteRequest=-Infinity
}
function choose(xy,name){
 cancelRouting();searchSeq++;dest={xy,name};route=[];routeIndex=0;$('trip').hidden=false;$('results').replaceChildren();$('title').textContent=name;
 $('details').textContent=position?'Ready to route':'Location needed for routing';input.value='';$('erase').hidden=true;updatePath();markers();
 if(!position)moveCamera({center:xy,zoom:17},motionDuration*2,true)
}
tap('cancel',()=>{cancelRouting();searchSeq++;dest=null;route=[];$('trip').hidden=true;updatePath();markers()});
input.oninput=()=>{$('erase').hidden=!input.value;searchSeq++;$('results').replaceChildren()};
tap('erase',()=>{input.value='';input.oninput();input.focus()});
async function findPlaces(query,[lon,lat],ticket){
 const params=new URLSearchParams({q:query,limit:12,lon,lat,zoom:12});
 const latSpan=.45,lonSpan=latSpan/Math.max(.01,Math.cos(lat*deg));
 const search=async()=>{
  const response=await fetch('https://photon.komoot.io/api/?'+params,{signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Place search failed');
  return (await response.json()).features;
 };
 if(lon-lonSpan>=-180&&lon+lonSpan<=180){
  params.set('bbox',[lon-lonSpan,Math.max(-90,lat-latSpan),lon+lonSpan,Math.min(90,lat+latSpan)].join(','));
  const local=await search();
  if(local.length||ticket!==searchSeq)return local;
  params.delete('bbox')
 }
 return search()
}
document.querySelector('form').onsubmit=async e=>{
 e.preventDefault();let s=input.value.trim(),ticket=++searchSeq;if(!s)return;
 let pair=s.split(',').map(v=>v.trim());
 if(pair.length===2&&pair.every(Boolean)&&Math.abs(+pair[0])<=90&&Math.abs(+pair[1])<=180)return choose([+pair[1],+pair[0]],s);
 result('Searching…');
 try{
 const origin=(raw||map.getCenter().wrap().toArray()).map(value=>+value.toFixed(2));
 const places=await findPlaces(s,origin,ticket);
 if(ticket!==searchSeq)return;
 $('results').replaceChildren();if(!places.length)return result('No places found. Try a city or coordinates.');
 for(let f of places){let p=f.properties,b=document.createElement('button'),name=[...new Set([p.name,[p.housenumber,p.street].filter(Boolean).join(' '),p.district,p.city||p.town||p.village||p.county,p.state,p.country].filter(Boolean))].join(', ');
 b.innerHTML=icon('pin');b.append(document.createTextNode(name));b.onclick=()=>choose(f.geometry.coordinates,name);$('results').append(b)}
 input.blur()
 }catch{if(ticket===searchSeq)result('Search unavailable. Try latitude, longitude.')}
};
async function routeTo(rerouting=false){
 if(!dest||routeRequest)return;
 if(!position){queued=true;$('details').textContent='Waiting for GPS';locate();panel(false);return}
 const request=new AbortController(),origin=raw||position;
 routeRequest=request;lastRouteRequest=performance.now();offRouteFixes=0;
 const timeout=setTimeout(()=>request.abort(),18000);
 $('details').textContent=rerouting?'Updating route…':'Finding route…';
 try{
 const response=await fetch('https://router.project-osrm.org/route/v1/driving/'+origin.join(',')+';'+dest.xy.join(',')+'?overview=full&geometries=geojson&radiuses=120;250',{signal:request.signal});
 const data=await response.json(),trip=data.routes?.[0],points=trip?.geometry?.coordinates;
 if(routeRequest!==request)return;
 if(!response.ok||data.code!=='Ok'||!Array.isArray(points)||points.length<2)throw Error('No road route');
 route=points;routeIndex=0;
 $('details').textContent=Math.ceil(trip.duration/60)+' min · driving';
 if(!rerouting){follow=true;panel(false)}
 updatePath();camera()
 }catch{
  if(routeRequest!==request)return;
  $('details').textContent=rerouting?'Could not update route. Retrying when off route.':'No driving route available. Try again or pick a point near a road.';
  if(!rerouting)panel(true)
 }finally{
  clearTimeout(timeout);
  if(routeRequest===request)routeRequest=null
 }
}
tap('go',()=>routeTo());
try{init()}catch(e){console.error(e);$('state').textContent='Map unavailable';toast('Open in a browser with WebGL enabled.')}
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});

