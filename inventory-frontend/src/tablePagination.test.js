import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, Fragment } from 'react';
import { flattenTableChildren, isDataRow, pageRange } from './paginationRows.js';

test('pagination covers records without gaps, including the last partial page', () => {
  const seen = [];
  for (let page = 1; page <= 6; page++) {
    const range = pageRange(53, page, 10);
    for (let index = range.start; index < range.end; index++) seen.push(index);
  }
  assert.deepEqual(seen, Array.from({ length: 53 }, (_, index) => index));
});
test('page is clamped when filtering reduces the data and handles zero records', () => {
  assert.deepEqual(pageRange(12, 6, 10), { current: 2, pages: 2, start: 10, end: 12 });
  assert.deepEqual(pageRange(0, 6, 10), { current: 1, pages: 1, start: 0, end: 0 });
  assert.deepEqual(pageRange(53, 1, 25), { current: 1, pages: 3, start: 0, end: 25 });
  assert.deepEqual(pageRange(53, 1, 50), { current: 1, pages: 2, start: 0, end: 50 });
});
test('loading, empty and subtotal rows are excluded from record counts', () => {
  assert.equal(isDataRow(h('tr', {}, h('td', { colSpan: 6 }, 'Loading...'))), false);
  assert.equal(isDataRow(h('tr', {}, h('td', { colSpan: 3 }, 'Total'), h('td', {}, '100'))), false);
  assert.equal(isDataRow(h('tr', {}, h('td', {}, 'Asset'), h('td', {}, 'Number'))), true);
});
test('row and cell fragments flatten while preserving keyed records', () => {
  const children = h(Fragment, {}, [h('tr', { key: 'one' }, h('td', {}, 'One')), null, h('tr', { key: 'two' }, h('td', {}, 'Two'))]);
  const rows = flattenTableChildren(children);
  assert.equal(rows.length, 2);
  assert.ok(rows.every(isDataRow));
  assert.notEqual(rows[0].key, rows[1].key);
});
