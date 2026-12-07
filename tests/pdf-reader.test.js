import test from 'node:test';
import assert from 'node:assert/strict';
import {extractPdfText,readPdf} from '../src/pdf-reader.js';
import {documentPrompt} from '../src/assistant-tools.js';
function fakeDoc(pages){
 return {numPages:pages.length,getPage:async n=>({cleanup(){},streamTextContent:()=>new ReadableStream({start(c){c.enqueue({items:pages[n-1].map(str=>({str,hasEOL:true}))});c.close();}})})};
}
test('labels PDF pages and reports pages with no text',async()=>{
 const r=await extractPdfText(fakeDoc([['First page'],[],['Last page']]));
 assert.equal(r.text,'[Сторінка 1]\nFirst page\n\n[Сторінка 3]\nLast page');
 assert.equal(r.emptyPages,1);assert.equal(r.pagesRead,3);assert.equal(r.truncated,false);
});
test('bounds text length and page count',async()=>{
 const r=await extractPdfText(fakeDoc([['a'.repeat(1000)],['second']]),{limit:100});
 assert.ok(r.text.length<=100);assert.equal(r.truncated,true);
 const r2=await extractPdfText(fakeDoc([['first'],['second']]),{maxPages:1});
 assert.equal(r2.truncated,true);assert.equal(r2.pagesRead,1);
});
test('rejects image-only documents and invalid file signature',async()=>{
 await assert.rejects(extractPdfText(fakeDoc([[],[]])),/немає текстового шару/);
 const file=new File(['not a pdf'],'test.pdf');
 await assert.rejects(readPdf(file),/не є PDF/);
});
test('reports page coverage to the model',()=>{
 const prompt=documentPrompt({kind:'pdf',name:'test.pdf',text:'[Сторінка 1]\nТекст',pageCount:4,pagesRead:2,emptyPages:1,truncated:true});
 assert.match(prompt,/"pageCount":4/);assert.match(prompt,/"pagesRead":2/);assert.match(prompt,/"truncated":true/);
});
