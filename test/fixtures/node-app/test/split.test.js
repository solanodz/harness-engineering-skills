import assert from 'node:assert/strict';
import { split } from '../src/split.js';

assert.deepEqual(split(1000, 3), [334, 333, 333]);
assert.equal(split(999, 4).reduce((a, b) => a + b, 0), 999);
console.log('ok');
