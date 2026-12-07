import {requestImage,remainingAllowance,errorText} from './puter-test-core.mjs';
const $=id=>document.getElementById(id);
let sdk=null,ready=false,busy=false,remaining=null,lastUrl='';
const status=text=>{$('status').textContent=text;};
function controls(){ $('connect').disabled=busy;$('test').disabled=busy||!ready;$('generate').disabled=busy||!ready||!(remaining>0); }
function loadSDK(){
  if(window.puter?.ai?.txt2img)return Promise.resolve(window.puter);
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://js.puter.com/v2/';script.async=true;
    const timer=setTimeout(()=>{script.remove();reject(Error('SDK timeout'));},15000);
    script.onload=()=>{clearTimeout(timer);window.puter?.ai?.txt2img?resolve(window.puter):reject(Error('SDK unavailable'));};
    script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('SDK unavailable'));};
    document.head.append(script);
  });
}
async function usage(){
  remaining=remainingAllowance(await sdk.auth.getMonthlyUsage());
  return remaining===null?'Залишок квоти невідомий.':remaining<=0?'Квоту вичерпано.':'Залишок квоти за даними Puter: $'+(remaining/100000000).toFixed(4)+' в еквіваленті ресурсів.';
}
$('connect').onclick=async()=>{
  if(busy)return;busy=true;controls();
  try{
    if(!sdk){status('Завантажую офіційний SDK Puter…');sdk=await loadSDK();
      if(!sdk.auth.isSignedIn()){status('SDK готовий. Натисни «Підключити Puter» ще раз для входу.');return;}}
    // A separate click after SDK loading preserves the browser user gesture.
    if(!sdk.auth.isSignedIn())await sdk.auth.signIn();
    ready=true;status(await usage());
  }catch(e){status(errorText(e));}finally{busy=false;controls();}
};
async function showImage(image,test){
  const source=image?.src;
  if(typeof source!=='string'||!(/^(https:|blob:|data:image\/(?:png|jpeg|webp|gif);base64,)/i.test(source)))throw Error('Invalid image');
  $('result').src=source;$('result').hidden=false;
  await $('result').decode();
  if(lastUrl)URL.revokeObjectURL(lastUrl);lastUrl='';$('download').hidden=true;
  try{
    const response=await fetch(source);if(!response.ok)throw Error('Download');
    const blob=await response.blob();if(!['image/png','image/jpeg','image/webp','image/gif'].includes(blob.type))throw Error('Image type');
    lastUrl=URL.createObjectURL(blob);$('download').href=lastUrl;$('download').download='nova-puter.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'})[blob.type];$('download').hidden=false;
  }catch{} // The preview remains usable; remote URLs may prevent downloading.
  status(test?'Технічний тест завершено: це демонстраційне зображення, а не реальна генерація.':'Зображення отримано від '+$('model').value+'.');
}
async function run(test){
  if(busy||!ready)return;
  const prompt=$('prompt').value,model=$('model').value;
  if(!prompt.trim()){status('Введи опис.');return;}
  if(!test&&!confirm('Реальна генерація використовує квоту Puter. Вартість залежить від моделі; безкоштовність конкретного запиту не гарантована. Продовжити лише якщо ти погоджуєшся витратити доступну квоту. Не підтверджуй платіж або додавання картки.'))return;
  busy=true;controls();$('download').hidden=true;$('result').hidden=true;status(test?'Перевіряю тестовий API…':'Створюю зображення…');
  try{await showImage(await requestImage(sdk,prompt,model,test),test);}
  catch(e){status(errorText(e));}
  finally{try{const info=await usage();status($('status').textContent+'\n'+info);}catch{remaining=null;}busy=false;controls();}
}
$('test').onclick=()=>run(true);$('generate').onclick=()=>run(false);controls();
