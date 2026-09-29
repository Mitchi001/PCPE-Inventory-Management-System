import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, Fragment } from 'react';
import { flattenTableChildren, isDataRow, pageRange, sliceTableRows } from './paginationRows.js';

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

test('user fragments keep unique stable keys when permissions expand or records reorder', () => {
  const users = (ids, expanded) => flattenTableChildren(ids.map(id => h(Fragment, { key: id },
    h('tr', {}, h('td', {}, id)),
    expanded === id && h('tr', { 'data-pagination-detail': true }, h('td', { colSpan: 5 }, 'Permissions'))
  )));
  const initial = users(['alice', 'bob', 'carol']);
  const expanded = users(['alice', 'bob', 'carol'], 'bob');
  assert.equal(new Set(expanded.map(row => row.key)).size, 4);
  assert.deepEqual(expanded.filter(isDataRow).map(row => row.key), initial.map(row => row.key));
  assert.deepEqual(users(['carol', 'alice']).map(row => row.key), [initial[2].key, initial[0].key]);
});

test('expanded permissions stay immediately below their user and only on that user page', () => {
  const rows = flattenTableChildren(Array.from({ length: 12 }, (_, id) => h(Fragment, { key: id },
    h('tr', {}, h('td', {}, id)),
    id === 1 && h('tr', { 'data-pagination-detail': true }, h('td', { colSpan: 5 }, 'Permissions'))
  )));
  const first = sliceTableRows(rows, 0, 10).filter(Boolean);
  assert.equal(first.length, 11);
  assert.equal(first[2].props['data-pagination-detail'], true);
  const next = sliceTableRows(rows, 10, 12).filter(Boolean);
  assert.equal(next.length, 2);
  assert.ok(next.every(isDataRow));
  assert.equal(sliceTableRows(rows, 10, 12, true).filter(Boolean).length, 13);
});
