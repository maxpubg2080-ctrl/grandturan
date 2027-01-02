import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDealDiff, computeExpenseDiff, safeParseSnapshot } from './deal-diff';

test('computeDealDiff detects changed summa, xarajat, and route', () => {
  const before = { summa: 150, xarajat: 120, yonalish: 'TAS-DXB', bosqich: 'yangi' };
  const after = { summa: 135, xarajat: 120, yonalish: 'TAS-DXB-RT', bosqich: 'yangi' };
  const diffs = computeDealDiff(before, after);
  assert.equal(diffs.length, 2);
  assert.deepEqual(
    diffs.map((d) => ({ key: d.key, before: d.before, after: d.after })),
    [
      { key: 'summa', before: '150', after: '135' },
      { key: 'yonalish', before: 'TAS-DXB', after: 'TAS-DXB-RT' },
    ]
  );
});

test('computeExpenseDiff detects changed amount and note', () => {
  const diffs = computeExpenseDiff(
    { summa: 50000, valyuta: 'UZS', izoh: 'Taksi', sana: '2027-01-01' },
    { summa: 75000, valyuta: 'UZS', izoh: 'Taksi aeroport', sana: '2027-01-01' }
  );
  assert.equal(diffs.length, 2);
  assert.equal(diffs[0].before, '50000');
  assert.equal(diffs[0].after, '75000');
  assert.equal(diffs[1].before, 'Taksi');
  assert.equal(diffs[1].after, 'Taksi aeroport');
});

test('safeParseSnapshot handles valid JSON, object, empty, and invalid strings safely', () => {
  assert.deepEqual(safeParseSnapshot('{"summa":100}'), { summa: 100 });
  assert.deepEqual(safeParseSnapshot({ summa: 200 }), { summa: 200 });
  assert.equal(safeParseSnapshot(''), null);
  assert.equal(safeParseSnapshot('{broken'), null);
});
