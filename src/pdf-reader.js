// Text-only PDF extraction. The original file stays in the browser.
export const PDF_MAX_BYTES=8*1024*1024;
export const PDF_MAX_PAGES=40;
const VERSION='6.5.438';
let runtime;
async function loadRuntime(){
 const root=new URL((import.meta.env?.BASE_URL||'./')+'pdf-runtime/',document.baseURI).href;
 if(!runtime)runtime=import(/* @vite-ignore */ root+'build/pdf.mjs?v='+VERSION).catch(e=>{runtime=null;throw Error('Не вдалося завантажити модуль читання PDF. Онови NOVA або перевір інтернет.');});
 const lib=await runtime;
 lib.GlobalWorkerOptions.workerSrc=root+'build/pdf.worker.mjs?v='+VERSION;
 return {lib,root};
}
export async function extractPdfText(doc,{limit=10000,maxPages=PDF_MAX_PAGES,onProgress=()=>{}}={}){
 const pages=Math.min(doc.numPages,maxPages);
 let text='',pagesRead=0,emptyPages=0,truncated=doc.numPages>pages;
 for(let n=1;n<=pages;n++){
  onProgress(n,doc.numPages);
  const page=await doc.getPage(n);
  let body='',cut=false;
  const label='[Сторінка '+n+']\n';
  const available=limit-text.length-label.length-(text?2:0);
  if(available<=0){truncated=true;page.cleanup();break;}
  let reader;
  try{
   reader=page.streamTextContent().getReader();
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    for(const item of value.items||[]){
     if(typeof item.str!=='string')continue;
     const part=item.str+(item.hasEOL?'\n':' ');
     if(body.length+part.length>available){body+=part.slice(0,available-body.length);cut=true;break;}
     body+=part;
    }
    if(cut)break;
   }
  }finally{if(reader)await reader.cancel().catch(()=>{});page.cleanup();}
  pagesRead=n;
  if(body.trim())text+=(text?'\n\n':'')+label+body.trim();
  else emptyPages++;
  if(cut){truncated=true;break;}
 }
 if(!text.trim())throw Error('У прочитаних сторінках немає текстового шару. Для сканованих PDF потрібне розпізнавання зображень.');
 return {text,pagesRead,pageCount:doc.numPages,emptyPages,truncated:truncated||pagesRead<doc.numPages};
}
export async function readPdf(file,{limit=10000,onProgress=()=>{}}={}){
 if(!/\.pdf$/i.test(file.name)||file.size>PDF_MAX_BYTES||!file.size)throw Error('Обери PDF до 8 МБ.');
 const data=new Uint8Array(await file.arrayBuffer());
 if(!new TextDecoder().decode(data.subarray(0,1024)).includes('%PDF-'))throw Error('Файл не є PDF.');
 const {lib,root}=await loadRuntime();
 const task=lib.getDocument({data,stopAtErrors:true,isEvalSupported:false,useWasm:false,disableFontFace:true,useSystemFonts:false,cMapUrl:root+'cmaps/',cMapPacked:true,standardFontDataUrl:root+'standard_fonts/',wasmUrl:root+'wasm/',iccUrl:root+'iccs/',useWorkerFetch:true});
 let timer;
 const interrupted=new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('Читання PDF перевищило 45 секунд. Спробуй менший документ.')),45000);
  task.onPassword=()=>reject(Error('PDF захищений паролем. Відкрий незахищену копію.'));
 });
 try{
  const result=await Promise.race([(async()=>extractPdfText(await task.promise,{limit,onProgress}))(),interrupted]);
  return {kind:'pdf',name:file.name.slice(0,160),...result};
 }finally{clearTimeout(timer);await task.destroy().catch(()=>{});}
}
