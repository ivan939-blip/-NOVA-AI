const TYPES=new Set(['image/png','image/jpeg','image/webp']);
export function makeImageRecord(blob,text='',model='',id=globalThis.crypto.randomUUID(),createdAt=Date.now()){
 if(!(blob instanceof Blob)||!TYPES.has(blob.type)||!blob.size||blob.size>32*1024*1024)throw Error('Обери PNG, JPEG або WebP до 32 МБ.');
 return {id,blob,text:String(text).slice(0,1800),model:String(model).slice(0,150),createdAt};
}
export function imageFilename(record){
 return 'NOVA-AI-'+record.id+'.'+({'image/jpeg':'jpg','image/webp':'webp'}[record.blob.type]||'png');
}
function openDatabase(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('nova-image-library',1);
  request.onupgradeneeded=()=>{request.result.createObjectStore('images',{keyPath:'id'});};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('Сховище заблоковане іншою вкладкою.'));
 });
}
async function run(mode,action){
 const db=await openDatabase();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('images',mode);let request;
  tx.oncomplete=()=>resolve(request.result);
  tx.onerror=()=>reject(tx.error||Error('Помилка запису.'));
  tx.onabort=()=>reject(tx.error||Error('Запис скасовано.'));
  request=action(tx.objectStore('images'));
 });}finally{db.close();}
}
export const imageLibrary={
 list:()=>run('readonly',s=>s.getAll()),
 put:record=>run('readwrite',s=>s.put(record)),
 remove:id=>run('readwrite',s=>s.delete(id))
};
