import test from 'node:test';
import assert from 'node:assert/strict';
import { renderAnswerMarkdown } from '../src/answer-markdown.js';
test('formats headings, emphasis, lyrics line breaks, lists and code',()=>{
  const source=['### Промпт','**Слова**','Куплет','Приспів','','- Рок','- Готика','','\x60\x60\x60','Darkwave, 120 BPM','\x60\x60\x60'].join('\n');
  const html=renderAnswerMarkdown(source);
  assert.match(html,/<h3>Промпт<\/h3>/);
  assert.match(html,/<strong>Слова<\/strong><br>Куплет<br>Приспів/);
  assert.match(html,/<ul><li>Рок<\/li><li>Готика<\/li><\/ul>/);
  assert.match(html,/<pre><code>Darkwave, 120 BPM<\/code><\/pre>/);
});
test('escapes potentially executable HTML in every Markdown context',()=>{
  const malicious='<img src=x onerror=alert(1)>';
  const html=renderAnswerMarkdown('## '+malicious+'\n**'+malicious+'**\n\x60'+malicious+'\x60\n\x60\x60\x60\n'+malicious+'\n\x60\x60\x60');
  assert.doesNotMatch(html,/<img/);
  assert.match(html,/&lt;img/);
});
