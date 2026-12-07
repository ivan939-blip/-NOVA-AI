import test from 'node:test';
import assert from 'node:assert/strict';
import {researchWeb,safeSourceUrl,webResearchPrompt} from '../src/web-research.js';
const json=data=>Response.json(data);
test('general research queries multiple fixed API origins and returns genuine metadata',async()=>{
 const calls=[];
 const r=await researchWeb('Космос',async(url,options)=>{
  const u=new URL(url);calls.push(u.hostname);assert.equal(options.redirect,'error');
  if(u.hostname==='uk.wikipedia.org')return json({query:{pages:[{pageid:1,title:'Космос',extract:'Довідка'}]}});
  if(u.hostname==='api.crossref.org')return json({message:{items:[{DOI:'10.1234/example',title:['Scientific study'],published:{'date-parts':[[2025,2,3]]}}]}});
  if(u.hostname==='api.gdeltproject.org')return json({articles:[{title:'Recent headline',url:'https://example.com/news',seendate:'20261206T120000Z',domain:'example.com'}]});
  assert.fail('unexpected source');
 });
 assert.equal(r.status,'ok');assert.equal(r.sources.length,3);
 assert.deepEqual(calls.sort(),['api.crossref.org','api.gdeltproject.org','uk.wikipedia.org']);
 assert.equal(r.sources[1].date,'2025-02-03');assert.equal(r.sources[2].dateKind,'indexed');
 assert.match(webResearchPrompt(r),/не дата події/);
});
test('specialized news search uses headlines only and rejects unsafe result URLs',async()=>{
 const r=await researchWeb('Новини: Київ',async(url)=>{
  const u=new URL(url);assert.equal(u.hostname,'api.gdeltproject.org');assert.equal(u.searchParams.get('query'),'Київ');
  return json({articles:[{title:'A',url:'https://example.com/news'},{title:'B',url:'javascript:alert(1)'},{title:'C',url:'https://127.0.0.1/test'}]});
 });
 assert.equal(r.sources.length,1);assert.match(r.sources[0].text,/повний текст не прочитано/);
 assert.equal(r.mode,'news');
});
test('repository search uses only public metadata; failed provider does not hide other results',async()=>{
 const r=await researchWeb('GitHub: pdf.js',async(url)=>{
  const u=new URL(url);
  if(u.hostname==='api.github.com'){assert.match(u.searchParams.get('q'),/is:public/);return json({items:[{full_name:'mozilla/pdf.js',description:'PDF library',updated_at:'2026-12-06T00:00:00Z'}]});}
  throw Error('offline');
 });
 assert.equal(r.status,'ok');assert.equal(r.sources[0].url,'https://github.com/mozilla/pdf.js');
 assert.equal(r.providers[1].status,'unavailable');
});
test('invalid or private-looking query never reaches providers; all failures reported',async()=>{
 for(const q of ['пароль 123','https://example.com','person@example.org'])assert.equal((await researchWeb(q,()=>assert.fail('must not fetch'))).status,'invalid');
 assert.equal((await researchWeb('Космос',async()=>{throw Error('offline')})).status,'unavailable');
 for(const url of ['javascript:alert(1)','http://example.com','https://user:pass@example.com','https://localhost','https://192.168.0.1','https://example.com:1234'])assert.equal(safeSourceUrl(url),'');
});
