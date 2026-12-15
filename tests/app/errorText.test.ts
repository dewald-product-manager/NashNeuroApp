import './resolve.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { errorText } = await import('../../src/lib/errorText.ts');

test('a database error reaches the person in words, whether it is an Error or a plain object', () => {
  for (const wrap of [(message: string) => new Error(message), (message: string) => ({ message, code: '23514', details: null, hint: null })]) {
    assert.equal(errorText(wrap('This time is no longer free')), 'This time is no longer free');
    assert.match(errorText(wrap('new row violates row-level security policy')), /not allowed/);
    assert.match(errorText(wrap('TypeError: Failed to fetch')), /internet connection/);
  }
  assert.match(errorText(null), /Something went wrong/);
});
