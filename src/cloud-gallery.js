import {createGalleryBackup,readGalleryBackup} from './gallery-backup.js';
export const CLOUD_GALLERY_BUCKET='nova-gallery-backups';
export const CLOUD_GALLERY_LIMIT=6*1024*1024;
const USER=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NAME=/^\d{13}-[0-9a-f-]{36}\.json$/i;
function bucket(client,userId){if(!client||typeof userId!=='string'||!USER.test(userId))throw Error('Увійди до акаунта NOVA.');return client.storage.from(CLOUD_GALLERY_BUCKET);}
function pathFor(userId,name){if(typeof name!=='string'||!NAME.test(name))throw Error('Некоректна назва копії.');return userId+'/'+name;}
export async function listCloudGallery(client,userId){
 const {data,error}=await bucket(client,userId).list(userId,{limit:50,sortBy:{column:'name',order:'desc'}});
 if(error)throw Error('Хмарна бібліотека недоступна. Перевір налаштування Supabase.');
 return (data||[]).filter(x=>NAME.test(x.name)).map(x=>({name:x.name,date:Number(x.name.slice(0,13)),size:Number(x.metadata?.size)||0}));
}
export async function uploadCloudGallery(client,userId,records,{stillCurrent=()=>true}={}){
 const storage=bucket(client,userId);
 const data=new Blob([await createGalleryBackup(records)],{type:'application/json'});
 if(data.size>CLOUD_GALLERY_LIMIT)throw Error('Хмарна копія перевищує 6 МБ. Обери меншу групу зображень.');
 if(!stillCurrent())throw Error('Акаунт змінився. Завантаження скасовано.');
 const name=Date.now()+'-'+globalThis.crypto.randomUUID()+'.json';
 const {error}=await storage.upload(pathFor(userId,name),data,{contentType:'application/json',upsert:false});
 if(error)throw Error('Не вдалося завантажити копію. Перевір квоту та налаштування Supabase.');
 return name;
}
export async function downloadCloudGallery(client,userId,name,options){
 const {data,error}=await bucket(client,userId).download(pathFor(userId,name));
 if(error||!data||data.size>CLOUD_GALLERY_LIMIT)throw Error('Не вдалося отримати хмарну копію.');
 return readGalleryBackup(data,options);
}
export async function deleteCloudGallery(client,userId,name){
 const {error}=await bucket(client,userId).remove([pathFor(userId,name)]);
 if(error)throw Error('Не вдалося видалити хмарну копію.');
}
