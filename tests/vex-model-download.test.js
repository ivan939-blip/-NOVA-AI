import test from 'node:test';
import assert from 'node:assert/strict';
import {downloadModel} from '../src/vex-model-download.js';
import {onRequestGet} from '../functions/api/voice-assets/[file].js';
const original=Uint8Array.from({length:17},(_,i)=>i);
function cache(){const entries=new Map();return {match:async k=>entries.get(k)?.clone(),put:async(k,v)=>entries.set(k,v.clone())};}
function response(range){const [start,end]=range.match(/\d+/g).map(Number),last=Math.min(end,original.length-1);return new Response(original.slice(start,last+1),{status:206,headers:{'Content-Range':'bytes '+start+'-'+last+'/'+original.length}});}
test('retry only interrupted range, preserve already downloaded chunks on restart',async()=>{
 const disk=cache(),calls=[];
 const options={url:'https://example.org/model',cacheKey:'https://example.org/pinned',cache:disk,chunkSize:4,retries:2,timeoutMs:1000};
 await assert.rejects(downloadModel({...options,fetcher:async(_,init)=>{const range=init.headers.Range;calls.push(range);if(range==='bytes=8-11')throw Error('connection lost');return response(range);}}),/перервано/);
 assert.deepEqual(calls,['bytes=0-3','bytes=4-7','bytes=8-11','bytes=8-11']);
 calls.length=0;
 const data=await downloadModel({...options,fetcher:async(_,init)=>{calls.push(init.headers.Range);return response(init.headers.Range);}});
 assert.deepEqual(calls,['bytes=8-11','bytes=12-15','bytes=16-16']);
 assert.deepEqual(new Uint8Array(data),original);
});
test('reject full response instead of accepting invalid partial data',async()=>{
 await assert.rejects(downloadModel({url:'https://example.org/model',cacheKey:'https://example.org/pinned',chunkSize:4,retries:1,fetcher:async()=>new Response(original)}),/не підтримує докачування/);
});
test('proxy rejects oversized ranges without contacting upstream',async()=>{
 const r=await onRequestGet({params:{file:'model.onnx'},request:new Request('https://nova.test/api/voice-assets/model.onnx',{headers:{Range:'bytes=0-99999999'}})});
 assert.equal(r.status,416);
});
