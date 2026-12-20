// Local browser bookmarks for group IDs and saved plan IDs (backend intentionally has no list endpoints).
// Never store credentials, tokens, or invite secrets here.

import type { PlanningMode } from './planningMode';
import type { TripRequest } from './types';

const GROUPS_KEY = 'atp_recent_groups_v1';
const PLANS_KEY = 'atp_recent_plans_v1';
const LOCALE_KEY = 'atp_locale_v1';
const DRAFT_TRIP_PREFIX = 'atp_draft_trip_v1_';

export type Locale = 'vi' | 'en';

export interface SavedPlanRef {
  groupId: string;
  planId: string;
  savedAt: string;
  summary?: string;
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

export function rememberSavedPlan(groupId: string, planId: string, summary?: string): void {
  try {
    const raw = localStorage.getItem(PLANS_KEY);
    const existing: SavedPlanRef[] = raw ? JSON.parse(raw) : [];
    const filtered = Array.isArray(existing)
      ? existing.filter((x) => !(x.groupId === groupId && x.planId === planId))
      : [];
    const next: SavedPlanRef[] = [
      { groupId, planId, savedAt: new Date().toISOString(), summary },
      ...filtered,
    ].slice(0, 40);
    localStorage.setItem(PLANS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

const DRAFT_MODE_PREFIX = 'atp_draft_mode_v1_';

export function saveDraftTrip(draftId: string, trip: TripRequest): void {
  try {
    sessionStorage.setItem(DRAFT_TRIP_PREFIX + draftId, JSON.stringify(trip));
  } catch {
    // ignore
  }
}

export function saveDraftMode(draftId: string, mode: PlanningMode): void {
  try {
    sessionStorage.setItem(DRAFT_MODE_PREFIX + draftId, mode);
  } catch {
    // ignore
  }
}

export function loadDraftMode(draftId: string): PlanningMode | null {
  try {
    const mode = sessionStorage.getItem(DRAFT_MODE_PREFIX + draftId);
    return mode === 'ai' || mode === 'manual' ? mode : null;
  } catch {
    return null;
  }
}

export function loadDraftTrip(draftId: string): TripRequest | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_TRIP_PREFIX + draftId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TripRequest>;
    if (
      Array.isArray(parsed.dates) &&
      typeof parsed.daily_start === 'string' &&
      typeof parsed.daily_end === 'string' &&
      typeof parsed.start_place_id === 'string'
    ) {
      return parsed as TripRequest;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPrivateBookmarks(): void {
  try {
    localStorage.removeItem(GROUPS_KEY);
    localStorage.removeItem(PLANS_KEY);
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(DRAFT_TRIP_PREFIX)) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {
    // ignore
  }
}

export function loadLocale(): Locale {
  try {
    const raw = localStorage.getItem(LOCALE_KEY);
    return raw === 'en' ? 'en' : 'vi';
  } catch {
    return 'vi';
  }
}

export function saveLocale(locale: Locale): void {
  try {
    localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    // ignore
  }
}

export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('en-US')} VND`;
}

export function formatCurrency(amount: number, locale: Locale = 'vi'): string {
  const num = Math.round(amount).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US');
  return `${num} ₫`;
}

export function formatShortGroupId(groupId: string): string {
  const clean = groupId.trim();
  if (clean.length <= 6) return clean.toUpperCase();
  return clean.slice(-4).toUpperCase();
}
