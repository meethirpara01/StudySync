const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  allowedTypes,
  detectContentType,
  maxAttachmentSize,
  sanitizeName,
} = require('../src/services/taskAttachment.service');

test('accepts only supported image signatures and PDF headers', () => {
  assert.equal(
    detectContentType(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'image/png'
  );
  assert.equal(detectContentType(Buffer.from('%PDF-1.7')), 'application/pdf');
  assert.equal(detectContentType(Buffer.from('<script>alert(1)</script>')), null);
  assert.equal(allowedTypes.has('image/svg+xml'), false);
  assert.equal(maxAttachmentSize, 10 * 1024 * 1024);
});

test('reduces uploaded filenames to a safe basename', () => {
  assert.equal(sanitizeName('../../private report.pdf'), 'private report.pdf');
  assert.equal(sanitizeName('folder\\task.png'), 'task.png');
  assert.equal(sanitizeName('\u0000\u0001'), 'attachment');
});
