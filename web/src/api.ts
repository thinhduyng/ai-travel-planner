import type {
  APIErrorPayload,
  Draft,
  Group,
  Invitation,
  JoinResponse,
  PlaceDetailResponse,
  PlacesSearchResponse,
  Plan,
  Profile,
  Stop,
  TripRequest,
  Violation,
} from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Violation[];
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Violation[] = [],
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  const secs = Number(trimmed);
  if (Number.isFinite(secs) && secs > 0) {
    return Math.ceil(secs);
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const diff = Math.ceil((dateMs - Date.now()) / 1000);
    return diff > 0 ? diff : undefined;
  }
  return undefined;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const resp = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers,
  });

  if (resp.status === 204) {
    return undefined as T;
  }

  const text = await resp.text();
  let parsed: unknown = null;
  if (text.trim().length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!resp.ok) {
    const errBody = parsed as Partial<APIErrorPayload> | null;
    const code = errBody?.error?.code ?? `http_${resp.status}`;
    const message = errBody?.error?.message ?? (text.trim() || `Request failed (${resp.status})`);
    const details = Array.isArray(errBody?.error?.details) ? errBody.error.details : [];
    const retryAfterSeconds = parseRetryAfter(resp.headers.get('Retry-After'));
    throw new ApiError(resp.status, code, message, details, retryAfterSeconds);
  }

  return parsed as T;
}

// Auth & profile
export async function login(id: string, password: string): Promise<void> {
  await request<void>('/v1/sessions', {
    method: 'POST',
    body: JSON.stringify({ id, password }),
  });
}

export async function logout(): Promise<void> {
  await request<void>('/v1/sessions/logout', { method: 'POST' });
}

export function getMe(): Promise<Profile> {
  return request<Profile>('/v1/me');
}

export function updateProfile(interests: string[]): Promise<Profile> {
  return request<Profile>('/v1/me/profile', {
    method: 'PUT',
    body: JSON.stringify({ interests }),
  });
}

// Public place catalog
export interface PlaceFilters {
  category?: string;
  district?: string;
  price_level?: string;
  weekday?: string;
  time?: string;
}

export function searchPlaces(filters: PlaceFilters): Promise<PlacesSearchResponse> {
  const params = new URLSearchParams();
  if (filters.category) params.set('category', filters.category);
  if (filters.district) params.set('district', filters.district);
  if (filters.price_level) params.set('price_level', filters.price_level);
  if (filters.weekday && filters.time) {
    params.set('weekday', filters.weekday);
    params.set('time', filters.time);
  }
  const qs = params.toString();
  return request<PlacesSearchResponse>(`/v1/places${qs ? `?${qs}` : ''}`);
}

export function getPlaceDetail(id: string): Promise<PlaceDetailResponse> {
  return request<PlaceDetailResponse>(`/v1/places/${encodeURIComponent(id)}`);
}

// Groups & invitations
export function listGroups(): Promise<{ groups: Group[] }> {
  return request<{ groups: Group[] }>('/v1/groups');
}

export function createGroup(totalCapVnd: number): Promise<Group> {
  return request<Group>('/v1/groups', {
    method: 'POST',
    body: JSON.stringify({ total_cap_vnd: totalCapVnd }),
  });
}

export function getGroup(groupId: string): Promise<Group> {
  return request<Group>(`/v1/groups/${encodeURIComponent(groupId)}`);
}

export function updateGroupCap(groupId: string, totalCapVnd: number): Promise<void> {
  return request<void>(`/v1/groups/${encodeURIComponent(groupId)}/cap`, {
    method: 'PUT',
    body: JSON.stringify({ total_cap_vnd: totalCapVnd }),
  });
}

export function updatePersonalCap(groupId: string, memberId: string, capVnd: number): Promise<void> {
  return request<void>(
    `/v1/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberId)}/cap`,
    {
      method: 'PUT',
      body: JSON.stringify({ cap_vnd: capVnd }),
    },
  );
}

export function createInvite(groupId: string): Promise<Invitation> {
  return request<Invitation>(`/v1/groups/${encodeURIComponent(groupId)}/invites`, {
    method: 'POST',
  });
}

export function joinInvite(token: string): Promise<JoinResponse> {
  return request<JoinResponse>(`/v1/group-invites/${encodeURIComponent(token)}/join`, {
    method: 'POST',
  });
}

// Agent & Draft lifecycle
export function generateAgentCandidates(groupId: string, trip: TripRequest): Promise<Draft> {
  return request<Draft>(`/v1/groups/${encodeURIComponent(groupId)}/agent/candidates`, {
    method: 'POST',
    body: JSON.stringify({ trip }),
  });
}

export function createManualDraft(groupId: string, candidatePlaceIds: string[]): Promise<Draft> {
  return request<Draft>(`/v1/groups/${encodeURIComponent(groupId)}/drafts`, {
    method: 'POST',
    body: JSON.stringify({ candidate_place_ids: candidatePlaceIds }),
  });
}

export function listGroupDrafts(groupId: string): Promise<{ drafts: Draft[] }> {
  return request<{ drafts: Draft[] }>(`/v1/groups/${encodeURIComponent(groupId)}/drafts`);
}

export function getDraft(draftId: string): Promise<Draft> {
  return request<Draft>(`/v1/drafts/${encodeURIComponent(draftId)}`);
}

export function confirmCandidates(
  draftId: string,
  version: number,
  pinnedPlaceIds: string[],
  removedPlaceIds: string[],
): Promise<Draft> {
  return request<Draft>(`/v1/drafts/${encodeURIComponent(draftId)}/candidates/confirm`, {
    method: 'POST',
    body: JSON.stringify({
      version,
      pinned_place_ids: pinnedPlaceIds,
      removed_place_ids: removedPlaceIds,
    }),
  });
}

export function generateAgentSchedule(
  draftId: string,
  version: number,
  trip: TripRequest,
): Promise<Draft> {
  return request<Draft>(`/v1/drafts/${encodeURIComponent(draftId)}/agent/schedule`, {
    method: 'POST',
    body: JSON.stringify({ version, trip }),
  });
}

export function updateDraftSchedule(
  draftId: string,
  version: number,
  stops: Stop[],
): Promise<Draft> {
  return request<Draft>(`/v1/drafts/${encodeURIComponent(draftId)}/schedule`, {
    method: 'PUT',
    body: JSON.stringify({ version, stops }),
  });
}

export function saveDraft(draftId: string, version: number): Promise<Plan> {
  return request<Plan>(`/v1/drafts/${encodeURIComponent(draftId)}/save`, {
    method: 'POST',
    body: JSON.stringify({ version }),
  });
}

export function listGroupPlans(groupId: string): Promise<{ plans: Plan[] }> {
  return request<{ plans: Plan[] }>(`/v1/groups/${encodeURIComponent(groupId)}/plans`);
}

export function getSavedPlan(groupId: string, planId: string): Promise<Plan> {
  return request<Plan>(
    `/v1/groups/${encodeURIComponent(groupId)}/plans/${encodeURIComponent(planId)}`,
  );
}
