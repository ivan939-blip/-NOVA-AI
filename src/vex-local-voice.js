// Optional on-device voice. AudioContext is resumed during the user's click.
let worker,context,source,serial=0,timer;
export function stopLocalVex(){
 serial++;clearTimeout(timer);timer=null;
 if(worker){worker.terminate();worker=null;}
 if(source){try{source.stop();}catch{}source=null;}
}
export function localVexSupported(){return typeof Worker==='function'&&Boolean(globalThis.AudioContext||globalThis.webkitAudioContext);}
export function playLocalVex(text,{status,end,error}){
 if(!localVexSupported()){error('Локальний голос не підтримується цим браузером.');return false;}
 // Keep a warm worker for consecutive replies; terminate it if a job is interrupted.
 if(timer||source){stopLocalVex();}
 const id=++serial;
 try{
  context ||= new (globalThis.AudioContext||globalThis.webkitAudioContext)();
  const ready=context.resume();
  worker ||= new Worker(new URL('./vex-voice-worker.js',import.meta.url),{type:'module'});
  const fail=message=>{if(id!==serial)return;stopLocalVex();error(message);};
  worker.onerror=()=>fail('Не вдалося запустити локальний рушій голосу.');
  worker.onmessage=async({data})=>{
   if(id!==serial)return;
   if(data.type==='status'){status(data.message);return;}
   if(data.type==='error'){fail(data.message);return;}
   if(data.type!=='audio')return;
   clearTimeout(timer);timer=null;
   try{
    await ready;if(id!==serial)return;
    if(context.state!=='running')throw Error('Натисни озвучення ще раз, щоб дозволити звук.');
    const pcm=new Float32Array(data.pcm);
    const buffer=context.createBuffer(1,pcm.length,data.sampleRate);buffer.copyToChannel(pcm,0);
    source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);
    source.onended=()=>{if(id!==serial)return;source=null;end();};
    status('VEX говорить голосом Микита…');source.start();
   }catch(e){fail(e.message);}
  };
  timer=setTimeout(()=>fail('Локальна генерація голосу перевищила час очікування. Спробуй коротший текст або системний голос.'),180000);
  ready.catch(e=>fail(e.message));
  worker.postMessage({text});return true;
 }catch(e){stopLocalVex();error(e.message);return false;}
}
