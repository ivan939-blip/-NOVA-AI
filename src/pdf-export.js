// Generate a searchable, paginated PDF locally, with embedded Cyrillic-capable fonts.
// All assistant output is plain text, never interpreted as resource URLs or executable markup.
let loading;
function script(url){
 return new Promise((resolve,reject)=>{
  const el=document.createElement('script');let timer;
  const finish=(error)=>{clearTimeout(timer);el.onload=el.onerror=null;if(error){el.remove();reject(error);}else resolve();};
  el.src=url;el.onload=()=>finish();el.onerror=()=>finish(Error('Не вдалося завантажити модуль створення PDF.'));
  timer=setTimeout(()=>finish(Error('Модуль PDF не завантажився за 30 секунд.')),30000);
  document.head.append(el);
 });
}
function runtime(){
 if(!loading)loading=(async()=>{
  const root=new URL((import.meta.env?.BASE_URL||'./')+'pdf-runtime/writer/',document.baseURI).href;
  await script(root+'pdfmake.min.js?v=0.3.16');
  await script(root+'vfs_fonts.js?v=0.3.16');
  const writer=globalThis.pdfMake;
  if(typeof writer?.createPdf!=='function')throw Error('Модуль PDF недоступний.');
  writer.setUrlAccessPolicy?.(()=>false);
  return writer;
 })().catch(e=>{loading=null;throw e;});
 return loading;
}
export function pdfDefinition(value){
 const text=String(value??'').replace(/\r\n?/g,'\n');
 if(!text.trim())throw Error('Немає тексту для експорту.');
 if(text.length>100000)throw Error('Відповідь завелика для PDF (до 100 000 символів).');
 let code=false;
 const content=[];
 for(const line of text.split('\n')){
  if(/^\s*\x60{3}/.test(line)){code=!code;continue;}
  const heading=!code&&line.match(/^\s*#{1,6}\s+(.+)$/);
  content.push(heading?{text:heading[1],fontSize:16,bold:true,margin:[0,8,0,5]}:
   {text:line||' ',fontSize:code?9:11,margin:[0,0,0,2]});
 }
 return {pageSize:'A4',pageMargins:[42,44,42,48],defaultStyle:{font:'Roboto',lineHeight:1.15},content,
  info:{title:'NOVA AI — документ',creator:'NOVA AI'},
  footer:(page,total)=>({text:page+' / '+total,alignment:'center',fontSize:9,color:'#555555',margin:[0,12,0,0]})};
}
export async function createPdf(value){
 const definition=pdfDefinition(value),writer=await runtime();
 const bytes=new Uint8Array(await writer.createPdf(definition).getBuffer());
 if(bytes.length<8||bytes.length>3000000||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('PDF не створено або файл завеликий.');
 return bytes;
}
