'use strict';

function installCameras(map){
 const enabled=document.getElementById('cameras-enabled'),status=document.getElementById('camera-status');
 const markers=new Map();
 const visibleRadius=3000,refreshDistance=800,minZoom=13;
 let timer=0,request=null,region=null,nextRequest=0,failed=false;

 function show(message){
  if(status.textContent!==message)status.textContent=message
 }

 function render(center){
  const active=new Set();
  for(const camera of center&&region?region.cameras:[]){
   if(center.distanceTo(camera.point)>visibleRadius)continue;
   active.add(camera.id);
   if(markers.has(camera.id)){
    const marker=markers.get(camera.id),position=marker.getLngLat();
    if(position.lng!==camera.point.lng||position.lat!==camera.point.lat)marker.setLngLat(camera.point);
    continue
   }
   const icon=document.createElement('button'),mount=document.createElement('span');
   icon.type='button';icon.className='flock-camera';icon.setAttribute('aria-label','Mapped Flock camera');
   mount.className='flock-camera-mount';icon.append(mount);
   const details=document.createElement('div'),name=document.createElement('strong');
   const link=document.createElement('a');
   name.textContent='Flock camera';
   link.href='https://www.openstreetmap.org/node/'+camera.id;
   link.target='_blank';link.rel='noopener noreferrer';link.textContent='View on OpenStreetMap';
   details.append(name,link);
   const popup=new maplibregl.Popup({className:'sighting-popup',offset:16,maxWidth:'240px'}).setDOMContent(details);
   markers.set(camera.id,new maplibregl.Marker({element:icon}).setLngLat(camera.point).setPopup(popup).addTo(map))
  }
  for(const [id,marker] of markers){
   if(!active.has(id)){marker.remove();markers.delete(id)}
  }
  return active.size
 }

 async function load(center){
  const controller=new AbortController();
  request=controller;nextRequest=performance.now()+30000;failed=false;
  const timeout=setTimeout(()=>controller.abort(),15000);
  // The extra margin lets nearby views reuse the same OpenStreetMap query.
  const latSpan=.037,lonSpan=latSpan/Math.cos(center.lat*Math.PI/180);
  const wrap=lon=>((lon+540)%360)-180;
  const area=[center.lat-latSpan,wrap(center.lng-lonSpan),center.lat+latSpan,wrap(center.lng+lonSpan)]
   .map(value=>value.toFixed(3)).join(',');
  const query='[out:json][timeout:10][bbox:'+area+'];('+
   'node["surveillance:type"="ALPR"]["manufacturer"="Flock Safety"];'+
   'node["surveillance:type"="ALPR"]["brand"="Flock Safety"];);out;';
  try{
   const response=await fetch('https://maps.mail.ru/osm/tools/overpass/api/interpreter?'+new URLSearchParams({data:query}),{
    signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'
   });
   if(!response.ok)throw Error('Camera lookup unavailable');
   const data=await response.json();
   if(request!==controller)return;
   if(data.remark||!Array.isArray(data.elements))throw Error('Camera lookup did not complete');
   const cameras=[];
   for(const item of data.elements){
    if(item?.type!=='node'||!Number.isSafeInteger(item.id)||item.id<=0||
     !Number.isFinite(item.lat)||Math.abs(item.lat)>90||!Number.isFinite(item.lon)||Math.abs(item.lon)>180||
     item.tags?.['surveillance:type']!=='ALPR'||
     ![item.tags.manufacturer,item.tags.brand].some(value=>/^Flock(?: Safety)?$/i.test(value??'')))continue;
    cameras.push({id:item.id,point:new maplibregl.LngLat(item.lon,item.lat)})
   }
   region={center,cameras,expiresAt:performance.now()+600000}
  }catch{
   if(request===controller){failed=true;nextRequest=performance.now()+60000}
  }finally{
   clearTimeout(timeout);
   if(request===controller){request=null;update()}
  }
 }

 function update(){
  if(!enabled.checked||document.hidden)return;
  if(map.getZoom()<minZoom){render(null);show('Zoom in to see nearby mapped cameras.');return}
  const center=map.getCenter().wrap(),now=performance.now();
  const needsUpdate=!region||center.distanceTo(region.center)>refreshDistance||now>=region.expiresAt;
  if(needsUpdate&&now>=nextRequest&&!request)void load(center);
  const count=render(center);
  show(count?count+(count===1?' mapped camera nearby':' mapped cameras nearby'):
   failed?'Camera data is temporarily unavailable.':
   needsUpdate?'Waiting for camera data…':'No Flock cameras mapped nearby.')
 }

 function sync(){
  clearInterval(timer);
  status.hidden=!enabled.checked;
  if(!enabled.checked||document.hidden){
   request?.abort();request=null;render(null);
   return
  }
  update();timer=setInterval(update,2000)
 }
 enabled.onchange=sync;
 document.addEventListener('visibilitychange',sync);
 enabled.checked=false
}
