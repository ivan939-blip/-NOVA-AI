import {imageRatio} from './puter-image.js';
import {studioStyle} from './image-studio-settings.js';
const BASE='https://aihorde.net/api/v2';
const HEADERS={'apikey':'0000000000','Client-Agent':'NOVA-AI:1.0:github.com/ivan939-blip/-NOVA-AI','Content-Type':'application/json'};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function abortError(){return new DOMException('Aborted','AbortError');}
function delay(ms,signal){return new Promise((resolve,reject)=>{if(signal?.aborted){reject(abortError());return;}const timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve();},ms);function stop(){clearTimeout(timer);reject(abortError());}signal?.addEventListener('abort',stop,{once:true});});}
export const HORDE_QUALITY=Object.freeze([['fast','Швидко'],['balanced','Баланс'],['high','Детальніше']].map(Object.freeze));
const QUALITY={
 fast:{steps:15,sizes:{'1:1':[384,384],'9:16':[320,576],'16:9':[576,320]}},
 balanced:{steps:20,sizes:{'1:1':[512,512],'9:16':[384,704],'16:9':[704,384]}},
 high:{steps:28,sizes:{'1:1':[768,768],'9:16':[576,1024],'16:9':[1024,576]}}
};
const modelName=name=>typeof name==='string'&&name.length>0&&name.length<=120&&!/[\u0000-\u001f\u007f]/.test(name);
export async function listHordeModels({fetcher=fetch,signal}={}){
 const res=await timedFetch(fetcher,BASE+'/status/models?type=image',{credentials:'omit',cache:'no-store'},signal,10000);
 if(!res.ok)throw Error('Не вдалося отримати список моделей AI Horde.');
 const data=await res.json();
 if(!Array.isArray(data))throw Error('AI Horde повернув некоректний список моделей.');
 // Show a curated list of general-purpose models, ordered by online worker count.
 const seen=new Set();
 return data.filter(x=>x&&modelName(x.name)&&Number.isFinite(x.count)&&x.count>0&&/^(stable.diffusion|sdxl|flux|dreamshaper|realistic.vision|deliberate|juggernaut|albedobase|animagine|openjourney|anything)/i.test(x.name)&&!/nsfw|porn|xxx|hentai|explicit/i.test(x.name))
 .sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))
 .filter(x=>{if(seen.has(x.name))return false;seen.add(x.name);return true;})
 .slice(0,25).map(x=>({name:x.name,count:x.count,recommended:/^(realistic.vision|juggernaut|albedobase)/i.test(x.name)}));
}
export function hordePayload(prompt,{aspectRatio,artStyle,quality='balanced',model=''}={}){
 const text=String(prompt).trim();if(!text||text.length>1800)throw Error('Введи опис до 1800 символів.');
 const ratio=['1:1','9:16','16:9'].includes(aspectRatio)?aspectRatio:imageRatio(text);
 const settings=Object.hasOwn(QUALITY,quality)?QUALITY[quality]:QUALITY.balanced;
 const [width,height]=settings.sizes[ratio];
 if(model&&!modelName(model))throw Error('Некоректна назва моделі AI Horde.');
 const style=studioStyle(artStyle);
 return {ratio,body:{prompt:[text,style].filter(Boolean).join(', '),params:{width,height,steps:settings.steps,n:1},...(model?{models:[model]}:{}),nsfw:false,censor_nsfw:true, trusted_workers:true,shared:false,r2:true,allow_downgrade:true}};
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
async function timedFetch(fetcher,url,options,signal,ms=20000){
 const controller=new AbortController();
 const cancel=()=>controller.abort();
 if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(cancel,ms);
 try{return await fetcher(url,{...options,signal:controller.signal});}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
}
export async function resolveHordeImage(value,{fetcher=fetch,signal}={}){
 if(typeof value==='string'&&/^https:\/\//i.test(value)){
  const url=new URL(value);
  if(url.username||url.password||url.port||!url.hostname.endsWith('.r2.cloudflarestorage.com'))throw Error('AI Horde повернув непідтримуване посилання.');
  const response=await timedFetch(fetcher,url.href,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'},signal);
  if(!response.ok)throw Error('Не вдалося завантажити результат AI Horde.');
  const blob=await response.blob();
  if(!blob.size||blob.size>18*1024*1024)throw Error('Некоректний розмір зображення AI Horde.');
  const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return hordeImageSource(btoa(binary));
 }
 return hordeImageSource(value);
}
export async function generateHorde(prompt,{aspectRatio,artStyle,quality,model,signal,onProgress=()=>{},fetcher=fetch,sleep=delay}={}){
 const {body,ratio}=hordePayload(prompt,{aspectRatio,artStyle,quality,model});
 let id='',completed=false;
 async function request(path,options={}){
  if(signal?.aborted)throw abortError();
  const res=await timedFetch(fetcher,BASE+path,{headers:HEADERS,credentials:'omit',...options},signal);
  if(!res.ok)throw Error(res.status===429?'AI Horde обмежив частоту запитів. Спробуй пізніше.':res.status===503?'AI Horde тимчасово недоступний.':'AI Horde відхилив запит (HTTP '+res.status+').');
  return res.json();
 }
 try{
  const start=await request('/generate/async',{method:'POST',body:JSON.stringify(body)});
  if(typeof start.id!=='string'||!UUID.test(start.id))throw Error('AI Horde не повернув номер завдання.');
  id=start.id;onProgress('Запит прийнято. Очікую в черзі…');
  const deadline=Date.now()+8*60*1000;
  for(let attempt=0;attempt<100&&Date.now()<deadline;attempt++){
   await sleep(5000,signal);
   const state=await request('/generate/check/'+id);
   if(state.faulted||state.is_possible===false)throw Error('Наразі немає доступного виконавця AI Horde для цього запиту.');
   if(state.done){
    const full=await request('/generate/status/'+id);completed=true;
    const image=full.generations?.find(g=>g&&!g.censored&&(!g.state||g.state==='ok')&&typeof g.img==='string');
    if(!image)throw Error('AI Horde не повернув придатне зображення.');
    return {source:await resolveHordeImage(image.img,{fetcher,signal}),model:String(image.model||'AI Horde').slice(0,100),ratio};
   }
   const position=Number.isFinite(state.queue_position)?Math.max(0,state.queue_position):null;
   onProgress(state.processing>0?'AI Horde генерує зображення…':'AI Horde: у черзі'+(position!==null?' · позиція '+position:'')+'…');
  }
  throw Error('Час очікування AI Horde вичерпано. Спробуй пізніше.');
 }finally{
  if(id&&!completed){try{await timedFetch(fetcher,BASE+'/generate/status/'+id,{method:'DELETE',headers:HEADERS,credentials:'omit'},undefined,8000);}catch{}}
 }
}
