import assert from 'node:assert/strict';
import test from 'node:test';
import { candidateConfirmationAction } from '../src/planningMode.ts';

test('manual mode enters the editor after candidate confirmation', () => {
  assert.equal(candidateConfirmationAction('manual', true), 'edit');
});

test('AI mode schedules after candidate confirmation with a valid trip', () => {
  assert.equal(candidateConfirmationAction('ai', true), 'schedule');
});

test('AI mode without a valid trip stays on the candidate step', () => {
  assert.equal(candidateConfirmationAction('ai', false), 'stay');
});
