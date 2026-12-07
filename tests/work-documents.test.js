import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareWorkDocuments,makeWorkPrompt,parseWorkReply,workInventory,localWork} from '../src/work-documents.js';
const file=(name,text)=>new File([text],name);
test('work analysis reads multiple selected files and labels sources',async()=>{
 const r=await prepareWorkDocuments([file('one.txt','First fact'),file('two.txt','Second fact')]);
 assert.match(r.attachment.text,/\[Файл 1: one.txt\]\nFirst fact/);
 assert.match(r.attachment.text,/\[Файл 2: two.txt\]\nSecond fact/);
 assert.equal(r.attachment.truncated,false);
 assert.deepEqual(r.reports.map(x=>x.status),['ok','ok']);
});
test('limits context fairly, discloses unread and partial files',async()=>{
 const r=await prepareWorkDocuments([file('long.txt','x'.repeat(20000)),file('test.txt','Keep this'),file('unknown.exe','bad')]);
 assert.ok(r.attachment.text.length<=10000);
 assert.match(r.attachment.text,/Keep this/);
 assert.deepEqual(r.reports.map(x=>x.status),['partial','ok','error']);
 assert.equal(r.attachment.truncated,true);
 await assert.rejects(prepareWorkDocuments([file('unknown.exe','bad')]));
 await assert.rejects(prepareWorkDocuments(Array.from({length:6},(_,i)=>file(i+'.txt','x'))));
});
test('work plan receives metadata only and distinguishes result from real external actions',()=>{
 const f=file('private.txt','SECRET_CONTENT');
 assert.equal(workInventory([f])[0].name,'private.txt');
 const plan=makeWorkPrompt('Склади план',[f],'plan',false);
 assert.doesNotMatch(plan,/SECRET_CONTENT/);
 assert.match(plan,/Вміст файлів не надано/);
 assert.match(makeWorkPrompt('Порівняй',[f],'execute',true),/Виконай саме текстову частину/);
 assert.deepEqual(parseWorkReply({answer:'  Готовий текст ',truncated:true}),{text:'Готовий текст',truncated:true});
 assert.throws(()=>parseWorkReply({answer:''}));
});

test('local search counts literal case-insensitive matches without AI',async()=>{
 const r=await localWork([file('one.txt','NOVA nova\nІнше'),file('two.txt','Nova is here')],'search','nova');
 assert.match(r.text,/Збігів у прочитаному тексті: 3/);
 assert.match(r.text,/one\.txt/);assert.match(r.text,/two\.txt/);
 const literal=await localWork([file('one.txt','a.*b aXYZb')],'search','.*');
 assert.match(literal.text,/Збігів у прочитаному тексті: 1/);
 await assert.rejects(localWork([file('one.txt','x')],'search',''));
});
test('local merge uses larger bounded context and reports incomplete files',async()=>{
 const r=await localWork([file('one.txt','a'.repeat(12000)+'TAIL'),file('two.txt','Second')],'combine');
 assert.match(r.text,/TAIL/);assert.match(r.text,/Second/);
 assert.equal(r.partial,false);
 const partial=await localWork([file('one.txt','x'),file('bad.exe','unknown')],'combine');
 assert.equal(partial.partial,true);assert.match(partial.text,/не охоплює весь/);
});
test('local inventory never reads document content',async()=>{
 const r=await localWork([{name:'one.txt',size:123,type:'text/plain',text:()=>assert.fail('must not read')}],'report');
 assert.match(r.text,/\| one.txt \| text\/plain \| 123 \|/);
 assert.match(r.text,/Вміст не прочитано/);
});
