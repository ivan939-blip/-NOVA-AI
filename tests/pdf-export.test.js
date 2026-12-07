import test from 'node:test';
import assert from 'node:assert/strict';
import {pdfDefinition} from '../src/pdf-export.js';
test('PDF definition preserves Ukrainian text and treats markup as inert text',()=>{
 const d=pdfDefinition('# Заголовок\nУкраїнська: ї, є, ґ, і.\n<script>alert(1)</script>\nhttps://example.com');
 assert.equal(d.pageSize,'A4');
 assert.equal(d.defaultStyle.font,'Roboto');
 assert.equal(d.content[0].bold,true);
 assert.equal(d.content[1].text,'Українська: ї, є, ґ, і.');
 assert.equal(d.content[2].text,'<script>alert(1)</script>');
 assert.equal(d.content[3].text,'https://example.com');
 assert.equal(d.content[3].link,undefined);
 assert.equal(d.footer(2,3).text,'2 / 3');
});
test('PDF export rejects empty or excessively long responses',()=>{
 assert.throws(()=>pdfDefinition(' '));
 assert.throws(()=>pdfDefinition('a'.repeat(100001)));
});
