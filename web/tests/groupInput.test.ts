import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGroupInput } from '../src/groupInput.ts';

const inviteToken = 'abcdefghijklmnopqrstuvwxyz0123456789-_ABC12';

test('extracts an invite token from a full join URL', () => {
  assert.deepEqual(
    parseGroupInput(`https://ai-travel-planner.example/join#${inviteToken}`),
    { kind: 'invite', token: inviteToken },
  );
});

test('recognizes a raw invite token', () => {
  assert.deepEqual(parseGroupInput(inviteToken), { kind: 'invite', token: inviteToken });
});

test('keeps a group ID as a group ID', () => {
  assert.deepEqual(parseGroupInput('0123456789abcdef0123456789abcdef'), {
    kind: 'group',
    groupId: '0123456789abcdef0123456789abcdef',
  });
});
