import {resolveHordeImage,hordeImageSource} from './horde-image.js';
const BASE='https://aihorde.net/api/v2';
const HEADERS={'apikey':'0000000000','Client-Agent':'NOVA-AI:1.0:github.com/ivan939-blip/-NOVA-AI','Content-Type':'application/json'};
const FORM='CodeFormers';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const aborted=()=>new DOMException('Aborted','AbortError');
export function facePayload(source){
 const image=hordeImageSource(source);
 const raw=image.slice(image.indexOf(',')+1);
 if(raw.length>7*1024*1024)throw Error('Фото завелике для AI-відновлення (до 5 МБ).');
 return {source_image:raw,forms:[{name:FORM}],slow_workers:true};
}
function sleep(ms,signal){return new Promise((resolve,reject)=>{if(signal?.aborted)return reject(aborted());const stop=()=>{clearTimeout(timer);reject(aborted());};const timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve();},ms);signal?.addEventListener('abort',stop,{once:true});});}
export async function restoreFace(source,{signal,onProgress=()=>{},fetcher=fetch,wait=sleep}={}){
 const body=facePayload(source);
 let id='',finished=false;
 async function request(path,options={},parent=signal){
  if(parent?.aborted)throw aborted();
  const c=new AbortController(),stop=()=>c.abort(),timer=setTimeout(stop,20000);
  parent?.addEventListener('abort',stop,{once:true});
  try{const r=await fetcher(BASE+path,{headers:HEADERS,credentials:'omit',redirect:'error',...options,signal:c.signal});if(!r.ok)throw Error('AI Horde Alchemy: HTTP '+r.status+'.');return await r.json();}
  finally{clearTimeout(timer);parent?.removeEventListener('abort',stop);}
 }
 try{
  onProgress('Надсилаю зображення…');
  const start=await request('/interrogate/async',{method:'POST',body:JSON.stringify(body)});
  if(typeof start.id!=='string'||!UUID.test(start.id))throw Error('Alchemy не повернув номер завдання.');
  id=start.id;onProgress('У черзі…');
  const deadline=Date.now()+6*60*1000;
  for(let i=0;i<72&&Date.now()<deadline;i++){
   await wait(5000,signal);
   const data=await request('/interrogate/status/'+id);
   const form=Array.isArray(data.forms)?data.forms.find(f=>f?.form===FORM):null;
   if(form?.state==='done'){
    finished=true;
    const result=form.result?.[FORM];
    if(typeof result!=='string')throw Error('CodeFormer не повернув зображення.');
    return await resolveHordeImage(result,{fetcher,signal});
   }
   if(['faulted','failed','cancelled','canceled'].includes(form?.state)||['done','partial','faulted','failed','cancelled','canceled'].includes(data.state)){finished=true;throw Error('Відновлення не завершено. Можливо, немає доступного виконавця.');}
   onProgress(data.state==='processing'||form?.state==='processing'?'Відновлюю обличчя…':'У черзі…');
  }
  throw Error('Час очікування вичерпано.');
 }finally{if(id&&!finished)try{await request('/interrogate/status/'+id,{method:'DELETE'},null);}catch{}}
}
export async function openFaceEditor(blob,{onSave}={}){
 if(!blob||!['image/png','image/jpeg','image/webp'].includes(blob.type)||blob.size>5*1024*1024)throw Error('Обери PNG, JPEG або WebP до 5 МБ.');
 const url=URL.createObjectURL(blob);
 const dialog=document.createElement('dialog');dialog.className='nova-local-photo-editor nova-face-editor';dialog.setAttribute('aria-label','AI-відновлення обличчя');
 dialog.innerHTML='<header><b>AI-відновлення обличчя · CodeFormer</b><button type="button" data-close aria-label="Закрити">×</button></header><div class="nova-local-preview"><img alt="Оригінал"/></div><div class="nova-local-controls"><p>Фото буде передано AI Horde та виконавцям мережі добровольців. Не використовуй приватні або чутливі фото. Результат може змінити риси обличчя. Оригінал не змінюється.</p><label><input type="checkbox" data-consent> Дозволяю надіслати саме це зображення для відновлення</label><button type="button" data-start disabled>AI-покращити обличчя</button><button type="button" data-cancel disabled>Скасувати запит</button><div class="nova-local-actions"><button type="button" data-before disabled>Було</button><button type="button" data-after disabled>Стало</button></div><button type="button" data-save disabled>Зберегти нову копію в бібліотеку</button><p role="status">Оригінальне зображення.</p></div>';
 const q=s=>dialog.querySelector(s),img=q('img'),status=q('[role=status]');
 img.src=url;
 let controller=null,result=null,closed=false,saving=false;
 function sync(){q('[data-start]').disabled=!!controller||saving||!q('[data-consent]').checked;q('[data-cancel]').disabled=!controller;q('[data-before]').disabled=!result;q('[data-after]').disabled=!result;q('[data-save]').disabled=!result||!!controller||saving;q('[data-close]').disabled=!!controller||saving;q('[data-consent]').disabled=!!controller||saving;}
 q('[data-consent]').onchange=sync;
 q('[data-start]').onclick=async()=>{
  if(controller||saving||!q('[data-consent]').checked)return;
  controller=new AbortController();const c=controller;result=null;img.src=url;sync();
  try{
   const source=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
   const data=await restoreFace(source,{signal:c.signal,onProgress:s=>{status.textContent=s;}});
   if(c.signal.aborted)throw aborted();
   const preview=new Image();preview.src=data;await preview.decode();
   if(c.signal.aborted)throw aborted();
   const copy=await (await fetch(data)).blob();if(!copy.size)throw Error('Порожній результат.');
   result={data,blob:copy};img.src=data;status.textContent='Готово. Порівняй версії перед збереженням.';
  }catch(e){status.textContent=c.signal.aborted?'Скасовано локально. Запит на скасування надіслано, якщо отримано його номер.':e.message||'Не вдалося відновити обличчя.';}
  finally{controller=null;sync();}
 };
 q('[data-cancel]').onclick=()=>{controller?.abort();status.textContent='Скасовую…';};
 q('[data-before]').onclick=()=>{img.src=url;status.textContent='Оригінал.';};
 q('[data-after]').onclick=()=>{if(result){img.src=result.data;status.textContent='Після відновлення.';}};
 q('[data-save]').onclick=async()=>{if(!result||saving||controller)return;saving=true;sync();try{await onSave(result.blob);q('[data-save]').textContent='✓ Копію збережено';status.textContent='Копію збережено в бібліотеці.';q('[data-save]').disabled=true;result.saved=true;}catch(e){status.textContent=e.message||'Не вдалося зберегти.';}finally{saving=false;sync();if(result?.saved)q('[data-save]').disabled=true;}};
 q('[data-close]').onclick=()=>dialog.close();
 dialog.addEventListener('cancel',e=>{if(controller||saving)e.preventDefault();});
 dialog.addEventListener('close',()=>{closed=true;controller?.abort();URL.revokeObjectURL(url);dialog.remove();},{once:true});
 document.body.append(dialog);dialog.showModal();sync();
}
