import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/image.js';

function requestFor(prompt = 'A violet flower') {
  return new Request('https://nova.example/api/image', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prompt })
  });
}

test('Image Studio returns valid base64 image data from Workers AI', async () => {
  const calls = [];
  const response = await onRequestPost({
    request: requestFor(),
    env: { AI: { run: async (model, input) => {
      calls.push({ model, input });
      return { image: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=' };
    } } }
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).image, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=');
  assert.equal(calls.length, 1);
});

test('Image Studio preserves valid image data URLs', async () => {
  const response = await onRequestPost({
    request: requestFor(),
    env: { AI: { run: async () => ({ image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=' }) } }
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).image, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=');
});

for (const invalid of ['aGVsbG8=', 'data:image/jpeg;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=', 'upstream model unavailable', 'data:image/jpeg;base64,not base64!', '', 'data:text/html;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=']) {
  test('Image Studio rejects invalid image output: ' + JSON.stringify(invalid), async () => {
    const response = await onRequestPost({
      request: requestFor(),
      env: { AI: { run: async () => ({ image: invalid }) } }
    });
    assert.equal(response.status, 502);
    const payload = await response.json();
    assert.equal(payload.code, 'IMAGE_GENERATION_FAILED');
    assert.equal('image' in payload, false);
  });
}

test('Image Studio rejects PNG output truncated before IEND', async () => {
  const valid = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=', 'base64');
  for (const bytes of [valid.subarray(0, 24), valid.subarray(0, -12), valid.subarray(0, -1)]) {
    for (const image of [bytes.toString('base64'), bytes]) {
      const response = await onRequestPost({
        request: requestFor(),
        env: { AI: { run: async () => ({ image }) } }
      });
      assert.equal(response.status, 502);
      assert.equal('image' in await response.json(), false);
    }
  }
});

test('Image Studio validates WebP container length and image chunks', async () => {
  const valid = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==', 'base64');
  // Use the RIFF-declared length, excluding any trailing fixture padding.
  const webp = valid.subarray(0, valid.readUInt32LE(4) + 8);
  const headerOnly = Buffer.from('524946460400000057454250', 'hex');
  const truncated = webp.subarray(0, -1);
  const wrongSize = Buffer.from(webp);
  wrongSize.writeUInt32LE(4, 4);
  for (const bytes of [headerOnly, truncated, wrongSize]) {
    for (const image of [bytes, bytes.toString('base64')]) {
      const response = await onRequestPost({
        request: requestFor(),
        env: { AI: { run: async () => ({ image }) } }
      });
      assert.equal(response.status, 502);
      assert.equal('image' in await response.json(), false);
    }
  }
  const response = await onRequestPost({
    request: requestFor(),
    env: { AI: { run: async () => ({ image: webp }) } }
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).image, 'data:image/webp;base64,' + webp.toString('base64'));
});
