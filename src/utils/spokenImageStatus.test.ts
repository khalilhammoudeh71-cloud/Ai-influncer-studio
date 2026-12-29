import test from 'node:test';
import assert from 'node:assert/strict';
import { hostedImageNotice, imageJobIssue } from './spokenImageStatus';

test('hosted calls explain routing without echoing the prompt or claiming provider rejection', () => {
  for (const phrase of ['Before that, I want you to send me an image of a lake.', 'Yeah. Okay. Could you please take a photo of a lake?']) {
    const notice = hostedImageNotice('user', phrase, 'deepseek');
    assert.match(notice || '', /deepseek.*No image request was sent/);
    assert.doesNotMatch(notice || '', /lake|rejected/i);
  }
});

test('discussion, negative requests and agent speech do not trigger a hosted notice', () => {
  assert.equal(hostedImageNotice('model', 'Send me a picture', 'qwen'), null);
  for (const line of ['Never send me a picture', 'Can you explain image models?', 'I said send me an image', 'Show me how to draw']) {
    assert.equal(hostedImageNotice('user', line, 'qwen'), null);
  }
});

test('job diagnostics preserve the model and actual error', () => {
  assert.match(imageJobIssue('Model A', new Error('Timed out')), /Model A.*Timed out/);
});

test('a recognized selfie never shows the hosted no-image notice', () => {
  for (const phrase of ['Can you send me a selfie of you?', 'Show me your profile picture']) {
    assert.equal(hostedImageNotice('user', phrase, 'deepseek'), null);
  }
});
