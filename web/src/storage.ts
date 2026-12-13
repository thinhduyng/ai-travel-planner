// Local browser bookmarks for group IDs and saved plan IDs (backend intentionally has no list endpoints).
// Never store credentials, tokens, or invite secrets here.

const GROUPS_KEY = 'atp_recent_groups_v1';
const PLANS_KEY = 'atp_recent_plans_v1';

export interface SavedPlanRef {
  groupId: string;
  planId: string;
  savedAt: string;
}

export function loadRecentGroups(): string[] {
  try {
    const raw = localStorage.getItem(GROUPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberGroup(groupId: string): string[] {
  const next = [groupId, ...loadRecentGroups().filter((id) => id !== groupId)].slice(0, 20);
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function loadSavedPlans(groupId: string): SavedPlanRef[] {
  try {
    const raw = localStorage.getItem(PLANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is SavedPlanRef =>
        Boolean(x && typeof x.groupId === 'string' && typeof x.planId === 'string' && x.groupId === groupId),
    );
  } catch {
    return [];
  }
}

export function rememberSavedPlan(groupId: string, planId: string): void {
  try {
    const raw = localStorage.getItem(PLANS_KEY);
    const existing: SavedPlanRef[] = raw ? JSON.parse(raw) : [];
    const filtered = Array.isArray(existing)
      ? existing.filter((x) => !(x.groupId === groupId && x.planId === planId))
      : [];
    const next: SavedPlanRef[] = [{ groupId, planId, savedAt: new Date().toISOString() }, ...filtered].slice(0, 40);
    localStorage.setItem(PLANS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

export function clearPrivateBookmarks(): void {
  try {
    localStorage.removeItem(GROUPS_KEY);
    localStorage.removeItem(PLANS_KEY);
  } catch {
    // ignore
  }
}

export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('en-US')} VND`;
}
