import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRtlProse, proseDirection } from './previewDirection';

test('preview direction judges words independently of a long Latin identifier', () => {
  assert.equal(proseDirection('در PowerShell:'), 'rtl');
  assert.equal(proseDirection('تب Discover → سرچ deepseek-coder-v2-lite-instruct'), 'rtl');
  assert.equal(proseDirection('An English sentence can mention فارسی without reversing its layout.'), 'ltr');
  assert.equal(proseDirection('No GPU'), 'ltr');
  assert.equal(proseDirection('… ۲۵'), undefined);
});

test('plain excerpts accept Persian prose and keep source-like text separate', () => {
  assert.equal(isRtlProse('سلام، یه برنامه C برای binary search tree بنویس و O(n) توضیح بده.'), true);
  assert.equal(isRtlProse('C:/docs/راهنما.md'), false);
  assert.equal(isRtlProse('| عنوان | مقدار |'), false);
  assert.equal(isRtlProse('echo "سلام دنیا"'), false);
});
