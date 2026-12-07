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
