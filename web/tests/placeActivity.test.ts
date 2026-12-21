import test from 'node:test';
import assert from 'node:assert/strict';
import { placeActivityPaths, savedPlanPath, visitMapMarkers } from '../src/api.ts';

test('place activity paths encode the place id', () => {
  assert.equal(placeActivityPaths.wantToGo('museum/a'), '/v1/me/want-to-go/museum%2Fa');
  assert.equal(placeActivityPaths.checkIn('museum/a'), '/v1/me/check-ins/museum%2Fa');
  assert.equal(placeActivityPaths.reviews('museum/a'), '/v1/places/museum%2Fa/reviews');
});

test('saved plan path encodes group and plan ids', () => {
  assert.equal(savedPlanPath('group/a', 'plan/b'), '/v1/groups/group%2Fa/plans/plan%2Fb');
});

test('visit map converts valid points into map markers', () => {
  assert.deepEqual(
    visitMapMarkers({
      points: [{ place_id: 'p1', name: 'Museum', lat: 10.77, lon: 106.7 }],
    }),
    [{ id: 'p1', lat: 10.77, lon: 106.7, title: 'Museum' }],
  );
});

test('visit map ignores missing or invalid coordinates', () => {
  assert.deepEqual(
    visitMapMarkers({
      points: [
        { place_id: 'p1', name: 'Missing', lat: 0, lon: 106.7 },
        { place_id: 'p2', name: 'Invalid', lat: Number.NaN, lon: 106.7 },
      ],
    }),
    [],
  );
});
