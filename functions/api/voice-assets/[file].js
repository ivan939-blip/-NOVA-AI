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
export async function onRequestGet({params}){
 const name=params?.file;
 if(typeof name!=='string'||!Object.hasOwn(VOICE_ASSETS,name))return new Response('Not found',{status:404});
 const asset=VOICE_ASSETS[name];
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),25000);
 try{
  const upstream=await fetch(asset.url,{redirect:'follow',signal:controller.signal});
  clearTimeout(timeout);
  if(!upstream.ok||!upstream.body)return new Response('Voice asset unavailable: '+upstream.status,{status:502});
  const headers=new Headers({'Content-Type':asset.type,'Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'});
  const length=upstream.headers.get('Content-Length');if(length&&!upstream.headers.get('Content-Encoding'))headers.set('Content-Length',length);
  return new Response(upstream.body,{headers});
 }catch{return new Response('Voice asset download failed',{status:502});}finally{clearTimeout(timeout);}
}
