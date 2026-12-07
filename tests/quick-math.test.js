import test from 'node:test';
import assert from 'node:assert/strict';
import {quickMath} from '../src/quick-math.js';
import {onRequestPost} from '../functions/api/chat.js';
test('calculates screenshot examples and exact decimal arithmetic',()=>{
 assert.equal(quickMath('750 доларів поділити на 4'),'750 ÷ 4 = 187,50 USD.');
 assert.equal(quickMath('2+2= скільки буде'),'2 + 2 = 4.');
 assert.equal(quickMath('0,1 + 0,2'),'0,1 + 0,2 = 0,3.');
 assert.equal(quickMath('100 - 10'),'100 − 10 = 90.');
 assert.equal(quickMath('1/3'),'1 ÷ 3 ≈ 0,33333333.');
 assert.equal(quickMath('−1 + 3'),null);
 assert.equal(quickMath('-2 * 5'),'-2 × 5 = −10.');
 assert.equal(quickMath('10/0'),'На нуль ділити не можна.');
 assert.equal(quickMath('750 грн поділити на 4'),null);
 assert.equal(quickMath('750 гривень поділити на 4'),'750 ÷ 4 = 187,50 UAH.');
});
test('does not guess complex questions, mixed currencies or execute arbitrary expressions',()=>{
 for(const text of ['750 доларів поділити на 4 людей з різними частками','1+2*3','100 доларів + 50 євро','2+2;alert(1)','скільки коштує 2+2','100 доларів / 5 доларів'])assert.equal(quickMath(text),null);
});
test('server answers the original question without an AI binding',async()=>{
 const request=new Request('https://nova.test/api/chat',{method:'POST',body:JSON.stringify({stream:true,messages:[{role:'user',content:'750 доларів поділити на 4'}]})});
 const result=await onRequestPost({request,env:{}});
 assert.equal(result.status,200);
 assert.deepEqual(await result.json(),{answer:'750 ÷ 4 = 187,50 USD.'});
});
