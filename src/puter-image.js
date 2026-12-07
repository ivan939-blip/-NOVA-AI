export const PUTER_MODEL='gpt-image-2.6-sunburst';
export function imageRatio(prompt){
  const p=String(prompt).toLowerCase();
  if(/(?:^|[^\d])(?:1\s*[:xх×/]\s*1|3\s*(?:на|[:xх×/])\s*3|1\s+на\s+1)(?!\d)|квадрат|square/u.test(p))return '1:1';
  if(/16\s*(?:на|[:xх×/])\s*9|горизонталь|landscape|wide format/u.test(p))return '16:9';
  if(/9\s*(?:на|[:xх×/])\s*16|вертикаль|portrait format/u.test(p))return '9:16';
  return /обкладин|альбом|постер|cover art|album cover|poster|industrial dance|індустріал\s+денс/u.test(p)?'1:1':'9:16';
}
export class PuterUnavailable extends Error{}
export function puterError(error){
  if(error instanceof PuterUnavailable)return {fallback:true,message:error.message};
  const info=[error?.code,error?.errorCode,error?.error,error?.message,error?.msg].filter(x=>typeof x==='string').join(' ');
  if(/moderation|safety|content.policy|content.filter/i.test(info))return {fallback:false,message:'Модель відхилила опис. Зміни його та спробуй знову.'};
  if(/insufficient_funds|quota|allowance|subscription_required|card_verification_required|payment_required/i.test(info))return {fallback:true,message:'Puter повідомив про нестачу квоти або необхідність оплати. Не додавай платіжні дані.'};
  if(/popup_blocked|auth_window_closed|unsupported_origin/i.test(info))return {fallback:false,message:'Вхід у Puter не завершено. Спробуй у Chrome.'};
  return {fallback:false,message:'Puter не завершив генерацію. Автоматичних повторів немає. Спробуй пізніше.'};
}
export async function generatePuter(sdk,prompt){
  const ratio=imageRatio(prompt);
  const [w,h]=ratio.split(':').map(Number);
  let usage;
  try{usage=await sdk.auth.getMonthlyUsage();}catch{throw new PuterUnavailable('Не вдалося перевірити квоту Puter. Запит не надіслано.');}
  const balance=usage?.allowanceInfo?.remaining;
  if(!Number.isFinite(balance)||balance<=0)throw new PuterUnavailable('Безкоштовна квота Puter вичерпана або недоступна. Запит не надіслано.');
  const image=await sdk.ai.txt2img(prompt,{model:PUTER_MODEL,quality:'medium',ratio:{w,h},test_mode:false});
  return {source:image?.src,ratio};
}
let pendingSDK;
export function loadPuter(){
  if(globalThis.puter?.ai?.txt2img)return Promise.resolve(globalThis.puter);
  if(pendingSDK)return pendingSDK;
  pendingSDK=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://js.puter.com/v2/';script.async=true;
    const fail=()=>{clearTimeout(timer);script.remove();reject(new PuterUnavailable('Не вдалося завантажити Puter.'))};
    const timer=setTimeout(fail,15000);
    script.onerror=fail;
    script.onload=()=>{clearTimeout(timer);if(globalThis.puter?.ai?.txt2img)resolve(globalThis.puter);else fail();};
    document.head.append(script);
  }).catch(e=>{pendingSDK=null;throw e;});
  return pendingSDK;
}
export async function puterImageData(source){
  if(typeof source!=='string'||!(/^(https:|blob:|data:image\/(?:png|jpeg|webp|gif);base64,)/i.test(source)))throw Error('Invalid image source');
  if(source.startsWith('data:'))return source;
  const response=await fetch(source,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('Image fetch failed');
  const blob=await response.blob();
  if(!['image/png','image/jpeg','image/webp','image/gif'].includes(blob.type)||blob.size>32*1024*1024)throw Error('Invalid image');
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
}
