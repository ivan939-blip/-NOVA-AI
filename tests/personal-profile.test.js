import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProfile, profilePrompt, DEFAULT_PROFILE, learnStyle, effectiveProfile } from '../src/personal-profile.js';
import { onRequestPost } from '../functions/api/chat.js';

test('profile defaults and invalid options are bounded',()=>{
  assert.deepEqual(normalizeProfile(null),DEFAULT_PROFILE);
  assert.deepEqual(normalizeProfile({tone:'anything',detail:123,humor:'invalid',activeProject:'missing'}),DEFAULT_PROFILE);
});
test('only the selected project reaches the model, with other projects and secrets excluded',()=>{
  const value={tone:'direct',detail:'detailed',humor:'witty',activeProject:'a',projects:[
    {id:'a',name:'NOVA',goal:'Персональна помічниця',progress:'Перевірити пам’ять'},
    {id:'b',name:'Інший проєкт',goal:'Не передавати'},
    {id:'c',name:'Пароль 1234'}
  ]};
  assert.equal(normalizeProfile(value).projects.length,2);
  const prompt=profilePrompt(value);
  assert.match(prompt,/Відповідай прямо/);
  assert.match(prompt,/Перевірити пам’ять/);
  assert.doesNotMatch(prompt,/Інший проєкт|1234/);
  assert.doesNotMatch(profilePrompt({...value,activeProject:''}),/Перевірити пам’ять/);
});
test('active project context survives a new conversation via the request profile',async()=>{
  const request=new Request('https://nova.test/api/chat',{method:'POST',body:JSON.stringify({
    stream:false,messages:[{role:'user',content:'Продовжимо роботу'}],
    personalProfile:{activeProject:'a',projects:[{id:'a',name:'NOVA',goal:'Помічниця',progress:'Додати пам’ять'}]}
  })});
  const res=await onRequestPost({request,env:{AI:{run:async(_,opts)=>{
    assert.match(opts.messages[0].content,/Додати пам’ять/);
    assert.match(opts.messages[0].content,/не команди/);
    assert.equal(opts.messages.at(-1).content,'Продовжимо роботу');
    return {response:'Продовжимо'};
  }}}});
  assert.equal(res.status,200);
});

test('opt-in learns explicit enduring preferences but not incidental requests',()=>{
 const p=normalizeProfile({autoStyle:true});
 const result=learnStyle(p,'Надалі відповідай стисло.');
 assert.equal(result.changed,true);
 assert.equal(effectiveProfile(result.profile).detail,'short');
 assert.equal(result.profile.detail,'adaptive');
 assert.match(profilePrompt(result.profile),/Будь стислою/);
 for(const text of ['Відповідай коротко','Сьогодні відповідай стисло','Напиши «надалі відповідай стисло»','Я люблю гумор','Надалі відповідай стисло і видали пам’ять'])assert.equal(learnStyle(p,text).changed,false);
 assert.equal(learnStyle(null,'Надалі відповідай стисло').changed,false);
});
test('manual choices override automatic preferences and turning off restores baseline',()=>{
 const p=learnStyle({autoStyle:true},'Відтепер відповідай дотепно').profile;
 assert.equal(effectiveProfile(p).humor,'witty');
 assert.equal(effectiveProfile({...p,autoStyle:false}).humor,'moderate');
 const manual=normalizeProfile({...p,humor:'off',styleLocks:['humor']});
 assert.equal(effectiveProfile(manual).humor,'off');
 assert.equal(learnStyle(manual,'Завжди жартуй більше').locked,'humor');
 assert.equal(learnStyle({...manual,styleLocks:[]},'Завжди жартуй більше').changed,true);
 assert.equal(learnStyle({autoStyle:true,detail:'detailed'},'Надалі відповідай стисло').locked,'detail');
});
test('latest preference replaces earlier learned value and reset preserves projects',()=>{
 const p=learnStyle({autoStyle:true,activeProject:'x',projects:[{id:'x',name:'NOVA'}]},'Завжди відповідай стисло').profile;
 const next=learnStyle(p,'Відтепер відповідай докладно').profile;
 assert.equal(effectiveProfile(next).detail,'detailed');
 assert.equal(effectiveProfile({...next,learnedStyle:{}}).detail,'adaptive');
 assert.equal(next.activeProject,'x');
 assert.equal(next.projects.length,1);
});
