// Fixed allowlist: serve only public voice assets, never arbitrary user URLs.
const model='https://huggingface.co/rhasspy/piper-voices/resolve/664c651454f055ed34bd83f09e024ffbc0da09ac/uk/uk_UA/ukrainian_tts/medium/uk_UA-ukrainian_tts-medium.onnx';
const runtime='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
export const VOICE_ASSETS=Object.freeze({
 'model.onnx':{url:model,type:'application/octet-stream'},
 'model.onnx.json':{url:model+'.json',type:'application/json'},
 'ort.wasm.min.mjs':{url:runtime+'ort.wasm.min.mjs',type:'text/javascript; charset=utf-8'},
 'ort-wasm-simd-threaded.mjs':{url:runtime+'ort-wasm-simd-threaded.mjs',type:'text/javascript; charset=utf-8'},
 'ort-wasm-simd-threaded.wasm':{url:runtime+'ort-wasm-simd-threaded.wasm',type:'application/wasm'}
});
export async function onRequestGet({params,request}){
 const name=params?.file;
 if(typeof name!=='string'||!Object.hasOwn(VOICE_ASSETS,name))return new Response('Not found',{status:404});
 const asset=VOICE_ASSETS[name];
 const range=request?.headers.get('Range');
 if(range){const m=/^bytes=(\d+)-(\d+)$/.exec(range);if(name!=='model.onnx'||!m||!Number.isSafeInteger(+m[1])||!Number.isSafeInteger(+m[2])||+m[1]>+m[2]||+m[2]-+m[1]+1>4194304)return new Response('Invalid range',{status:416});}
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),25000);
 try{
  const upstream=await fetch(asset.url,{redirect:'follow',signal:controller.signal,headers:range?{Range:range}:{}});
  clearTimeout(timeout);
  if(!upstream.ok||!upstream.body)return new Response('Voice asset unavailable: '+upstream.status,{status:502});
  if(range&&upstream.status!==206){await upstream.body.cancel();return new Response('Range unsupported',{status:502});}
  const headers=new Headers({'Content-Type':asset.type,'Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'});
  const length=upstream.headers.get('Content-Length');if(length&&!upstream.headers.get('Content-Encoding'))headers.set('Content-Length',length);
  for(const key of ['Content-Range','Accept-Ranges']){const value=upstream.headers.get(key);if(value)headers.set(key,value);}
  return new Response(upstream.body,{status:upstream.status,headers});
 }catch{return new Response('Voice asset download failed',{status:502});}finally{clearTimeout(timeout);}
}
