import test from 'node:test';
import assert from 'node:assert/strict';
import {speechText,selectUkrainianVoice,speechParameters} from '../src/speech-text.js';
test('Ukrainian speech uses readable character names without changing punctuation',()=>{
 assert.equal(speechText('Привіт! Мене звати LUNA. Я AI-персонаж у NOVA.'),'Привіт! Мене звати Луна. Я AI-персонаж у Нова.');
 assert.equal(speechText('NYX, VEX, NOVA, LUNA!'),'Нікс, Векс, Нова, Луна!');
});
test('speech conversion leaves unrelated words and text unchanged',()=>{
 assert.equal(speechText('LUNAR NOVA123 VEX_code SUPERNOVA'),'LUNAR NOVA123 VEX_code SUPERNOVA');
 assert.equal(speechText('Звичайний український текст'),'Звичайний український текст');
});

test('never selects Russian or English as an explicit fallback for Ukrainian speech',()=>{
 const ru={lang:'ru-RU',voiceURI:'ru',default:true},en={lang:'en-US',voiceURI:'en'},uk={lang:'uk-UA',voiceURI:'uk'},uk2={lang:'uk',voiceURI:'uk2'};
 assert.equal(selectUkrainianVoice([ru,en]),null);
 assert.equal(selectUkrainianVoice([ru,en,uk,uk2]),uk);
 assert.equal(selectUkrainianVoice([ru,uk,uk2],'uk2'),uk2);
 assert.equal(selectUkrainianVoice([ru,uk],'ru'),uk);
});
test('keeps character pitch and tempo within clear speech range',()=>{
 assert.deepEqual(speechParameters({rate:.93,pitch:1.17}),{rate:.93,pitch:1.08});
 assert.deepEqual(speechParameters({rate:1.08,pitch:.83}),{rate:.98,pitch:.86});
});
