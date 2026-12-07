import {makeImageRecord} from './image-library.js';
export const BACKUP_LIMIT=24*1024*1024;
export const BACKUP_FILE_LIMIT=34*1024*1024;
const MAX_RECORDS=2000;
const ID=/^[A-Za-z0-9_-]{1,100}$/;
function encode(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
export async function createGalleryBackup(records){
 if(!Array.isArray(records)||!records.length||records.length>MAX_RECORDS)throw Error('Резервна копія має містити від 1 до 2000 зображень.');
 if(records.reduce((n,r)=>n+r.blob.size,0)>BACKUP_LIMIT)throw Error('Колекція перевищує 24 МБ. Створи копії окремих груп за фільтрами.');
 const items=[];
 for(const r of records){
  if(!ID.test(r.id)||!Number.isSafeInteger(r.createdAt)||r.createdAt<0)throw Error('Некоректний запис бібліотеки.');
  items.push({id:r.id,text:String(r.text||'').slice(0,1800),model:String(r.model||'').slice(0,150),createdAt:r.createdAt,favorite:r.favorite===true,type:r.blob.type,data:encode(new Uint8Array(await r.blob.arrayBuffer()))});
 }
 const result=JSON.stringify({format:'nova-image-library',version:1,items});
 if(new Blob([result]).size>BACKUP_FILE_LIMIT)throw Error('Файл резервної копії завеликий. Обери меншу групу.');
 return result;
}
export async function readGalleryBackup(file,{validateImage}={}){
 if(!file||file.size>BACKUP_FILE_LIMIT)throw Error('Файл резервної копії завеликий.');
 let data;try{data=JSON.parse(await file.text());}catch{throw Error('Некоректний JSON резервної копії.');}
 if(data?.format!=='nova-image-library'||data.version!==1||!Array.isArray(data.items)||!data.items.length||data.items.length>MAX_RECORDS)throw Error('Непідтримувана резервна копія NOVA.');
 const records=[],seen=new Set();let total=0;
 for(const item of data.items){
  if(!item||typeof item.id!=='string'||!ID.test(item.id)||seen.has(item.id)||!Number.isSafeInteger(item.createdAt)||item.createdAt<0||typeof item.text!=='string'||item.text.length>1800||typeof item.model!=='string'||item.model.length>150||typeof item.data!=='string'||!['image/png','image/jpeg','image/webp'].includes(item.type))throw Error('Некоректний запис резервної копії.');
  if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(item.data)||!item.data)throw Error('Пошкоджені дані зображення.');
  const raw=atob(item.data);total+=raw.length;if(total>BACKUP_LIMIT)throw Error('Резервна копія перевищує 24 МБ зображень.');
  const blob=new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:item.type});
  const record=makeImageRecord(blob,item.text,item.model,item.id,item.createdAt);record.favorite=item.favorite===true;
  if(validateImage)await validateImage(blob);
  seen.add(item.id);records.push(record);
 }
 return records;
}
