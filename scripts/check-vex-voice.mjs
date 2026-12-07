import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {chromium} from 'playwright';
import {onRequestGet} from '../functions/api/voice-assets/[file].js';
const workerFile=(await readdir('dist/assets')).find(name=>/^vex-voice-worker-.*\.js$/.test(name));
assert.ok(workerFile,'Built VEX voice worker missing');
const workerPath='/assets/'+workerFile;
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>VEX speech smoke test</title>');return;}
  if(path===workerPath){
   res.setHeader('Content-Type','text/javascript');res.end(await readFile('dist'+path));return;
  }
  if(path.startsWith('/api/voice-assets/')){
   const result=await onRequestGet({params:{file:path.split('/').pop()},request:new Request('http://localhost'+path,{headers:req.headers})});
   res.writeHead(result.status,Object.fromEntries(result.headers));
   if(result.body)Readable.fromWeb(result.body).pipe(res);else res.end();return;
  }
  res.writeHead(404);res.end();
 }catch(e){res.writeHead(500);res.end(String(e));}
});
let browser;
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage();
 page.on('console',m=>console.log(m.text()));
 page.on('pageerror',e=>console.error(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);
 const result=await page.evaluate(workerPath=>new Promise((resolve,reject)=>{
  const worker=new Worker(workerPath,{type:'module'});
  const timer=setTimeout(()=>{worker.terminate();reject(Error('Speech smoke test timed out'));},210000);
  worker.onerror=e=>{clearTimeout(timer);worker.terminate();reject(Error(e.message));};
  worker.onmessage=({data})=>{
   if(data.type==='status'){console.log(data.message);return;}
   clearTimeout(timer);worker.terminate();
   if(data.type==='error'){reject(Error(data.message));return;}
   const pcm=new Float32Array(data.pcm);
   let energy=0,finite=true;for(const sample of pcm){finite&&=Number.isFinite(sample);energy+=sample*sample;}
   resolve({samples:pcm.length,sampleRate:data.sampleRate,rms:Math.sqrt(energy/pcm.length),finite});
  };
  worker.postMessage({text:'Привіт! Мене звати Векс.'});
 }),workerPath);
 console.log('Real synthesis result:',result);
 assert.ok(result.finite&&result.samples>result.sampleRate*.3&&result.rms>.0001,'Expected non-silent finite PCM from Mykyta voice');
}finally{
 if(browser)await browser.close();
 server.closeAllConnections();server.close();
}
