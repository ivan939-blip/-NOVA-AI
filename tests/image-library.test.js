import test from 'node:test';
import assert from 'node:assert/strict';
import {makeImageRecord,imageFilename} from '../src/image-library.js';
test('gallery keeps full original blob and safe extension',()=>{
 const blob=new Blob(['image'],{type:'image/png'});const r=makeImageRecord(blob,'prompt','model','test-id',123);
 assert.equal(r.blob,blob);assert.equal(r.createdAt,123);assert.equal(imageFilename(r),'NOVA-AI-test-id.png');
});
test('gallery rejects unsupported or empty files',()=>{
 assert.throws(()=>makeImageRecord(new Blob(['x'],{type:'text/html'}),'','','id'));
 assert.throws(()=>makeImageRecord(new Blob([],{type:'image/png'}),'','','id'));
});

test('gallery filters favorites, format, text and sort without mutating source',async()=>{const {filterImageRecords}=await import('../src/image-library.js');const records=[{id:'a',text:'Червоні троянди',model:'NOVA',createdAt:2,favorite:true,blob:new Blob(['a'],{type:'image/png'})},{id:'b',text:'Місто',model:'Puter',createdAt:1,blob:new Blob(['long'],{type:'image/jpeg'})}];assert.deepEqual(filterImageRecords(records,{query:'ТРОЯНДИ',favorites:true}).map(x=>x.id),['a']);assert.deepEqual(filterImageRecords(records,{format:'image/jpeg'}).map(x=>x.id),['b']);assert.deepEqual(filterImageRecords(records,{sort:'largest'}).map(x=>x.id),['b','a']);assert.deepEqual(filterImageRecords(records,{sort:'oldest'}).map(x=>x.id),['b','a']);assert.deepEqual(records.map(x=>x.id),['a','b']);});
