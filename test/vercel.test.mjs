import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import handler, {quality, validateAttachment} from '../api/[...path].mjs';

test('Vercel media validation accepts decoded supported images and rejects malformed uploads', async () => {
  const image = await sharp({
    create: {width: 320, height: 320, channels: 3, background: {r: 100, g: 120, b: 140}}
  }).png().toBuffer();
  const validated = validateAttachment('image/png', image, 'photo');
  assert.equal(validated.mime, 'image/png');
  assert.equal(validated.bytes.length, image.length);
  assert.equal(validated.hash.length, 64);

  assert.throws(() => validateAttachment('image/png', Buffer.alloc(20), 'photo'), {
    status: 422
  });
  assert.throws(() => validateAttachment('image/png', Buffer.alloc(4 * 1024 * 1024 + 1), 'photo'), {
    status: 422
  });
});

test('Vercel image quality metrics report the original image dimensions', async () => {
  const image = await sharp({
    create: {width: 320, height: 320, channels: 3, background: {r: 100, g: 120, b: 140}}
  }).png().toBuffer();
  const result = await quality({bytes: image});
  assert.equal(result.width, 320);
  assert.equal(result.height, 320);
  assert.equal(result.flags.includes('low visible detail'), true);
});

test('Vercel fetch handler returns an explicit setup error when its database is not configured', async t => {
  const previous = process.env.SUPABASE_DB_URL;
  delete process.env.SUPABASE_DB_URL;
  t.after(() => {
    if (previous === undefined) delete process.env.SUPABASE_DB_URL;
    else process.env.SUPABASE_DB_URL = previous;
  });
  const response = await handler.fetch(new Request('https://civiclens.invalid/api/community'));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {error: 'Database is not configured.'});
});
