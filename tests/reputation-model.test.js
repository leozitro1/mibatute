import assert from 'node:assert/strict';
import { test } from 'node:test';
import { completeScores, criteria, criterionDescriptions, operationLabel, ratingNumber, scoreMean } from '../src/components/reputationModel.js';

test('cinco criterios obligatorios de igual peso y media con decimales', () => {
  assert.equal(criteria.length, 5);
  assert.equal(scoreMean([5, 5, 5, 5, 5]), 5);
  assert.equal(scoreMean([1, 2, 3, 4, 5]), 3);
  assert.equal(scoreMean([5, 4, 3, 4, 5]), 4.2);
  assert.equal(ratingNumber(4.82), '4,8');
  assert.equal(ratingNumber(5), '5,0');
});

test('impide enviar categorías faltantes, no enteras o fuera de escala', () => {
  for (const scores of [[1,2,3,4], [0,2,3,4,5], [1,2,3,4,6], [1,2,3,4,4.5], [1,2,3,4,'5']]) {
    assert.equal(completeScores(scores), false);
    assert.equal(scoreMean(scores), null);
  }
});

test('los cuatro roles conservan los criterios y adaptan el lenguaje comercial', () => {
  for (const role of ['seller', 'buyer', 'donor', 'beneficiary']) assert.equal(criterionDescriptions(role).length, 5);
  assert.equal(operationLabel('seller'), 'Venta');
  assert.equal(operationLabel('buyer'), 'Compra');
  assert.equal(operationLabel('donor'), 'Donación');
  assert.equal(operationLabel('beneficiary'), 'Donación');
  assert.notDeepEqual(criterionDescriptions('seller'), criterionDescriptions('buyer'));
});
