'use strict';

function installSightings(map){
 const enabled=document.getElementById('sightings-enabled');
 const radius=document.getElementById('sightings-radius');
 const status=document.getElementById('sightings-status');
 const notice=document.getElementById('sightings-notice');
 const disclaimer=document.getElementById('sightings-disclaimer');
 const markers=new Map(),refreshMs=20000;
 let snapshot=null,request=null,timer=0,nextRequest=0,availability='Checking for sightings…';

 function render(){
  const maxDistance=Number(radius.value);
  const now=snapshot?snapshot.serverTime+(performance.now()-snapshot.receivedAt)/1000:0;
  const active=new Set();
  for(const report of snapshot?.reports??[]){
   if(report.expiresAt<=now||report.distance>maxDistance)continue;
   active.add(report.id);
   let item=markers.get(report.id);
   if(!item){
    const element=document.createElement('button'),details=document.createElement('div');
    element.type='button';element.className='sighting-dot';
    const heading=document.createElement('strong'),age=document.createElement('div');
    heading.textContent='Unverified police sighting';
    details.append(heading,age);
    const popup=new maplibregl.Popup({className:'sighting-popup',offset:15,maxWidth:'240px'}).setDOMContent(details);
    const marker=new maplibregl.Marker({element}).setLngLat(report.point).setPopup(popup).addTo(map);
    item={marker,age,element,point:report.point};markers.set(report.id,item)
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
  notice.hidden=!active.size;
  disclaimer.textContent=active.size?snapshot.disclaimer:'';
  const message=active.size?active.size+(active.size===1?' unverified sighting':' unverified sightings'):
   snapshot?'No active reports within this radius.':availability;
  if(status.textContent!==message)status.textContent=message
 }

 async function refresh(){
  if(!enabled.checked||document.hidden||request||performance.now()<nextRequest)return;
  nextRequest=performance.now()+refreshMs;
  const controller=new AbortController();
  request=controller;
  const timeout=setTimeout(()=>controller.abort(),10000);
  const center=map.getCenter().wrap();
  const params=new URLSearchParams({lat:center.lat.toFixed(3),lon:center.lng.toFixed(3)});
  const origin=new maplibregl.LngLat(Number(params.get('lon')),Number(params.get('lat')));
  try{
   const response=await fetch('https://troylien.me/PHP/police-reports.php?'+params,{
    signal:controller.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'
   });
   if(request!==controller)return;
   const data=await response.json();
   if(request!==controller)return;
   if(data.countryRestricted||data.regionBlocked||data.locationPaused||data.reportingSuspended){
    availability='Sightings are unavailable in this area.';
    snapshot=null;
    return
   }
   if(!response.ok||!Array.isArray(data.reports)||!Number.isFinite(data.serverTime)||typeof data.disclaimer!=='string'){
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
   snapshot={reports,serverTime:data.serverTime,receivedAt:performance.now(),disclaimer:data.disclaimer}
  }catch{
   if(request!==controller)return;
   snapshot=null;availability='Sightings feed unavailable.';
  }finally{
   clearTimeout(timeout);
   if(request===controller){request=null;render()}
  }
 }

 function sync(){
  clearInterval(timer);timer=0;
  status.hidden=!enabled.checked;
  radius.disabled=!enabled.checked;
  if(!enabled.checked||document.hidden){
   request?.abort();request=null;snapshot=null;render();
   return
  }
  availability='Checking for sightings…';
  render();void refresh();
  timer=setInterval(()=>{render();void refresh()},1000)
 }
 enabled.onchange=sync;
 radius.onchange=render;
 document.addEventListener('visibilitychange',sync);
 enabled.checked=false
}
