import assert from 'node:assert/strict';
import { tip } from '../src/tip.js';

assert.equal(tip(10000, 10), 1000);
assert.equal(tip(999, 15), 150);
console.log('ok');
