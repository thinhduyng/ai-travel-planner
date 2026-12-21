export type GroupInput =
  | { kind: 'group'; groupId: string }
  | { kind: 'invite'; token: string }
  | { kind: 'invalid' };

const GROUP_ID_RE = /^[0-9a-f]{32}$/i;
const INVITE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function parseGroupInput(value: string): GroupInput {
  const input = value.trim();
  if (!input) return { kind: 'invalid' };

  try {
    const url = new URL(input);
    if (url.pathname === '/join' && url.hash) {
      const token = url.hash.slice(1);
      return INVITE_TOKEN_RE.test(token) ? { kind: 'invite', token } : { kind: 'invalid' };
    }
  } catch {
    // Raw group IDs and invite tokens are handled below.
  }

  if (GROUP_ID_RE.test(input)) return { kind: 'group', groupId: input };
  if (INVITE_TOKEN_RE.test(input)) return { kind: 'invite', token: input };
  return { kind: 'invalid' };
}
