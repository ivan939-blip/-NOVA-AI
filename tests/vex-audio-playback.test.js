import test from 'node:test';
import assert from 'node:assert/strict';
import {playLocalVex,hasPendingVex,replayLocalVex,stopLocalVex} from '../src/vex-local-voice.js';
test('generated speech survives blocked autoplay and plays on a later gesture',async()=>{
 let worker,context,played=0,ended=0;
 class FakeWorker {constructor(){worker=this;} postMessage(){} terminate(){}}
 class FakeContext {constructor(){context=this;this.state='suspended';} resume(){return Promise.resolve();} createBuffer(){return {copyToChannel(){}};} createBufferSource(){return {connect(){},start(){played++;},stop(){}};} }
 const oldWorker=globalThis.Worker,oldContext=globalThis.AudioContext;
 globalThis.Worker=FakeWorker;globalThis.AudioContext=FakeContext;
 try{
  const status=[];
  assert.equal(playLocalVex('Привіт',{status:m=>status.push(m),end:()=>ended++,error:m=>assert.fail(m)}),true);
  worker.onmessage({data:{type:'audio',pcm:new Float32Array([.1,.2]).buffer,sampleRate:22050}});
  assert.equal(hasPendingVex(),true);
  assert.match(status.at(-1),/звук готовий/);
  context.state='running';
  assert.equal(await replayLocalVex(),true);
  assert.equal(played,1);assert.equal(hasPendingVex(),false);
 }finally{stopLocalVex();globalThis.Worker=oldWorker;globalThis.AudioContext=oldContext;}
});
