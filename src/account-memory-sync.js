import {normalizeMemory} from './personal-memory.js';
import {cloudNotes,readCloudMemory,saveCloudMemory} from './cloud-memory.js';
export const accountMemoryKey=id=>'nova-account-memory-v1:'+id;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function fingerprint(row){return row?{revision:row.revision,updated_at:row.updated_at,notes:row.notes}:null;}
export function initialAccountMemory(remote,deviceNotes=[]){
 const notes=remote?remote.notes:cloudNotes(deviceNotes);
 return {enabled:true,notes:normalizeMemory(notes),base:fingerprint(remote)};
}
export function memorySyncPlan(state,remote){
 const local=normalizeMemory(state.notes),safe=cloudNotes(local);
 if(!same(local,safe))return 'private';
 const baseline=state.base??null,current=fingerprint(remote);
 if(same(local,current?.notes??[])&&remote)return 'equal';
 const changedLocal=!same(local,baseline?.notes??[]);
 const changedRemote=!same(baseline,current);
 if(!changedRemote)return changedLocal||!remote?'push':'equal';
 // A deleted cloud snapshot must never be silently resurrected.
 if(!remote&&baseline)return 'conflict';
 if(!changedLocal&&remote)return 'pull';
 return 'conflict';
}
export async function synchronizeAccountMemory({client,userId,state,readState,commit,isCurrent}){
 const remote=await readCloudMemory(client,userId);
 if(!isCurrent())return 'stopped';
 const current=readState();
 if(!current?.enabled)return 'stopped';
 const plan=memorySyncPlan(current,remote);
 if(plan==='private'||plan==='conflict')return plan;
 if(plan==='equal'||plan==='pull'){
  if(!remote)return 'conflict';
  if(!commit({...current,notes:remote.notes,base:fingerprint(remote)}))return 'storage';
  return 'synced';
 }
 const sent=normalizeMemory(current.notes);
 const saved=await saveCloudMemory(client,userId,sent,remote?.revision??null,remote?.updated_at);
 if(!isCurrent())return 'stopped';
 const latest=readState();
 if(!latest?.enabled)return 'stopped';
 if(!commit({...latest,base:fingerprint(saved)}))return 'storage';
 return same(latest.notes,saved.notes)?'synced':'pending';
}
