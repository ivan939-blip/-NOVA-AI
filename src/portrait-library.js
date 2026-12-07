export const BUILTIN_NAMES=Object.freeze(['NOVA','LUNA','NYX','VEX']);
export const isPortrait=value=>typeof value==='string'&&value.length<=5600000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
export function readPortraitBackup(value){
 if(!value||value.format!=='nova-portraits'||value.version!==1||!value.portraits||typeof value.portraits!=='object'||Array.isArray(value.portraits))throw Error('Невірний формат резервної копії.');
 const entries=Object.entries(value.portraits);
 if(!entries.length||entries.some(([name,data])=>!BUILTIN_NAMES.includes(name)||!isPortrait(data)))throw Error('Резервна копія містить некоректні портрети.');
 return entries;
}
export function makePortraitBackup(entries){
 const portraits={};
 for(const [name,data] of entries)if(BUILTIN_NAMES.includes(name)&&isPortrait(data))portraits[name]=data;
 return {format:'nova-portraits',version:1,portraits};
}
function open(){
 return new Promise((resolve,reject)=>{const req=indexedDB.open('nova-portraits',1);req.onupgradeneeded=()=>req.result.createObjectStore('portraits');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Сховище портретів заблоковане.'));});
}
async function transaction(mode,action){
 const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('portraits',mode);let result;tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Запис скасовано.'));result=action(tx.objectStore('portraits'));});}finally{db.close();}
}
export const portraitLibrary={
 async list(){const result=new Map();await transaction('readonly',store=>{const req=store.openCursor();req.onsuccess=()=>{const c=req.result;if(c){if(typeof c.key==='string'&&(c.value===''||isPortrait(c.value)))result.set(c.key,c.value);c.continue();}};});return result;},
 async put(entries){await transaction('readwrite',store=>{for(const [name,data] of entries){if(typeof name!=='string'||(data!==''&&!isPortrait(data)))throw Error('Некоректний портрет.');store.put(data,name);}});}
};
