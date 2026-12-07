import {normalizeMemory,exportMemory,importMemory} from './personal-memory.js';
const TABLE='personal_memory_backups';
const fields='user_id,notes,revision,updated_at';
export function cloudNotes(notes){return JSON.parse(exportMemory(notes)).notes;}
export function validateCloudMemory(row,userId){
 if(row===null)return null;
 if(!row||row.user_id!==userId||!Number.isSafeInteger(row.revision)||row.revision<1||!Array.isArray(row.notes))throw Error('Некоректна хмарна копія.');
 const notes=cloudNotes(row.notes);
 if(notes.length!==row.notes.length||notes.some((v,i)=>v!==row.notes[i]))throw Error('Хмарна копія містить непідтримувані нотатки.');
 return {user_id:userId,notes,revision:row.revision,updated_at:typeof row.updated_at==='string'?row.updated_at:''};
}
export async function readCloudMemory(client,userId){
 const {data,error}=await client.from(TABLE).select(fields).eq('user_id',userId).maybeSingle();
 if(error)throw Error('Не вдалося прочитати хмарну пам’ять. Перевір з’єднання та налаштування Supabase.');
 return validateCloudMemory(data,userId);
}
export async function saveCloudMemory(client,userId,notes,expectedRevision,expectedUpdatedAt){
 const safe=cloudNotes(notes);
 if(safe.length!==normalizeMemory(notes).length)throw Error('Видали ймовірні секрети з нотаток перед синхронізацією.');
 const updated_at=new Date().toISOString();
 const base=client.from(TABLE);
 let query=expectedRevision===null
  ?base.insert({user_id:userId,notes:safe,revision:1,updated_at})
  :base.update({notes:safe,revision:expectedRevision+1,updated_at}).eq('user_id',userId).eq('revision',expectedRevision);
 if(expectedRevision!==null&&typeof expectedUpdatedAt==='string')query=query.eq('updated_at',expectedUpdatedAt);
 const {data,error}=await query.select(fields).maybeSingle();
 if(error||!data)throw Error('Копію не збережено. Можливо, її змінив інший пристрій. Перевір хмарну версію повторно.');
 return validateCloudMemory(data,userId);
}
export async function deleteCloudMemory(client,userId,revision){
 const {data,error}=await client.from(TABLE).delete().eq('user_id',userId).eq('revision',revision).select('user_id').maybeSingle();
 if(error||!data)throw Error('Не вдалося видалити копію. Перевір її актуальну версію.');
 return true;
}
export function mergeCloudNotes(local,remote){return importMemory(local,exportMemory(remote));}
