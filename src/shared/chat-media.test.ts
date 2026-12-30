import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chatMediaPreview,
  classifyChatMedia,
  formatRecordingTime,
  isSafeMediaFilename,
} from './chat-media';

test('isSafeMediaFilename rejects traversal and unsafe chars', () => {
  assert.equal(isSafeMediaFilename('abc-123.ogg'), true);
  assert.equal(isSafeMediaFilename('../secret.db'), false);
  assert.equal(isSafeMediaFilename('dir/file.png'), false);
  assert.equal(isSafeMediaFilename('a\\b.png'), false);
  assert.equal(isSafeMediaFilename(''), false);
});

test('classifyChatMedia handles images, voice notes, documents, and rejects executables', () => {
  assert.deepEqual(classifyChatMedia('image/jpeg', 'photo.JPG'), { mediaType: 'image', ext: '.jpg' });
  assert.deepEqual(classifyChatMedia('audio/webm;codecs=opus', 'voice.webm', 'voice'), { mediaType: 'voice', ext: '.webm' });
  assert.deepEqual(classifyChatMedia('audio/ogg; codecs=opus', 'blob', 'voice'), { mediaType: 'voice', ext: '.ogg' });
  assert.deepEqual(classifyChatMedia('application/pdf', 'passport.pdf'), { mediaType: 'file', ext: '.pdf' });
  assert.equal(classifyChatMedia('application/x-msdownload', 'evil.exe'), null);
  assert.equal(classifyChatMedia('text/html', 'xss.html'), null);
});

test('chatMediaPreview returns caption or readable Uzbek fallback', () => {
  assert.equal(chatMediaPreview('image', 'Visa rasmi'), 'Visa rasmi');
  assert.equal(chatMediaPreview('image', ''), '[Rasm]');
  assert.equal(chatMediaPreview('voice', ''), '[Ovozli xabar]');
  assert.equal(chatMediaPreview('file', '', 'ticket.pdf'), '[Fayl: ticket.pdf]');
  assert.equal(chatMediaPreview('file', ''), '[Fayl]');
});

test('formatRecordingTime formats mm:ss', () => {
  assert.equal(formatRecordingTime(0), '00:00');
  assert.equal(formatRecordingTime(9), '00:09');
  assert.equal(formatRecordingTime(75), '01:15');
});
