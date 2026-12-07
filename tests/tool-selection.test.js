import test from 'node:test';
import assert from 'node:assert/strict';
import {selectTools,outputInstruction} from '../src/tool-selection.js';
test('math and attachments route locally before web search',()=>{
 assert.equal(selectTools('750 доларів поділити на 4').answer,'750 ÷ 4 = 187,50 USD.');
 assert.equal(selectTools('Новини: Київ',{attachment:{kind:'image'}}).tool,'vision');
 assert.equal(selectTools('Знайди в інтернеті Київ',{attachment:{kind:'pdf'}}).tool,'document');
});
test('explicit public search needs no switch, automatic recent news is opt-in',()=>{
 assert.equal(selectTools('Знайди в інтернеті Київ').searchQuery,'Київ');
 assert.equal(selectTools('Новини: Київ').tool,'research');
 assert.equal(selectTools('Останні новини про Київ').tool,'chat');
 assert.equal(selectTools('Останні новини про Київ',{autoResearch:true}).searchQuery,'Новини: Київ');
 assert.equal(selectTools('Напиши історію про останні новини',{autoResearch:true}).tool,'chat');
 assert.equal(selectTools('Знайди в інтернеті мій пароль').blocked,true);
 assert.equal(selectTools('Знайди в інтернеті https://example.com').blocked,true);
});
test('explicit file requests select format, not automatic download',()=>{
 assert.equal(selectTools('Створи таблицю Excel').output,'xlsx');
 assert.equal(selectTools('Підготуй документ Word').output,'docx');
 assert.equal(selectTools('Зроби PDF').output,'pdf');
 assert.equal(selectTools('Що таке PDF?').output,'');
 assert.equal(selectTools('Створи PDF та Word').output,'');
 assert.match(outputInstruction('xlsx'),/Markdown-таблицею/);
 assert.equal(outputInstruction('unknown'),'');
});
