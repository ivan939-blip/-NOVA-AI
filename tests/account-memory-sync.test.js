import test from 'node:test';
import assert from 'node:assert/strict';
import {accountMemoryKey,initialAccountMemory,memorySyncPlan,synchronizeAccountMemory} from '../src/account-memory-sync.js';
const row=(notes,revision=1,updated_at='2026-12-07T00:00:00Z',user_id='a')=>({notes,revision,updated_at,user_id});
test('account keys separate local caches and initial cloud copy never merges device notes implicitly',()=>{
 assert.notEqual(accountMemoryKey('a'),accountMemoryKey('b'));
 assert.deepEqual(initialAccountMemory(row(['cloud']),['device']).notes,['cloud']);
 assert.deepEqual(initialAccountMemory(null,['device']).notes,['device']);
});
test('sync plans propagate one-sided edits including deletion, but never resurrect deleted snapshots',()=>{
 const base=row(['old']);
 const state=initialAccountMemory(base);
 assert.equal(memorySyncPlan(state,base),'equal');
 assert.equal(memorySyncPlan({...state,notes:[]},base),'push');
 assert.equal(memorySyncPlan(state,row(['remote'],2)),'pull');
 assert.equal(memorySyncPlan({...state,notes:['local']},row(['remote'],2)),'conflict');
 assert.equal(memorySyncPlan(state,null),'conflict');
 assert.equal(memorySyncPlan({...state,notes:['local']},null),'conflict');
 assert.equal(memorySyncPlan(initialAccountMemory(null),null),'push');
 assert.equal(memorySyncPlan({...state,notes:['Мій пароль 123']},base),'private');
});
function clientFor(remote,onWrite){
 return {from(){
  let action='read',values,filters={};
  const q={select(){return q;},eq(k,v){filters[k]=v;return q;},insert(v){action='insert';values=v;return q;},update(v){action='update';values=v;return q;},async maybeSingle(){
   if(action==='read')return {data:remote,error:null};
   assert.equal(filters.user_id,'a');assert.equal(filters.revision,remote.revision);assert.equal(filters.updated_at,remote.updated_at);
   onWrite?.();remote={...remote,...values};return {data:remote,error:null};
  }};return q;
 }};
}
test('sync keeps local edits made while cloud write is in flight',async()=>{
 const base=row(['old']);let state={...initialAccountMemory(base),notes:['first']};
 const outcome=await synchronizeAccountMemory({client:clientFor(base,()=>{state={...state,notes:['second']};}),userId:'a',readState:()=>state,commit:x=>{state=x;return true;},isCurrent:()=>true});
 assert.equal(outcome,'pending');assert.deepEqual(state.notes,['second']);assert.deepEqual(state.base.notes,['first']);
});
test('account switch prevents stale response from changing local state',async()=>{
 const base=row(['old']);let state=initialAccountMemory(base);let checks=0;
 const result=await synchronizeAccountMemory({client:clientFor(row(['remote'],2)),userId:'a',readState:()=>state,commit:()=>assert.fail('must not apply stale response'),isCurrent:()=>++checks<1});
 assert.equal(result,'stopped');assert.deepEqual(state.notes,['old']);
});
test('remote-only deletion of notes is pulled; simultaneous edit is not overwritten',async()=>{
 const base=row(['old']);let state=initialAccountMemory(base);
 const remote=row([],2,'2026-12-07T00:01:00Z');
 const run=()=>synchronizeAccountMemory({client:clientFor(remote),userId:'a',readState:()=>state,commit:x=>{state=x;return true;},isCurrent:()=>true});
 assert.equal(await run(),'synced');assert.deepEqual(state.notes,[]);
 state={...initialAccountMemory(base),notes:['local']};
 assert.equal(await run(),'conflict');assert.deepEqual(state.notes,['local']);
});
