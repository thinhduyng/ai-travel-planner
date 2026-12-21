import { recordPlanningSession } from './api';

export interface StoredPlanningSession {
  sessionId: string;
  startedAt: number;
  mode: 'agent' | 'manual';
  requestId: string;
  editsBeforeSave: number;
  violationsBlocked: number;
}

const KEY_PREFIX = 'atp:planning-session:';

function randomSessionId(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return (
    'sess-' +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  );
}

function loadSession(draftId: string): StoredPlanningSession | null {
  try {
    const raw = sessionStorage.getItem(KEY_PREFIX + draftId);
    if (!raw) return null;
    return JSON.parse(raw) as StoredPlanningSession;
  } catch {
    return null;
  }
}

function saveSession(draftId: string, session: StoredPlanningSession): void {
  try {
    sessionStorage.setItem(KEY_PREFIX + draftId, JSON.stringify(session));
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

export function startPlanningSession(
  draftId: string,
  mode: 'agent' | 'manual',
  runId?: string,
  requestId = draftId,
): StoredPlanningSession {
  const session: StoredPlanningSession = {
    sessionId: randomSessionId(),
    startedAt: Date.now(),
    mode,
    requestId,
    editsBeforeSave: 0,
    violationsBlocked: 0,
  };
  saveSession(draftId, session);
  void recordPlanningSession({
    event: 'request_opened',
    session_id: session.sessionId,
    run_id: runId || undefined,
    mode,
    request_id: session.requestId,
  }).catch(() => {});
  return session;
}

export function recordPlanningEdit(draftId: string, violationsCount: number): void {
  const session = loadSession(draftId);
  if (!session) return;
  session.editsBeforeSave += 1;
  if (violationsCount > 0) {
    session.violationsBlocked += violationsCount;
  }
  saveSession(draftId, session);
}

export function recordPlanningViolations(draftId: string, violationsCount: number): void {
  if (violationsCount <= 0) return;
  const session = loadSession(draftId);
  if (!session) return;
  session.violationsBlocked += violationsCount;
  saveSession(draftId, session);
}

export function finishPlanningSession(
  draftId: string,
  fallbackMode: 'agent' | 'manual',
  runId?: string,
  requestId = draftId,
): void {
  const existing = loadSession(draftId);
  const session: StoredPlanningSession = existing ?? {
    sessionId: randomSessionId(),
    startedAt: Date.now(),
    mode: fallbackMode,
    requestId,
    editsBeforeSave: 0,
    violationsBlocked: 0,
  };
  const durationMs = Math.max(0, Date.now() - session.startedAt);
  try {
    sessionStorage.removeItem(KEY_PREFIX + draftId);
  } catch {
    // Ignore storage errors.
  }
  void recordPlanningSession({
    event: 'plan_saved',
    session_id: session.sessionId,
    run_id: runId || undefined,
    mode: session.mode,
    request_id: session.requestId || requestId,
    duration_ms: durationMs,
    edits_before_save: session.editsBeforeSave,
    violations_blocked: session.violationsBlocked,
  }).catch(() => {});
}
