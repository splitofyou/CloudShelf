import test from 'node:test';
import assert from 'node:assert/strict';
import { fileKind, formatBytes } from './src/utils.js';

const makeFile = (fileName, contentType) => ({
  id: 'test-id',
  fileName,
  contentType,
  size: 12,
  uploadedAtUtc: '2026-12-24T10:00:00Z',
});

test('formatBytes formats bytes and kilobytes', () => {
  assert.equal(formatBytes(512), '512 Б');
  assert.equal(formatBytes(2048), '2.0 КБ');
});

test('formatBytes formats megabytes and gigabytes', () => {
  assert.equal(formatBytes(1024 * 1024), '1.0 МБ');
  assert.equal(formatBytes(1024 * 1024 * 1024), '1.00 ГБ');
});

test('fileKind recognizes images by MIME type', () => {
  assert.equal(fileKind(makeFile('photo.png', 'image/png')), 'image');
});

test('fileKind recognizes documents by MIME type and extension', () => {
  assert.equal(fileKind(makeFile('report.pdf', 'application/octet-stream')), 'document');
  assert.equal(fileKind(makeFile('notes.txt', 'text/plain')), 'document');
});

test('fileKind keeps unknown formats in other category', () => {
  assert.equal(fileKind(makeFile('archive.7z', 'application/x-7z-compressed')), 'other');
});
