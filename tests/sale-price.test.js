import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSalePrice, isValidSalePrice } from '../src/config/salePrice.js';

test('sale prices have no commercial cap and must be finite and positive', () => {
  for (const value of [1, '875453', '12345678901.25']) assert.equal(isValidSalePrice(value), true);
  for (const value of ['', null, true, 0, -1, NaN, Infinity, 'Infinity', 'texto', '0x20']) {
    assert.equal(isValidSalePrice(value), false);
  }
});

test('sale prices display Colombian thousands separators and preserve cents', () => {
  for (const [price, display] of [[50000, '50.000'], [5000000, '5.000.000'], [500000000, '500.000.000'], ['12345678901.25','12.345.678.901,25']]) {
    assert.match(formatSalePrice(price), /\$/);
    assert.ok(formatSalePrice(price).endsWith(display));
  }
});
