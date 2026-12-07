import {imageRatio} from './puter-image.js';
import {studioStyle} from './image-studio-settings.js';
const BASE='https://aihorde.net/api/v2';
const HEADERS={'apikey':'0000000000','Client-Agent':'NOVA-AI:1.0:github.com/ivan939-blip/-NOVA-AI','Content-Type':'application/json'};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function abortError(){return new DOMException('Aborted','AbortError');}
function delay(ms,signal){return new Promise((resolve,reject)=>{if(signal?.aborted){reject(abortError());return;}const timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve();},ms);function stop(){clearTimeout(timer);reject(abortError());}signal?.addEventListener('abort',stop,{once:true});});}
export function hordePayload(prompt,{aspectRatio,artStyle}={}){
 const text=String(prompt).trim();if(!text||text.length>1800)throw Error('Введи опис до 1800 символів.');
 const ratio=['1:1','9:16','16:9'].includes(aspectRatio)?aspectRatio:imageRatio(text);
 const [width,height]=({'1:1':[512,512],'9:16':[384,640],'16:9':[640,384]})[ratio];
 const style=studioStyle(artStyle);
 return {ratio,body:{prompt:[text,style].filter(Boolean).join(', '),params:{width,height,steps:20,n:1},nsfw:false,censor_nsfw:true, trusted_workers:true,shared:false,r2:false,allow_downgrade:true}};
}
export function hordeImageSource(value){
 if(typeof value!=='string'||value.length>24*1024*1024)throw Error('AI Horde не повернув коректне зображення.');
 const encoded=value.replace(/^data:image\/(?:png|jpeg|webp);base64,/i,'');
 if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)||!encoded)throw Error('AI Horde повернув непідтримуваний формат зображення.');
 const b=atob(encoded.slice(0,Math.min(encoded.length,32)));
 const mime=b.startsWith('\x89PNG\r\n\x1a\n')?'png':b.startsWith('\xff\xd8\xff')?'jpeg':b.startsWith('RIFF')&&b.slice(8,12)==='WEBP'?'webp':null;
 if(!mime)throw Error('AI Horde повернув пошкоджені дані.');
 return 'data:image/'+mime+';base64,'+encoded;
}
export async function generateHorde(prompt,{aspectRatio,artStyle,signal,onProgress=()=>{},fetcher=fetch,sleep=delay}={}){
 const {body,ratio}=hordePayload(prompt,{aspectRatio,artStyle});
 let id='',completed=false;
 async function request(path,options={}){
  if(signal?.aborted)throw abortError();
  const res=await fetcher(BASE+path,{headers:HEADERS,credentials:'omit',...options,signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(20000)])});
  if(!res.ok)throw Error(res.status===429?'AI Horde обмежив частоту запитів. Спробуй пізніше.':res.status===503?'AI Horde тимчасово недоступний.':'AI Horde відхилив запит (HTTP '+res.status+').');
  return res.json();
 }
 try{
  const start=await request('/generate/async',{method:'POST',body:JSON.stringify(body)});
  if(typeof start.id!=='string'||!UUID.test(start.id))throw Error('AI Horde не повернув номер завдання.');
  id=start.id;onProgress('Запит прийнято. Очікую в черзі…');
  for(let attempt=0;attempt<100;attempt++){
   await sleep(5000,signal);
   const state=await request('/generate/check/'+id);
   if(state.faulted||state.is_possible===false)throw Error('Наразі немає доступного виконавця AI Horde для цього запиту.');
   if(state.done){
    const full=await request('/generate/status/'+id);completed=true;
    const image=full.generations?.find(g=>g&&!g.censored&&(!g.state||g.state==='ok')&&typeof g.img==='string');
    if(!image)throw Error('AI Horde не повернув придатне зображення.');
    return {source:hordeImageSource(image.img),model:String(image.model||'AI Horde').slice(0,100),ratio};
   }
   const position=Number.isFinite(state.queue_position)?Math.max(0,state.queue_position):null;
   onProgress(state.processing>0?'AI Horde генерує зображення…':'AI Horde: у черзі'+(position!==null?' · позиція '+position:'')+'…');
  }
  throw Error('Час очікування AI Horde вичерпано. Спробуй пізніше.');
 }finally{
  if(id&&!completed){try{await fetcher(BASE+'/generate/status/'+id,{method:'DELETE',headers:HEADERS,credentials:'omit',signal:AbortSignal.timeout(8000)});}catch{}}
 }
}
