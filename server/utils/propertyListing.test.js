const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPropertyListFilter, escapeRegex } = require('./propertyListing');

test('public property discovery is restricted to approved listings', () => {
  assert.deepEqual(buildPropertyListFilter({}), { status: 'approved' });
});

test('manager listing filters do not force public approval status', () => {
  assert.deepEqual(buildPropertyListFilter({ type: 'Flat' }, null), { type: 'Flat' });
});

test('search and city values are escaped before becoming regular expressions', () => {
  assert.equal(escapeRegex('A+B (North)'), 'A\\+B \\(North\\)');
  assert.deepEqual(buildPropertyListFilter({ search: 'A+B', city: 'North.*' }), {
    status: 'approved',
    title: { $regex: 'A\\+B', $options: 'i' },
    city: { $regex: 'North\\.\\*', $options: 'i' }
  });
});

test('non-string and oversized filters are rejected', () => {
  assert.throws(() => buildPropertyListFilter({ search: ['a', 'b'] }), TypeError);
  assert.throws(() => buildPropertyListFilter({ city: 'x'.repeat(101) }), TypeError);
});
