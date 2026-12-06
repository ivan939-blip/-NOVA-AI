// Chat-only wallpaper settings. Images never leave the browser.
export const THEME_KEY='nova-chat-theme-v1';
export const DEFAULT_THEME=Object.freeze({preset:'gothic',darkness:56,blur:1,intensity:70,customImage:''});
export const THEMES=Object.freeze([
  {id:'gothic',name:'Готична ніч'},
  {id:'neon',name:'Неоновий дощ'},
  {id:'moon',name:'Місячний собор'},
  {id:'industrial',name:'Індустріальний туман'},
  {id:'void',name:'Фіолетова безодня'},
  {id:'plain',name:'Без фону'},
  {id:'custom',name:'Власне зображення'}
]);
const validImage=s=>typeof s==='string'&&s.length<=1500000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
const clamp=(v,min,max,fallback)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v))):fallback;
export function normalizeTheme(value){
  const v=value&&typeof value==='object'?value:{};
  const customImage=validImage(v.customImage)?v.customImage:'';
  const preset=THEMES.some(t=>t.id===v.preset)&&!(v.preset==='custom'&&!customImage)?v.preset:DEFAULT_THEME.preset;
  return {preset,darkness:clamp(v.darkness,25,90,56),blur:clamp(v.blur,0,12,1),intensity:clamp(v.intensity,0,100,70),customImage};
}
function scene(id){
  const base='<defs><linearGradient id="sky" x2=".1" y2="1"><stop stop-color="#100d24"/><stop offset=".54" stop-color="#442758"/><stop offset="1" stop-color="#0b0915"/></linearGradient><radialGradient id="glow"><stop stop-color="#c69cff" stop-opacity=".64"/><stop offset="1" stop-color="#65378b" stop-opacity="0"/></radialGradient><linearGradient id="fog" x2="0" y2="1"><stop stop-color="#cba0fc" stop-opacity="0"/><stop offset=".6" stop-color="#b98ef0" stop-opacity=".25"/><stop offset="1" stop-color="#100d20"/></linearGradient></defs><rect width="600" height="1000" fill="url(#sky)"/><ellipse cx="310" cy="310" rx="330" ry="400" fill="url(#glow)"/>';
  const stars=Array.from({length:45},(_,i)=>'<circle cx="'+((i*137+41)%600)+'" cy="'+((i*67+29)%430)+'" r="'+(i%5===0?1.8:.8)+'" fill="#e7d2ff" opacity=".55"/>').join('');
  const towers=Array.from({length:9},(_,i)=>{const x=i*76-30,h=160+(i*97)%210,y=750-h;return '<path d="M'+x+' 1000V'+y+'l30 -'+(55+i%3*25)+' 30 '+(55+i%3*25)+'v'+(1000-y)+'Z" fill="'+(i%2?'#151121':'#21182f')+'"/><path d="M'+(x+25)+' '+(y+28)+'v70h10v-70l-5 -16Z" fill="#bd7af4" opacity=".65"/>';}).join('');
  let art='';
  if(id==='gothic'||id==='moon'){
    art=stars+'<circle cx="'+(id==='moon'?330:390)+'" cy="220" r="'+(id==='moon'?110:73)+'" fill="#d8c8ef" opacity=".86"/>'+towers;
    if(id==='moon')art+='<path d="M155 1000V570L220 500V390L300 245L380 390V500L445 570V1000Z" fill="#171020" stroke="#82589e" stroke-width="2"/><path d="M260 710V545Q300 455 340 545V710Z" fill="#b77de3" opacity=".8"/><path d="M300 510V710M260 610H340" stroke="#291936" stroke-width="7"/><circle cx="300" cy="430" r="34" fill="#8552ad" stroke="#c69ef4" stroke-width="4"/><path d="M266 430H334M300 396V464" stroke="#24162f" stroke-width="5"/>';
    else art+='<path d="M0 900Q100 750 200 870T400 820T600 870V1000H0Z" fill="#100d1c"/><path d="M45 820V320M45 410L0 350M45 440l90 -105M555 820V300M555 440l-100 -90" stroke="#171121" stroke-width="12" fill="none"/>';
  }else if(id==='neon'||id==='industrial'){
    art=Array.from({length:12},(_,i)=>{const x=i*53-8,y=250+(i*83)%310;return '<rect x="'+x+'" y="'+y+'" width="46" height="'+(1000-y)+'" fill="'+(i%2?'#1a1528':'#100f21')+'"/><rect x="'+(x+8)+'" y="'+(y+20)+'" width="5" height="'+(110+i%4*25)+'" fill="'+(i%3===0?'#e46ac5':'#8a79ed')+'" opacity=".65"/>';}).join('');
    if(id==='neon') art+='<path d="M260 1000L296 625L330 625L480 1000Z" fill="#2c2145"/><path d="M270 1000L301 640M440 1000L326 640" stroke="#ae71ec" stroke-width="4" opacity=".7"/>'+Array.from({length:65},(_,i)=>'<path d="M'+(i*79%650)+' '+(i*149%1000)+'l-22 72" stroke="#bba3ff" stroke-width="1" opacity=".23"/>').join('');
    else art+='<path d="M10 670H585M80 670V510H350V740M190 670V440H520V700" fill="none" stroke="#433350" stroke-width="22"/><path d="M90 1000V630M510 1000V500" stroke="#292033" stroke-width="34"/><ellipse cx="300" cy="720" rx="360" ry="145" fill="#a58bb9" opacity=".16"/>';
  }else art=stars+'<g fill="none" stroke="#a16ae8" opacity=".58"><ellipse cx="300" cy="430" rx="205" ry="260" stroke-width="2" transform="rotate(-30 300 430)"/><ellipse cx="300" cy="430" rx="170" ry="240" stroke-width="5" transform="rotate(35 300 430)"/><circle cx="300" cy="430" r="130"/><circle cx="300" cy="430" r="100" stroke-dasharray="6 16"/></g><circle cx="300" cy="430" r="170" fill="url(#glow)"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 1000">'+base+art+'<rect y="540" width="600" height="460" fill="url(#fog)"/></svg>';
}
export function themeImage(value){
  const t=normalizeTheme(value);
  if(t.preset==='plain')return '';
  if(t.preset==='custom')return t.customImage;
  return 'data:image/svg+xml,'+encodeURIComponent(scene(t.preset));
}
export function applyChatTheme(stage,value){
  if(!stage)return;
  const t=normalizeTheme(value),layer=stage.querySelector('.nova-chat-wallpaper');
  if(!layer)return;
  const image=themeImage(t);
  layer.style.backgroundImage=image?'url("'+image+'")':'none';
  layer.style.filter='blur('+t.blur+'px)';
  layer.style.opacity=String(t.intensity/100);
  stage.style.setProperty('--nova-wall-darkness',String(t.darkness/100));
  stage.dataset.theme=t.preset;
}
export async function compressWallpaper(file){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000)throw new Error('Обери JPG, PNG або WebP до 15 МБ.');
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;await img.decode();
    if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>40000000)throw new Error('Зображення завелике.');
    const scale=Math.min(1,1100/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=canvas.getContext('2d');ctx.fillStyle='#100b17';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/jpeg',.76);
    if(!validImage(data))throw new Error('Не вдалося стиснути зображення.');
    return data;
  }finally{URL.revokeObjectURL(url);}
}
export function installChatTheme(screen,store){
  const stage=screen.querySelector('.nova-message-stage');
  if(!stage)return;
  let saved=normalizeTheme(store.get(THEME_KEY,DEFAULT_THEME));
  applyChatTheme(stage,saved);
  const open=()=>{
    if(document.querySelector('#nova-theme-dialog'))return;
    let draft={...saved},loading=false;
    const dialog=document.createElement('dialog');dialog.id='nova-theme-dialog';dialog.className='nova-theme-dialog';
    dialog.innerHTML='<div class="nova-theme-head"><h2>Тема чату</h2><button type="button" data-cancel aria-label="Закрити">×</button></div><div class="nova-theme-preview nova-message-stage"><div class="nova-chat-wallpaper"></div><div class="nova-preview-content"><span>Привіт! Я NOVA. 🖤</span><span>Мені подобається!</span></div></div><div class="nova-theme-options"></div><label class="nova-theme-upload">Вибрати фото з галереї<input type="file" accept="image/jpeg,image/png,image/webp"></label><div class="nova-theme-sliders"></div><p role="status" class="nova-theme-status"></p><div class="nova-theme-actions"><button type="button" data-reset>Скинути</button><button type="button" data-save>Зберегти тему</button></div><small>Фон зберігається лише на цьому пристрої.</small>';
    const options=dialog.querySelector('.nova-theme-options'),sliders=dialog.querySelector('.nova-theme-sliders'),status=dialog.querySelector('[role=status]'),save=dialog.querySelector('[data-save]');
    for(const t of THEMES){
      const b=document.createElement('button');b.type='button';b.dataset.preset=t.id;b.textContent=t.name;
      if(t.id!=='custom'&&t.id!=='plain'){const thumb=document.createElement('span');thumb.className='nova-theme-thumb';thumb.style.backgroundImage='url("'+themeImage({...draft,preset:t.id})+'")';b.prepend(thumb);}
      b.onclick=()=>{if(t.id==='custom'&&!draft.customImage){dialog.querySelector('input[type=file]').click();return;}draft.preset=t.id;refresh();};options.append(b);
    }
    const ranges=[['darkness','Затемнення',25,90,'%'],['blur','Розмиття',0,12,' px'],['intensity','Інтенсивність',0,100,'%']];
    for(const [key,label,min,max,unit] of ranges){
      const row=document.createElement('label');row.innerHTML='<span>'+label+' <output></output></span><input type="range" min="'+min+'" max="'+max+'" step="1">';
      const input=row.querySelector('input');input.dataset.themeRange=key;input.oninput=()=>{draft[key]=Number(input.value);refresh();};row.dataset.unit=unit;sliders.append(row);
    }
    function refresh(){
      applyChatTheme(dialog.querySelector('.nova-theme-preview'),draft);
      options.querySelectorAll('button').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.preset===draft.preset));});
      sliders.querySelectorAll('input').forEach(input=>{input.value=draft[input.dataset.themeRange];input.parentElement.querySelector('output').textContent=input.value+input.parentElement.dataset.unit;});
    }
    dialog.querySelector('input[type=file]').onchange=async e=>{
      const file=e.target.files?.[0];e.target.value='';if(!file||loading)return;
      loading=true;save.disabled=true;status.textContent='Готую зображення…';
      try{const data=await compressWallpaper(file);if(!dialog.isConnected)return;draft.customImage=data;draft.preset='custom';status.textContent='Зображення готове. Натисни «Зберегти тему».';refresh();}
      catch(error){status.textContent=error.message||'Не вдалося прочитати зображення.';}
      finally{loading=false;save.disabled=false;}
    };
    dialog.querySelector('[data-reset]').onclick=()=>{if(loading)return;draft={...DEFAULT_THEME};refresh();status.textContent='Стандартна тема готова до збереження.';};
    save.onclick=()=>{if(loading)return;const next=normalizeTheme(draft);if(!store.set(THEME_KEY,next)){status.textContent='Не вдалося зберегти: можливо, пам’ять пристрою заповнена.';return;}saved=next;applyChatTheme(document.querySelector('.nova-refined-chat .nova-message-stage'),saved);dialog.close();};
    dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>dialog.remove());
    document.body.append(dialog);refresh();dialog.showModal();
  };
  screen.querySelector('#nova-open-chat-theme')?.addEventListener('click',open);
  document.querySelector('#nova-chat-settings')?.addEventListener('click',open);
}
