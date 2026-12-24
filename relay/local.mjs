import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import codriver from './codriver.mjs';

const origin='http://127.0.0.1:8080';
const files=new Set(['index.html','app.js','arc.css','map.js','map.css','sightings.js','cameras.js',
 'Manrope.ttf','app.webmanifest','192.png','512.png']);
const types={html:'text/html',js:'text/javascript',css:'text/css',ttf:'font/ttf',
 webmanifest:'application/manifest+json',png:'image/png'};

createServer(async (request,response)=>{
 if(request.headers.host!=='127.0.0.1:8080'){response.writeHead(403).end();return}
 const url=new URL(request.url,origin);
 try{
  if(url.pathname==='/api/codriver'){
   const result=await codriver.fetch(new Request(url,{method:request.method,headers:request.headers}),
    {MAP_ORIGIN:origin,LOCAL:true});
   response.writeHead(result.status,Object.fromEntries(result.headers)).end(Buffer.from(await result.arrayBuffer()));
   return
  }
  const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(request.method!=='GET'||!files.has(file)){response.writeHead(404).end();return}
  const content=await readFile(new URL('../'+file,import.meta.url));
  const body=file==='index.html'?content.toString('utf8')
   .replace(/name="codriver-endpoint" content="[^"]*"/,'name="codriver-endpoint" content="/api/codriver"'):content;
  response.writeHead(200,{'Content-Type':types[file.split('.').at(-1)],'Cache-Control':'no-store'}).end(body)
 }catch{
  response.writeHead(500).end('Arc Drive could not load this resource.')
 }
}).listen(8080,'127.0.0.1',()=>console.log('Arc Drive with the codriver relay: '+origin));
