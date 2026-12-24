const calls=new Map();
const minute=60000;
let windowStart=0,requests=0,retryUntil=0;

function json(body,status,origin,headers={}){
 return Response.json(body,{status,headers:{
  'Cache-Control':'no-store',
  'Vary':'Origin',
  ...(origin?{'Access-Control-Allow-Origin':origin,'Access-Control-Expose-Headers':'Retry-After'}:{}),
  ...headers
 }})
}

function normalizedReports(entities,now){
 const reports=[];
 for(const entity of entities){
  if(entity?.kind_id!=='alert.police'||entity.geom?.type!=='Point'||!Array.isArray(entity.geom.coordinates)||
   (typeof entity.id!=='string'&&!Number.isSafeInteger(entity.id)))continue;
  const [lon,lat]=entity.geom.coordinates;
  const expiresAt=Date.parse(entity.expires_at)/1000;
  const createdAt=Date.parse(entity.first_seen_at??entity.last_seen_at)/1000;
  const lastConfirmedAt=Date.parse(entity.last_seen_at)/1000;
  if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180||
   !Number.isFinite(expiresAt)||expiresAt<=now||!Number.isFinite(createdAt))continue;
  reports.push({id:String(entity.id),lat,lon,createdAt,expiresAt,lastConfirmedAt,
   confirmationCount:Number.isInteger(entity.confirm_count)&&entity.confirm_count>0?entity.confirm_count:0})
 }
 return reports
}

async function loadReports(lat,lon,radius){
 const url=new URL('https://app.codriver.io/v2/entities/nearby');
 url.search=new URLSearchParams({lat, lng:lon, radius});
 url.searchParams.append('sources[]','community-incidents');
 const response=await fetch(url,{signal:AbortSignal.timeout(8000),headers:{Accept:'application/json'}});
 if(response.status===429){
  const retry=response.headers.get('Retry-After');
  const seconds=retry&&/^\d+$/.test(retry)?Number(retry):Math.ceil((Date.parse(retry)-Date.now())/1000);
  retryUntil=Date.now()+Math.max(60,Number.isFinite(seconds)?seconds:60)*1000;
  return null
 }
 if(!response.ok)throw Error('codriver unavailable');
 const data=await response.json();
 if(!Array.isArray(data.entities))throw Error('Invalid codriver response');
 if(Array.isArray(data.sources)&&!data.sources.some(source=>source.id==='community-incidents'&&source.status==='online')){
  throw Error('codriver reports unavailable')
 }
 return normalizedReports(data.entities,Date.now()/1000)
}

export default {
 async fetch(request,env){
  const url=new URL(request.url),origin=request.headers.get('Origin');
  const allowedOrigin=origin===env.MAP_ORIGIN?origin:null;
  if(origin!==env.MAP_ORIGIN&&!(env.LOCAL===true&&!origin))return json({error:'Origin not allowed'},403);
  if(url.pathname!=='/api/codriver')return json({error:'Not found'},404,allowedOrigin);
  if(request.method!=='GET')return json({error:'Method not allowed'},405,allowedOrigin,{Allow:'GET'});
  const fields=['lat','lon','radius'].map(name=>url.searchParams.get(name));
  const [lat,lon,radius]=fields.map(Number);
  if(fields.some(field=>!field?.trim())||!Number.isFinite(lat)||Math.abs(lat)>90||
   !Number.isFinite(lon)||Math.abs(lon)>180||!Number.isInteger(radius)||radius<100||radius>50000){
   return json({error:'Invalid coordinates or radius'},400,allowedOrigin)
  }
  const now=Date.now(),key=[lat.toFixed(3),lon.toFixed(3),radius].join('/');
  let entry=calls.get(key);
  if(!entry||entry.expires<=now){
   if(now-windowStart>=minute){windowStart=now;requests=0}
   if(now<retryUntil||requests>=55){
    const seconds=Math.ceil((Math.max(retryUntil,windowStart+minute)-now)/1000);
    return json({error:'Try again later'},429,allowedOrigin,{'Retry-After':String(seconds)})
   }
   requests++;
   calls.delete(key);
   if(calls.size>=128)calls.delete(calls.keys().next().value);
   entry={expires:now+20000,result:loadReports(lat,lon,radius)};
   calls.set(key,entry)
  }
  try{
   const reports=await entry.result,serverTime=Date.now()/1000;
   if(reports===null){
    return json({error:'codriver rate limit'},429,allowedOrigin,
     {'Retry-After':String(Math.max(1,Math.ceil((retryUntil-Date.now())/1000)))})
   }
   return json({serverTime,reports:reports.filter(report=>report.expiresAt>serverTime)},200,allowedOrigin)
  }catch{
   if(calls.get(key)===entry)calls.delete(key);
   return json({error:'codriver feed unavailable'},502,allowedOrigin)
  }
 }
};
