import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocalities } from '../src/staff/locationList.js';

test('localidades separadas por comas o saltos de línea', () => {
  assert.deepEqual(parseLocalities(' Centro, Norte\nSur, ').names, ['Centro', 'Norte', 'Sur']);
  assert.equal(parseLocalities('Centro, Norte').valid, true);
});
test('rechaza duplicados y nombres inválidos', () => {
  for (const value of ['', 'Bogotá, bogota', 'A', 'x'.repeat(81), Array(102).fill('Zona').join(',')]) {
    assert.equal(parseLocalities(value).valid, false);
  }
});
