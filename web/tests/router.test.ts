import assert from 'node:assert/strict';
import test from 'node:test';
import { matchRoute } from '../src/routeMatch.ts';

test('matches a draft opened from a group', () => {
  assert.deepEqual(
    matchRoute('/groups/e0dc43c44d2ceda98a41f198994629c4/drafts/7c8a491dd20430dc03da21a94eae0174'),
    {
      name: 'draft',
      groupId: 'e0dc43c44d2ceda98a41f198994629c4',
      draftId: '7c8a491dd20430dc03da21a94eae0174',
    },
  );
});

test('keeps matching the legacy draft path', () => {
  assert.deepEqual(matchRoute('/drafts/7c8a491dd20430dc03da21a94eae0174'), {
    name: 'draft',
    draftId: '7c8a491dd20430dc03da21a94eae0174',
  });
});
