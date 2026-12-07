import test from 'node:test';
import assert from 'node:assert/strict';
import {runWorkPipeline,normalizeWorkSources} from '../src/work-pipeline.js';
const source={title:'Space research',provider:'Wikipedia',url:'https://en.wikipedia.org/?curid=1',text:'Public excerpt'};
test('pipeline reads selected files, sends only public topic to discovery, synthesizes and creates DOCX',async()=>{
 const calls=[],steps=[];
 const result=await runWorkPipeline({task:'Compare',topic:'Space',files:[new File(['Private document text'],'one.txt')],kind:'docx',
  request:async(path,body)=>{calls.push({path,body});return path==='work-research'?{sources:[source]}:{answer:'# Report\nPublic and document facts [1]'};},
  onStep:(i,state)=>steps.push([i,state])});
 assert.deepEqual(calls[0],{path:'work-research',body:{topic:'Space'}});
 assert.match(calls[1].body.attachment.text,/Private document text/);
 assert.match(calls[1].body.attachment.text,/Public excerpt/);
 assert.match(result.text,/https:\/\/en.wikipedia.org/);
 assert.equal(result.bytes[0],0x50);assert.equal(result.bytes[1],0x4b);
 assert.deepEqual(steps,[[0,'running'],[0,'done'],[1,'running'],[1,'done'],[2,'running'],[2,'done'],[3,'running'],[3,'done']]);
});
test('missing search sources stop synthesis; cancellation stops before next request',async()=>{
 let calls=0;
 await assert.rejects(runWorkPipeline({task:'Report',topic:'Space',request:async()=>{calls++;return {sources:[]};}}),/не повернув джерел/);
 assert.equal(calls,1);
 const controller=new AbortController();
 await assert.rejects(runWorkPipeline({task:'Report',topic:'Space',signal:controller.signal,request:async()=>{controller.abort();return {sources:[source]};}}),/Зупинено/);
 await assert.rejects(runWorkPipeline({task:'Report',topic:'мій пароль',request:()=>assert.fail('must not send')}));
});
test('no invalid or truncated file is reported as ready',async()=>{
 const truncated=await runWorkPipeline({task:'Report',request:async()=>({answer:'Partial',truncated:true})});
 assert.equal(truncated.bytes,null);assert.equal(truncated.truncated,true);
 const failed=await runWorkPipeline({task:'Table',kind:'xlsx',request:async()=>({answer:'No table'})});
 assert.equal(failed.bytes,null);assert.ok(failed.exportError);
 const xlsx=await runWorkPipeline({task:'Table',kind:'xlsx',request:async()=>({answer:'| A | B |\n| --- | --- |\n| 1 | 2 |'})});
 assert.ok(xlsx.bytes.length>100);
 assert.deepEqual(normalizeWorkSources([{...source,url:'javascript:alert(1)'}]),[]);
});
