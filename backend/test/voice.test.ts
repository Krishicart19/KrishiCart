import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from './helpers';

const send = (sound: Buffer) =>
  request(app).post('/api/voice/transcribe').set('Content-Type', 'application/octet-stream').send(sound);

// Only what is refused before the speech model is needed, so the tests never download it
describe('voice', () => {
  it('refuses sound that is missing, too short or not 16-bit', async () => {
    assert.equal((await send(Buffer.alloc(0))).status, 400);
    assert.equal((await send(Buffer.alloc(100))).status, 400);
    assert.equal((await send(Buffer.alloc(20001))).status, 400);
    assert.equal((await request(app).post('/api/voice/transcribe').send({ text: 'buy cement' })).status, 400);
  });

  it('refuses sound longer than 15 seconds', async () => {
    assert.equal((await send(Buffer.alloc(16000 * 2 * 15 + 2))).status, 413);
  });
});
