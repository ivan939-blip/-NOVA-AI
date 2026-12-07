import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareWorkDocuments,makeWorkPrompt,parseWorkReply,workInventory} from '../src/work-documents.js';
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
