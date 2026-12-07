import test from 'node:test';
import assert from 'node:assert/strict';
import {readCloudMemory,saveCloudMemory,deleteCloudMemory,validateCloudMemory,mergeCloudNotes} from '../src/cloud-memory.js';
function mockDb(owner='a'){
 const rows=new Map();
 const calls=[];
 const client={from(table){
  assert.equal(table,'personal_memory_backups');
  let action='select',values,filters={};
  const q={
   select(){return q;},
   insert(v){action='insert';values=v;return q;},
   update(v){action='update';values=v;return q;},
   delete(){action='delete';return q;},
   eq(k,v){filters[k]=v;return q;},
   async maybeSingle(){
    calls.push({action,filters:{...filters}});
    const id=action==='insert'?values.user_id:filters.user_id;
    if(id!==owner)return {data:null,error:{message:'denied'}};
    const row=rows.get(id);
    if(action==='select')return {data:row?structuredClone(row):null,error:null};
    if(action==='insert'){
     if(row)return {data:null,error:{message:'duplicate'}};
     rows.set(id,structuredClone(values));return {data:structuredClone(values),error:null};
    }
    if(!row||row.revision!==filters.revision||(filters.updated_at!==undefined&&row.updated_at!==filters.updated_at))return {data:null,error:null};
    if(action==='delete'){rows.delete(id);return {data:{user_id:id},error:null};}
    const next={...row,...values};rows.set(id,next);return {data:structuredClone(next),error:null};
   }
  };
  return q;
 }};
 return {client,rows,calls};
}
test('creates an account backup, reads it and restores exact notes including deletions',async()=>{
 const {client}=mockDb();
 assert.equal(await readCloudMemory(client,'a'),null);
 const first=await saveCloudMemory(client,'a',['Люблю рок','Мене звати Іван'],null);
 assert.equal(first.revision,1);
 const second=await saveCloudMemory(client,'a',['Мене звати Іван'],1);
 assert.equal(second.revision,2);
 assert.deepEqual((await readCloudMemory(client,'a')).notes,['Мене звати Іван']);
 assert.equal(await deleteCloudMemory(client,'a',2),true);
 assert.equal(await readCloudMemory(client,'a'),null);
});
test('stale update, duplicate create and stale delete do not overwrite newer backup',async()=>{
 const {client}=mockDb();
 await saveCloudMemory(client,'a',['old'],null);
 await saveCloudMemory(client,'a',['new'],1);
 await assert.rejects(saveCloudMemory(client,'a',['stale'],1));
 await assert.rejects(saveCloudMemory(client,'a',['duplicate'],null));
 await assert.rejects(deleteCloudMemory(client,'a',1));
 assert.deepEqual((await readCloudMemory(client,'a')).notes,['new']);
});
test('checks account identity and excludes credential-like notes',async()=>{
 const {client}=mockDb();
 await assert.rejects(saveCloudMemory(client,'a',['Мій пароль 123'],null));
 await assert.rejects(readCloudMemory(client,'b'));
 assert.throws(()=>validateCloudMemory({user_id:'b',revision:1,notes:['x']},'a'));
 assert.throws(()=>validateCloudMemory({user_id:'a',revision:1,notes:[{}]},'a'));
});
test('cloud merge preserves existing name and conflicting preferences',()=>{
 const result=mergeCloudNotes(['Мене звати Іван','Люблю рок'],['Мене звати Петро','Не люблю рок','Люблю джаз']);
 assert.deepEqual(result.notes,['Мене звати Іван','Люблю рок','Люблю джаз']);
 assert.equal(result.added,1);
});
