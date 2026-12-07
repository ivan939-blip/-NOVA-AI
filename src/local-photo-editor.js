export const DEFAULT_PHOTO_ADJUSTMENTS=Object.freeze({brightness:100,contrast:100,saturation:100,rotation:0,crop:'original'});
const clamp=(v,min,max,fallback)=>Number.isFinite(Number(v))?Math.min(max,Math.max(min,Number(v))):fallback;
export function normalizePhotoAdjustments(value={}){
 return {brightness:clamp(value.brightness,50,150,100),contrast:clamp(value.contrast,50,150,100),saturation:clamp(value.saturation,0,200,100),rotation:((Math.round(clamp(value.rotation,-360,360,0)/90)*90)%360+360)%360,crop:['1:1','9:16','16:9'].includes(value.crop)?value.crop:'original'};
}
export function photoGeometry(width,height,adjustments={},maxEdge=4096){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Некоректні розміри фото.');
 const a=normalizePhotoAdjustments(adjustments);
 const swapped=a.rotation===90||a.rotation===270;
 const rw=swapped?height:width,rh=swapped?width:height;
 let w=rw,h=rh;
 if(a.crop!=='original'){const [x,y]=a.crop.split(':').map(Number);const ratio=x/y;if(w/h>ratio)w=h*ratio;else h=w/ratio;}
 const scale=Math.min(1,maxEdge/Math.max(w,h));
 return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale)),scale,rotation:a.rotation};
}
export function renderPhoto(canvas,image,adjustments,maxEdge=4096){
 const a=normalizePhotoAdjustments(adjustments),w=image.naturalWidth,h=image.naturalHeight;
 const g=photoGeometry(w,h,a,maxEdge);canvas.width=g.width;canvas.height=g.height;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Редактор недоступний.');
 ctx.save();ctx.translate(g.width/2,g.height/2);ctx.rotate(g.rotation*Math.PI/180);ctx.scale(g.scale,g.scale);
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,-w/2,-h/2);ctx.restore();
 if(a.brightness!==100||a.contrast!==100||a.saturation!==100){
  const pixels=ctx.getImageData(0,0,g.width,g.height),d=pixels.data,b=a.brightness/100,c=a.contrast/100,s=a.saturation/100;
  for(let i=0;i<d.length;i+=4){const r=(d[i]*b-128)*c+128,gr=(d[i+1]*b-128)*c+128,bl=(d[i+2]*b-128)*c+128,l=.2126*r+.7152*gr+.0722*bl;d[i]=l+(r-l)*s;d[i+1]=l+(gr-l)*s;d[i+2]=l+(bl-l)*s;}
  ctx.putImageData(pixels,0,0);
 }
 return g;
}
export async function openLocalPhotoEditor(blob,{onSave,onDownload}={}){
 if(!blob||!['image/png','image/jpeg','image/webp'].includes(blob.type))throw Error('Непідтримуваний формат.');
 const url=URL.createObjectURL(blob),image=new Image();image.src=url;
 try{await image.decode();}catch(e){URL.revokeObjectURL(url);throw Error('Не вдалося відкрити фото.');}
 const dialog=document.createElement('dialog');dialog.className='nova-local-photo-editor';dialog.setAttribute('aria-label','Локальний фоторедактор');
 dialog.innerHTML='<header><b>Фоторедактор · локально</b><button type="button" data-close aria-label="Закрити">×</button></header><div class="nova-local-preview"><canvas aria-label="Попередній перегляд"></canvas></div><div class="nova-local-controls">'+[['brightness','Яскравість',50,150],['contrast','Контраст',50,150],['saturation','Насиченість',0,200]].map(([id,label,min,max])=>'<label>'+label+' <output data-value="'+id+'">100%</output><input type="range" data-adjust="'+id+'" min="'+min+'" max="'+max+'" value="100"></label>').join('')+'<label>Обрізання по центру<select data-crop><option value="original">Оригінал</option><option value="1:1">1:1</option><option value="9:16">9:16</option><option value="16:9">16:9</option></select></label><div class="nova-local-actions"><button type="button" data-rotate>↻ 90°</button><button type="button" data-before>До / Після</button><button type="button" data-undo>Скасувати зміну</button><button type="button" data-reset>Скинути все</button></div><div class="nova-local-actions"><button type="button" data-save>Зберегти копію в бібліотеку</button><button type="button" data-download>Зберегти на телефон</button></div><p role="status">Фото не надсилається до AI. Вихід PNG, до 4096 px по довгій стороні.</p></div>';
 const canvas=dialog.querySelector('canvas'),status=dialog.querySelector('[role=status]');
 let state={...DEFAULT_PHOTO_ADJUSTMENTS},history=[],before=false,busy=false,frame=0,closed=false;
 function draw(){if(closed)return;try{renderPhoto(canvas,image,before?DEFAULT_PHOTO_ADJUSTMENTS:state,900);}catch(e){status.textContent=e.message;}}
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});}
 function sync(){for(const input of dialog.querySelectorAll('[data-adjust]')){input.value=state[input.dataset.adjust];dialog.querySelector('[data-value="'+input.dataset.adjust+'"]').textContent=input.value+'%';}dialog.querySelector('[data-crop]').value=state.crop;dialog.querySelector('[data-before]').setAttribute('aria-pressed',String(before));dialog.querySelector('[data-undo]').disabled=!history.length||busy;schedule();}
 function remember(){history.push({...state});if(history.length>50)history.shift();}
 for(const input of dialog.querySelectorAll('[data-adjust]')){let prior=null;input.addEventListener('input',()=>{if(busy)return;if(!prior)prior={...state};state[input.dataset.adjust]=Number(input.value);before=false;sync();});input.addEventListener('change',()=>{if(prior){history.push(prior);if(history.length>50)history.shift();prior=null;sync();}});}
 dialog.querySelector('[data-crop]').onchange=e=>{remember();state.crop=e.target.value;before=false;sync();};
 dialog.querySelector('[data-rotate]').onclick=()=>{remember();state.rotation=(state.rotation+90)%360;before=false;sync();};
 dialog.querySelector('[data-before]').onclick=()=>{before=!before;sync();};
 dialog.querySelector('[data-reset]').onclick=()=>{remember();state={...DEFAULT_PHOTO_ADJUSTMENTS};before=false;sync();};
 dialog.querySelector('[data-undo]').onclick=()=>{if(history.length){state=history.pop();before=false;sync();}};
 function setBusy(value){busy=value;dialog.querySelectorAll('input,select,button').forEach(b=>b.disabled=value);dialog.querySelector('[data-undo]').disabled=value||!history.length;}
 async function save(action){if(busy||!action)return;setBusy(true);try{const full=document.createElement('canvas');renderPhoto(full,image,state);const copy=await new Promise(resolve=>full.toBlob(resolve,'image/png'));if(!copy)throw Error('Не вдалося створити копію.');status.textContent=await action(copy)||'Копію збережено.';}catch(e){status.textContent=e.message||'Не вдалося зберегти.';}finally{setBusy(false);}}
 dialog.querySelector('[data-save]').onclick=()=>save(onSave);dialog.querySelector('[data-download]').onclick=()=>save(onDownload);
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 dialog.addEventListener('close',()=>{closed=true;if(frame)cancelAnimationFrame(frame);URL.revokeObjectURL(url);dialog.remove();},{once:true});
 document.body.append(dialog);dialog.showModal();sync();
}
