import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chatMediaPreview,
  classifyChatMedia,
  formatCallDuration,
  formatRecordingTime,
  getAvatarInitials,
  getTelegramDeepLink,
  isSafeMediaFilename,
} from './chat-media';

test('isSafeMediaFilename rejects traversal and unsafe chars', () => {
  assert.equal(isSafeMediaFilename('abc-123.ogg'), true);
  assert.equal(isSafeMediaFilename('../secret.db'), false);
  assert.equal(isSafeMediaFilename('dir/file.png'), false);
  assert.equal(isSafeMediaFilename('a\\b.png'), false);
  assert.equal(isSafeMediaFilename(''), false);
});

test('classifyChatMedia handles images, voice, video, documents, and rejects executables', () => {
  assert.deepEqual(classifyChatMedia('image/jpeg', 'photo.JPG'), { mediaType: 'image', ext: '.jpg' });
  assert.deepEqual(classifyChatMedia('audio/webm;codecs=opus', 'voice.webm', 'voice'), { mediaType: 'voice', ext: '.webm' });
  assert.deepEqual(classifyChatMedia('audio/ogg; codecs=opus', 'blob', 'voice'), { mediaType: 'voice', ext: '.ogg' });
  assert.deepEqual(classifyChatMedia('video/mp4', 'clip.mp4'), { mediaType: 'video', ext: '.mp4' });
  assert.deepEqual(classifyChatMedia('video/webm', 'clip.webm'), { mediaType: 'video', ext: '.webm' });
  assert.deepEqual(classifyChatMedia('application/pdf', 'passport.pdf'), { mediaType: 'file', ext: '.pdf' });
  assert.equal(classifyChatMedia('application/x-msdownload', 'evil.exe'), null);
  assert.equal(classifyChatMedia('text/html', 'xss.html'), null);
});

test('chatMediaPreview returns caption or readable Uzbek fallback', () => {
  assert.equal(chatMediaPreview('image', 'Visa rasmi'), 'Visa rasmi');
  assert.equal(chatMediaPreview('image', ''), '[Rasm]');
  assert.equal(chatMediaPreview('voice', ''), '[Ovozli xabar]');
  assert.equal(chatMediaPreview('video', ''), '[Video]');
  assert.equal(chatMediaPreview('call', ''), "[Qo'ng'iroq]");
  assert.equal(chatMediaPreview('file', '', 'ticket.pdf'), '[Fayl: ticket.pdf]');
  assert.equal(chatMediaPreview('file', ''), '[Fayl]');
});

test('formatRecordingTime formats mm:ss', () => {
  assert.equal(formatRecordingTime(0), '00:00');
  assert.equal(formatRecordingTime(9), '00:09');
  assert.equal(formatRecordingTime(75), '01:15');
});

test('formatCallDuration formats m:ss and h:mm:ss and hides zero', () => {
  assert.equal(formatCallDuration(0), '');
  assert.equal(formatCallDuration(45), '0:45');
  assert.equal(formatCallDuration(135), '2:15');
  assert.equal(formatCallDuration(3665), '1:01:05');
});

test('getTelegramDeepLink prefers safe username, phone, then numeric id', () => {
  assert.deepEqual(getTelegramDeepLink('123456', '@GrandTuran', '+998901234567'), {
    webUrl: 'https://t.me/GrandTuran',
    appUrl: 'tg://resolve?domain=GrandTuran',
  });
  assert.deepEqual(getTelegramDeepLink('123456', '', '+998 90 123 45 67'), {
    webUrl: 'https://t.me/+998901234567',
    appUrl: 'tg://resolve?phone=998901234567',
  });
  assert.deepEqual(getTelegramDeepLink('987654321', 'bad/user', ''), {
    webUrl: 'tg://user?id=987654321',
    appUrl: 'tg://user?id=987654321',
  });
  assert.equal(getTelegramDeepLink('777000', '', ''), null);
});

test('getAvatarInitials extracts 1-2 uppercase chars', () => {
  assert.equal(getAvatarInitials('Ali Valiyev'), 'AV');
  assert.equal(getAvatarInitials('Aziz'), 'AZ');
  assert.equal(getAvatarInitials(''), '?');
});
