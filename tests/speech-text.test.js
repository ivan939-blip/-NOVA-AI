import test from 'node:test';
import assert from 'node:assert/strict';
import {speechText} from '../src/speech-text.js';
test('Ukrainian speech uses readable character names without changing punctuation',()=>{
 assert.equal(speechText('Привіт! Мене звати LUNA. Я AI-персонаж у NOVA.'),'Привіт! Мене звати Луна. Я AI-персонаж у Нова.');
 assert.equal(speechText('NYX, VEX, NOVA, LUNA!'),'Нікс, Векс, Нова, Луна!');
});
test('speech conversion leaves unrelated words and text unchanged',()=>{
 assert.equal(speechText('LUNAR NOVA123 VEX_code SUPERNOVA'),'LUNAR NOVA123 VEX_code SUPERNOVA');
 assert.equal(speechText('Звичайний український текст'),'Звичайний український текст');
});
