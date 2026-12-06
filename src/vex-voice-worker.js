import {VEX_MODEL,VEX_MODEL_CACHE,piperIds,piperTextChunks,mykytaId} from './vex-voice-data.js';
const runtime='https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.20.1/';
let engine,stage='Запуск рушія';
async function loadFile(url){
 let cache;
 try{cache=await caches.open(VEX_MODEL_CACHE);const hit=await cache.match(url);if(hit)return hit;}catch{}
 const res=await fetch(url,{credentials:'omit'});
 if(!res.ok)throw Error('HTTP '+res.status+' під час завантаження '+(url.endsWith('.json')?'конфігурації':'моделі')+'.');
 if(cache)try{await cache.put(url,res.clone());}catch{}
 return res;
}
async function initialize(){
 if(!engine)engine=(async()=>{
  self.postMessage({type:'status',message:'Завантажую голос Микита та рушій синтезу…'});
  const ort=await import(/* @vite-ignore */ runtime+'ort.wasm.min.mjs');
  ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=runtime;
  stage='Конфігурація голосу';
  const config=await (await loadFile(VEX_MODEL+'.json')).json();
  const sid=mykytaId(config);
  stage='Завантаження моделі (77 МБ)';
  const model=await (await loadFile(VEX_MODEL)).arrayBuffer();
  self.postMessage({type:'status',message:'Ініціалізую локальний голос VEX…'});
  stage='Ініціалізація WebAssembly';
  const session=await ort.InferenceSession.create(model,{executionProviders:['wasm']});
  return {ort,config,sid,session};
 })().catch(e=>{engine=null;throw e;});
 return engine;
}
self.onmessage=async({data})=>{
 try{
  const {ort,config,sid,session}=await initialize();
  const chunks=piperTextChunks(data.text);
  if(!chunks.length)throw Error('Немає українського тексту для озвучення.');
  const sampleRate=config.audio.sample_rate;
  const parts=[];
  for(let i=0;i<chunks.length;i++){
   self.postMessage({type:'status',message:'Озвучую VEX: '+(i+1)+' / '+chunks.length});
   const ids=piperIds(chunks[i],config);
   const tensor=values=>new ort.Tensor('int64',BigInt64Array.from(values,BigInt),[values.length]);
   stage='Синтез фрагмента '+(i+1);
   const result=await session.run({
    input:new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length]),
    input_lengths:tensor([ids.length]),
    scales:new ort.Tensor('float32',Float32Array.from([.667,1,.8]),[3]),
    sid:tensor([sid])
   });
   const pcm=result[session.outputNames[0]].data;
   if(!(pcm instanceof Float32Array)||!pcm.length)throw Error('Порожнє аудіо.');
   parts.push(pcm.slice(),new Float32Array(Math.round(sampleRate*.12)));
  }
  const total=parts.reduce((n,p)=>n+p.length,0),pcm=new Float32Array(total);
  let offset=0,peak=.01;for(const part of parts){pcm.set(part,offset);offset+=part.length;for(const v of part)peak=Math.max(peak,Math.abs(v));}
  for(let i=0;i<pcm.length;i++)pcm[i]*=.94/peak;
  self.postMessage({type:'audio',pcm:pcm.buffer,sampleRate},[pcm.buffer]);
 }catch(error){self.postMessage({type:'error',message:stage+': '+String(error?.message||error)});}
};
