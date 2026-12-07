import test from 'node:test';
import assert from 'node:assert/strict';
import {createWord,createExcel,parseMarkdownTable} from '../src/document-export.js';
import {extractDocxXml} from '../src/docx-reader.js';
function unpack(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),dec=new TextDecoder();let pos=0;const parts={};
 while(v.getUint32(pos,true)===0x04034b50){
  const size=v.getUint32(pos+18,true),nameLength=v.getUint16(pos+26,true),extra=v.getUint16(pos+28,true);
  const name=dec.decode(bytes.subarray(pos+30,pos+30+nameLength));const start=pos+30+nameLength+extra;
  parts[name]=dec.decode(bytes.subarray(start,start+size));pos=start+size;
 }
 assert.equal(v.getUint32(pos,true),0x02014b50);
 return parts;
}
test('real Word document contains escaped Ukrainian text and readable main XML',async()=>{
 const bytes=createWord('# Заголовок\nПривіт & <тест>\nДругий рядок');
 const parts=unpack(bytes);
 assert.ok(parts['[Content_Types].xml']);assert.ok(parts['_rels/.rels']);
 const main=await extractDocxXml(bytes);
 assert.match(main,/Заголовок/);assert.match(main,/Привіт &amp; &lt;тест&gt;/);assert.match(main,/Другий рядок/);
});
test('real Excel workbook stores plain text and numeric values without executable formulas',()=>{
 const text='| Назва | Сума |\n| --- | --- |\n| Товар | 187,50 |\n| =1+2 | 007 |';
 const parts=unpack(createExcel(text)),sheet=parts['xl/worksheets/sheet1.xml'];
 assert.ok(parts['xl/workbook.xml']);assert.ok(parts['xl/styles.xml']);
 assert.match(sheet,/<c r="B2"><v>187.5<\/v><\/c>/);
 assert.match(sheet,/<c r="A3" t="inlineStr"><is><t xml:space="preserve">=1\+2/);
 assert.match(sheet,/>007</);assert.doesNotMatch(sheet,/<f>/);
});
test('rejects missing, malformed and empty tables rather than inventing data',()=>{
 for(const input of ['Просто відповідь','| A | B |\n|---|---|\n| 1 |','| A | B |\n|---|---|'])assert.throws(()=>createExcel(input));
 assert.deepEqual(parseMarkdownTable('Intro\n| A | B |\n|---|---|\n| 1 | 2 |\n'),[['A','B'],['1','2']]);
 assert.throws(()=>createWord(' '));
});
