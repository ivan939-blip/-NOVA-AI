import {VEX_MODEL,VEX_MODEL_CACHE,piperIds,piperTextChunks,mykytaId,vexSpeechScales} from './vex-voice-data.js';
import {downloadModel} from './vex-model-download.js';
const base=new URL('../api/voice-assets/',self.location.href).href;
const runtimeFallback='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
let engine,stage='Запуск рушія';
const status=message=>self.postMessage({type:'status',message});
async function loadBytes(file,fallback){
 let cache;const url=base+file;
 try{cache=await caches.open(VEX_MODEL_CACHE);const hit=await cache.match(fallback);if(hit){status('VEX: модель знайдена в кеші.');return await hit.arrayBuffer();}}catch{}
 let last;
 for(const address of [url,fallback]){
  const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),90000);
  try{
   const res=await fetch(address,{credentials:'omit',signal:controller.signal});
   if(!res.ok||!res.body||res.headers.get('Content-Type')?.includes('text/html'))throw Error('HTTP '+res.status);
   const reader=res.body.getReader(),parts=[];let total=0,lastUpdate=0;
   for(;;){const {done,value}=await reader.read();if(done)break;parts.push(value);total+=value.length;if(total>100000000)throw Error('Файл завеликий');if(file==='model.onnx'&&Date.now()-lastUpdate>350){lastUpdate=Date.now();status('VEX: завантажено '+(total/1048576).toFixed(1)+' МБ моделі');}}
   const bytes=new Uint8Array(total);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length;}
   if(cache)void cache.put(fallback,new Response(bytes)).catch(()=>{});
   return bytes.buffer;
  }catch(e){last=e;}finally{clearTimeout(timeout);}
 }
 throw Error('Не вдалося завантажити '+file+': '+(last?.message||'невідома помилка'));
}
async function loadRuntime(){
 let last;
 for(const root of [base,runtimeFallback]){
  try{
   const ort=await import(/* @vite-ignore */ root+'ort.wasm.min.mjs');
   ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=root;
   return ort;
  }catch(e){last=e;}
 }
 throw Error('Рушій ONNX недоступний: '+last?.message);
}
async function initialize(){
 if(!engine)engine=(async()=>{
  self.postMessage({type:'status',message:'Завантажую голос Микита та рушій синтезу…'});
  const ort=await loadRuntime();
  stage='Конфігурація голосу';
  status('VEX: завантажую конфігурацію голосу…');
  const config=JSON.parse(new TextDecoder().decode(await loadBytes('model.onnx.json',VEX_MODEL+'.json')));
  const sid=mykytaId(config);
  stage='Завантаження моделі (77 МБ)';
  status('VEX: завантажую голосову модель (~77 МБ)…');
  let modelCache;try{modelCache=await caches.open(VEX_MODEL_CACHE);}catch{}
  const model=await downloadModel({url:base+'model.onnx',cacheKey:VEX_MODEL,cache:modelCache,status});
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
    scales:new ort.Tensor('float32',Float32Array.from(vexSpeechScales(data.speed)),[3]),
    sid:tensor([sid])
   });
   const pcm=result[session.outputNames[0]].data;
   if(!(pcm instanceof Float32Array)||!pcm.length)throw Error('Порожнє аудіо.');
   parts.push(pcm.slice(),new Float32Array(Math.round(sampleRate*.06)));
  }
  const total=parts.reduce((n,p)=>n+p.length,0),pcm=new Float32Array(total);
  let offset=0,peak=.01;for(const part of parts){pcm.set(part,offset);offset+=part.length;for(const v of part)peak=Math.max(peak,Math.abs(v));}
  for(let i=0;i<pcm.length;i++)pcm[i]*=.94/peak;
  self.postMessage({type:'audio',pcm:pcm.buffer,sampleRate},[pcm.buffer]);
 }catch(error){self.postMessage({type:'error',message:stage+': '+String(error?.message||error)});}
};
