// Read only word/document.xml from a bounded DOCX ZIP. Never execute macros or fetch external relationships.
export const DOCX_MAX_BYTES=8*1024*1024;
const MAX_XML=2*1024*1024,MAX_ENTRIES=4096;
function invalid(){return Error('Пошкоджений або непідтримуваний DOCX.');}
export async function extractDocxXml(input){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
 if(bytes.length>DOCX_MAX_BYTES||bytes.length<22)throw invalid();
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
 let e=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){
  if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){e=i;break;}
 }
 if(e<0||u16(e+4)||u16(e+6)||u16(e+8)!==u16(e+10))throw invalid();
 const count=u16(e+10),size=u32(e+12),offset=u32(e+16);
 if(!count||count>MAX_ENTRIES||offset+size>e)throw invalid();
 let pos=offset,entry=null;
 const decoder=new TextDecoder('utf-8',{fatal:true});
 for(let i=0;i<count;i++){
  if(pos+46>offset+size||u32(pos)!==0x02014b50)throw invalid();
  const flags=u16(pos+8),method=u16(pos+10),compressed=u32(pos+20),expanded=u32(pos+24);
  const nameLength=u16(pos+28),extra=u16(pos+30),comment=u16(pos+32),local=u32(pos+42);
  const next=pos+46+nameLength+extra+comment;
  if(next>offset+size)throw invalid();
  const name=decoder.decode(bytes.subarray(pos+46,pos+46+nameLength));
  if(name==='word/document.xml'){
   if(entry||flags&1||![0,8].includes(method)||expanded>MAX_XML||compressed>DOCX_MAX_BYTES||!expanded)throw invalid();
   entry={method,compressed,expanded,local};
  }
  pos=next;
 }
 if(!entry)throw Error('У DOCX немає основного тексту документа.');
 const {method,compressed,expanded,local}=entry;
 if(local+30>offset||u32(local)!==0x04034b50||u16(local+8)!==method)throw invalid();
 const start=local+30+u16(local+26)+u16(local+28);
 if(start+compressed>offset)throw invalid();
 const packed=bytes.subarray(start,start+compressed);
 let data;
 if(method===0){data=packed;}
 else{
  if(typeof DecompressionStream!=='function')throw Error('Цей браузер не підтримує розпакування DOCX.');
  let reader;
  try{
   reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
   data=new Uint8Array(expanded);let written=0;
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    if(written+value.length>expanded)throw invalid();
    data.set(value,written);written+=value.length;
   }
   if(written!==expanded)throw invalid();
  }finally{if(reader)await reader.cancel().catch(()=>{});}
 }
 if(data.length!==expanded)throw invalid();
 const xml=decoder.decode(data);
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw invalid();
 return xml;
}
const NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export function docxParagraphs(xml,parse=s=>new DOMParser().parseFromString(s,'application/xml')){
 const doc=parse(xml);
 if(doc.querySelector('parsererror')||doc.documentElement.localName!=='document'||doc.documentElement.namespaceURI!==NS)throw invalid();
 const body=doc.getElementsByTagNameNS(NS,'body')[0];
 if(!body)throw invalid();
 const paragraphs=[];
 for(const p of body.getElementsByTagNameNS(NS,'p')){
  let text='';
  for(const node of p.getElementsByTagNameNS(NS,'*')){
   if(node.localName==='t')text+=node.textContent;
   else if(node.localName==='tab')text+='\t';
   else if(node.localName==='br'||node.localName==='cr')text+='\n';
  }
  if(text.trim())paragraphs.push(text);
 }
 return paragraphs;
}
export async function readDocx(file,limit=10000){
 if(!/\.docx$/i.test(file.name)||file.size>DOCX_MAX_BYTES)throw Error('Обери DOCX до 8 МБ.');
 const paragraphs=docxParagraphs(await extractDocxXml(await file.arrayBuffer()));
 if(!paragraphs.length)throw Error('У документі не знайдено тексту. Зображення та скани поки не читаються.');
 const full=paragraphs.join('\n\n');
 return {kind:'docx',name:file.name.slice(0,160),text:full.slice(0,limit),truncated:full.length>limit,characters:full.length};
}
