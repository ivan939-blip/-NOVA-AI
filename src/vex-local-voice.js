// Unlock sound on the user's gesture and keep generated speech ready for manual replay.
let worker,context,source,serial=0,timer,pending;
export function stopLocalVex(){
 serial++;clearTimeout(timer);timer=null;pending=null;
 if(worker){worker.terminate();worker=null;}
 if(source){try{source.stop();}catch{}source=null;}
}
export function localVexSupported(){return typeof Worker==='function'&&Boolean(globalThis.AudioContext||globalThis.webkitAudioContext);}
export function unlockLocalVex(){
 if(!localVexSupported())return Promise.resolve(false);
 try{
  context ||= new (globalThis.AudioContext||globalThis.webkitAudioContext)();
  return context.resume().then(()=>context.state==='running',()=>false);
 }catch{return Promise.resolve(false);}
}
export function hasPendingVex(){return !!pending;}
export async function replayLocalVex(){
 if(!pending)return false;
 const job=pending;
 const unlocked=await unlockLocalVex();
 if(job.id!==serial||pending!==job)return false;
 if(!unlocked){job.status('VEX: браузер заблокував звук. Натисни «Відтворити готовий звук».');return false;}
 try{
  const buffer=context.createBuffer(1,job.pcm.length,job.sampleRate);
  buffer.copyToChannel(job.pcm,0);
  source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);
  source.onended=()=>{if(job.id!==serial)return;source=null;job.end();};
  source.start();pending=null;job.status('VEX говорить голосом Микита…');return true;
 }catch(e){job.error(e.message);return false;}
}
export function playLocalVex(text,{status,end,error,speed}){
 if(!localVexSupported()){error('Локальний голос не підтримується цим браузером.');return false;}
 if(timer||source||pending)stopLocalVex();
 const id=++serial;
 try{
  // Never await resume before synthesis: mobile autoplay may keep the promise pending.
  void unlockLocalVex();
  worker ||= new Worker(new URL('./vex-voice-worker.js',import.meta.url),{type:'module'});
  const fail=message=>{if(id!==serial)return;stopLocalVex();error(message);};
  worker.onerror=e=>fail('Не вдалося запустити локальний рушій: '+(e.message||'помилка Web Worker'));
  worker.onmessage=({data})=>{
   if(id!==serial)return;
   if(data.type==='status'){armTimeout();status(data.message);return;}
   if(data.type==='error'){fail(data.message);return;}
   if(data.type!=='audio')return;
   clearTimeout(timer);timer=null;
   pending={id,pcm:new Float32Array(data.pcm),sampleRate:data.sampleRate,status,end,error};
   if(context?.state==='running'){void replayLocalVex();}
   else status('VEX: звук готовий. Натисни «Відтворити готовий звук».');
  };
  function armTimeout(){clearTimeout(timer);timer=setTimeout(()=>fail('Голос не відповідає. Натисни озвучення ще раз: завантажені фрагменти збережено.'),240000);}
  armTimeout();
  status('VEX: готую локальне озвучення…');
  worker.postMessage({text,speed});return true;
 }catch(e){stopLocalVex();error(e.message);return false;}
}
