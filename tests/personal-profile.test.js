import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProfile, profilePrompt, DEFAULT_PROFILE } from '../src/personal-profile.js';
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
