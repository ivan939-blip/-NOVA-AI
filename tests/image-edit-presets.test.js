import test from 'node:test';
import assert from 'node:assert/strict';
import {IMAGE_EDIT_PRESETS,buildEditPrompt} from '../src/image-edit-presets.js';
test('background preset preserves requested edit and identity',()=>{const prompt=buildEditPrompt('background','поле червоних троянд');assert.match(prompt,/Заміни лише задній фон на поле червоних троянд/);assert.match(prompt,/Збережи всі інші деталі/);assert.ok(prompt.length<1800);});
test('presets validate missing details and unknown actions',()=>{assert.throws(()=>buildEditPrompt('remove',' '));assert.throws(()=>buildEditPrompt('unknown','x'));assert.throws(()=>buildEditPrompt('background','x'.repeat(1001)));});
test('restoration and detail do not require details',()=>{for(const p of IMAGE_EDIT_PRESETS.filter(x=>!x.required))assert.ok(buildEditPrompt(p.id).length>0);});
