import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTheme, themeImage, THEMES, DEFAULT_THEME } from '../src/chat-theme.js';
test('theme settings use bounded local values and safe defaults',()=>{
  assert.deepEqual(normalizeTheme(null),DEFAULT_THEME);
  assert.deepEqual(normalizeTheme({preset:'unknown',darkness:1000,blur:-5,intensity:NaN,customImage:'https://example.org/a.jpg'}),{...DEFAULT_THEME,darkness:90,blur:0});
  assert.equal(normalizeTheme({preset:'custom',customImage:'data:image/svg+xml,evil'}).preset,'gothic');
  assert.equal(normalizeTheme({preset:'custom',customImage:'data:image/jpeg;base64,AAAA'}).preset,'custom');
});
test('five built-in images are distinct local SVGs; plain mode has no image',()=>{
  const images=THEMES.filter(t=>!['custom','plain'].includes(t.id)).map(t=>themeImage({preset:t.id}));
  assert.equal(new Set(images).size,5);
  for(const image of images)assert.match(image,/^data:image\/svg\+xml,/);
  assert.equal(themeImage({preset:'plain'}),'');
  assert.equal(themeImage({preset:'custom',customImage:'data:image/jpeg;base64,AAAA'}),'data:image/jpeg;base64,AAAA');
});
