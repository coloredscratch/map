'use strict';

function installSightings(map){
 const enabled=document.getElementById('sightings-enabled');
 const radius=document.getElementById('sightings-radius');
 const status=document.getElementById('sightings-status');
 const notice=document.getElementById('sightings-notice');
 const disclaimer=document.getElementById('sightings-disclaimer');
 const relay=document.querySelector('meta[name=codriver-endpoint]')?.content.trim();
 const markers=new Map(),localLimit=3000;
 const nextRequest={local:0,wide:0},retryUntil={local:0,wide:0};
 let snapshot=null,request=null,timer=0,availability='';
 const selection=()=>Number(radius.querySelector('input:checked').value);

 function render(){
  const maxDistance=selection(),wide=maxDistance>localLimit;
  const feed=snapshot?.wide===wide&&snapshot.radius>=maxDistance?snapshot:null;
  const now=feed?feed.serverTime+(performance.now()-feed.receivedAt)/1000:0;
  const active=new Set();
  for(const report of feed?.reports??[]){
   if(report.expiresAt<=now||report.distance>maxDistance)continue;
   const key=(wide?'wide:':'local:')+report.id;
   active.add(key);
   let item=markers.get(key);
   if(!item){
    const element=document.createElement('button'),details=document.createElement('div');
    element.type='button';element.className='sighting-dot';
    const heading=document.createElement('strong'),age=document.createElement('div');
    heading.textContent='Unverified police sighting';
    details.append(heading,age);
    if(wide){
     const credit=document.createElement('a'),guidance=document.createElement('div');
     credit.href='https://codriver.io/';credit.target='_blank';credit.rel='noopener noreferrer';
     credit.textContent='Community sightings via codriver';
     guidance.textContent=feed.disclaimer;
     details.append(credit,guidance)
    }
    const popup=new maplibregl.Popup({className:'sighting-popup',offset:15,maxWidth:'240px'}).setDOMContent(details);
    const marker=new maplibregl.Marker({element}).setLngLat(report.point).setPopup(popup).addTo(map);
    item={marker,age,element,point:report.point};markers.set(key,item)
   }
   if(item.point!==report.point){item.marker.setLngLat(report.point);item.point=report.point}
   const minutes=Math.max(0,Math.floor((now-report.observedAt)/60));
   const age=minutes?minutes+' min ago':'Less than a minute ago';
   const count=report.confirmations;
   const detail=age+(count>0?' · '+count+(count===1?' confirmation':' confirmations'):'');
   if(item.age.textContent!==detail){
    item.age.textContent=detail;
    item.element.setAttribute('aria-label','Unverified police sighting, '+age.toLowerCase())
   }
  }
  for(const [id,{marker}] of markers){
   if(!active.has(id)){marker.remove();markers.delete(id)}
  }
  notice.hidden=wide||!active.size;
  disclaimer.textContent=notice.hidden?'':feed.disclaimer;
  const message=active.size?active.size+(active.size===1?' unverified sighting':' unverified sightings'):
   feed?'':wide&&!relay?'31-mile sightings require a configured codriver relay.':availability;
  if(status.textContent!==message)status.textContent=message
  status.hidden=!enabled.checked||!message
 }

 async function refresh(){
  if(!enabled.checked||document.hidden||request)return;
  const distance=selection(),wide=distance>localLimit,key=wide?'wide':'local';
  if(wide&&!relay)return;
  if(performance.now()<Math.max(nextRequest[key],retryUntil[key]))return;
  nextRequest[key]=performance.now()+(wide?30000:20000);
  const controller=new AbortController();
  request={controller,wide,distance};
  const timeout=setTimeout(()=>controller.abort(),10000);
  const center=map.getCenter().wrap();
  const params=new URLSearchParams({lat:center.lat.toFixed(3),lon:center.lng.toFixed(3)});
  if(wide)params.set('radius',distance);
  const origin=new maplibregl.LngLat(Number(params.get('lon')),Number(params.get('lat')));
  try{
   const url=new URL(wide?relay:'https://troylien.me/PHP/police-reports.php',location.href);
   url.search=params;
   const response=await fetch(url,{
    signal:controller.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'
   });
   if(request?.controller!==controller)return;
   if(response.status===429){
    const header=response.headers.get('Retry-After');
    const seconds=header&&/^\d+$/.test(header)?Number(header):Math.ceil((Date.parse(header)-Date.now())/1000);
    retryUntil[key]=performance.now()+Math.max(30,Number.isFinite(seconds)?seconds:30)*1000;
    throw Error('Sightings rate limited')
   }
   const data=await response.json();
   if(request?.controller!==controller)return;
   if(data.countryRestricted||data.regionBlocked||data.locationPaused||data.reportingSuspended){
    availability='Sightings are unavailable in this area.';
    snapshot=null;
    return
   }
   if(!response.ok||!Array.isArray(data.reports)||!Number.isFinite(data.serverTime)||
    (!wide&&typeof data.disclaimer!=='string')){
    throw Error('Invalid sightings response')
   }
   const reports=[];
   for(const report of data.reports){
    if(!report||typeof report.id!=='string'||!Number.isFinite(report.lat)||Math.abs(report.lat)>90||
     !Number.isFinite(report.lon)||Math.abs(report.lon)>180||!Number.isFinite(report.expiresAt)||
     !Number.isFinite(report.createdAt)||report.expiresAt<=data.serverTime)continue;
    const point=new maplibregl.LngLat(report.lon,report.lat);
    reports.push({id:report.id,point,distance:origin.distanceTo(point),expiresAt:report.expiresAt,
     observedAt:Number.isFinite(report.lastConfirmedAt)?report.lastConfirmedAt:report.createdAt,
     confirmations:Number.isInteger(report.confirmationCount)?report.confirmationCount:0})
   }
   snapshot={reports,wide,radius:wide?distance:localLimit,serverTime:data.serverTime,receivedAt:performance.now(),
    disclaimer:wide?'Sightings can be inaccurate or delayed. Park safely before interacting with the map.':data.disclaimer}
  }catch{
   if(request?.controller!==controller)return;
   snapshot=null;availability=wide?'codriver feed unavailable.':'Sightings feed unavailable.';
  }finally{
   clearTimeout(timeout);
   if(request?.controller===controller){request=null;render()}
  }
 }

 function sync(){
  clearInterval(timer);timer=0;
  radius.hidden=!enabled.checked;
  radius.disabled=!enabled.checked;
  if(!enabled.checked||document.hidden){
   request?.controller.abort();request=null;snapshot=null;render();
   return
  }
  availability='';
  render();void refresh();
  timer=setInterval(()=>{render();void refresh()},1000)
 }
 enabled.onchange=sync;
 radius.onchange=()=>{
  const distance=selection(),wide=distance>localLimit;
  if(request&&(request.wide!==wide||(wide&&distance>request.distance))){
   request.controller.abort();request=null
  }
  if(wide&&(!snapshot?.wide||distance>snapshot.radius)){
   nextRequest.wide=Math.min(nextRequest.wide,performance.now()+3000)
  }
  availability='';render();void refresh()
 };
 document.addEventListener('visibilitychange',sync);
 enabled.checked=false
}
