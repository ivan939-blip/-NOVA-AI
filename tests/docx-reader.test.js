import test from 'node:test';
import assert from 'node:assert/strict';
import {extractDocxXml} from '../src/docx-reader.js';
import {docxFixture,sampleXml} from '../scripts/docx-fixture.mjs';
import {documentPrompt} from '../src/assistant-tools.js';
test('extracts Word text XML from compressed and stored entries',async()=>{
 for(const method of [0,8])assert.equal(await extractDocxXml(docxFixture(sampleXml,method)),sampleXml);
});
test('rejects corrupt archives, excessive expanded size and XML entities',async()=>{
 await assert.rejects(extractDocxXml(new Uint8Array(40)));
 const huge=docxFixture();const e=huge.length-22;const offset=huge.readUInt32LE(e+16);huge.writeUInt32LE(3000000,offset+24);
 await assert.rejects(extractDocxXml(huge));
 await assert.rejects(extractDocxXml(docxFixture('<!DOCTYPE document [<!ENTITY a "bad">]><document>&a;</document>')));
});
test('document prompt preserves explicit partial-document warning',()=>{
 const prompt=documentPrompt({name:'test.docx',text:'Документ',truncated:true});
 assert.match(prompt,/"truncated":true/);
 assert.match(prompt,/не бачиш повного документа/);
});
