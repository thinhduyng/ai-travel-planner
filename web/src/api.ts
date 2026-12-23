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

// Place activity
export interface WantToGo {
  id: string;
  place_id: string;
}

export interface CheckIn {
  id: string;
  place_id: string;
}

export interface VisitMapPoint {
  place_id: string;
  name: string;
  lat: number;
  lon: number;
}

export interface PlaceReview {
  id: string;
  place_id: string;
  stars: number;
  text: string;
}

export const placeActivityPaths = {
  wantToGo: (placeId: string) => `/v1/me/want-to-go/${encodeURIComponent(placeId)}`,
  checkIn: (placeId: string) => `/v1/me/check-ins/${encodeURIComponent(placeId)}`,
  reviews: (placeId: string) => `/v1/places/${encodeURIComponent(placeId)}/reviews`,
};

export function listWantToGo(): Promise<{ want_to_go: WantToGo[] }> {
  return request<{ want_to_go: WantToGo[] }>('/v1/me/want-to-go');
}

export function addWantToGo(placeId: string): Promise<WantToGo> {
  return request<WantToGo>(placeActivityPaths.wantToGo(placeId), { method: 'POST' });
}

export function addCheckIn(placeId: string): Promise<CheckIn> {
  return request<CheckIn>(placeActivityPaths.checkIn(placeId), { method: 'POST' });
}

export function listCheckIns(): Promise<{ check_ins: CheckIn[] }> {
  return request<{ check_ins: CheckIn[] }>('/v1/me/check-ins');
}

export function listVisitMap(): Promise<{ points: VisitMapPoint[] }> {
  return request<{ points: VisitMapPoint[] }>('/v1/me/visit-map');
}

export function visitMapMarkers(response: { points: VisitMapPoint[] }): Array<{ id: string; lat: number; lon: number; title: string }> {
  return response.points
    .filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lon) && point.lat !== 0 && point.lon !== 0)
    .map((point) => ({ id: point.place_id, lat: point.lat, lon: point.lon, title: point.name }));
}

export function listPlaceReviews(placeId: string): Promise<{ reviews: PlaceReview[] }> {
  return request<{ reviews: PlaceReview[] }>(placeActivityPaths.reviews(placeId));
}

export function addPlaceReview(placeId: string, stars: number, text: string): Promise<PlaceReview> {
  return request<PlaceReview>(placeActivityPaths.reviews(placeId), {
    method: 'POST',
    body: JSON.stringify({ stars, text }),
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

export function savedPlanPath(groupId: string, planId: string): string {
  return `/v1/groups/${encodeURIComponent(groupId)}/plans/${encodeURIComponent(planId)}`;
}

export function getSavedPlan(groupId: string, planId: string): Promise<Plan> {
  return request<Plan>(savedPlanPath(groupId, planId));
}

export function updateSavedPlan(
  groupId: string,
  planId: string,
  version: number,
  stops: Stop[],
): Promise<Plan> {
  return request<Plan>(savedPlanPath(groupId, planId), {
    method: 'PUT',
    body: JSON.stringify({ version, stops }),
  });
}

// Problem reports
export function createProblemReport(input: {
  run_id: string;
  place_id?: string;
  category: import('./types').ProblemReportCategory;
  details: string;
}): Promise<import('./types').ProblemReport> {
  return request<import('./types').ProblemReport>('/v1/me/problem-reports', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listMyProblemReports(): Promise<{ reports: import('./types').ProblemReport[] }> {
  return request<{ reports: import('./types').ProblemReport[] }>('/v1/me/problem-reports');
}

export function listAdminProblemReports(): Promise<{ reports: import('./types').ProblemReport[] }> {
  return request<{ reports: import('./types').ProblemReport[] }>('/v1/admin/problem-reports');
}

// Posts & Feed
export function listFeed(): Promise<{ posts: import('./types').Post[] }> {
  return request<{ posts: import('./types').Post[] }>('/v1/feed');
}

export function listPendingPosts(): Promise<{ posts: import('./types').Post[] }> {
  return request<{ posts: import('./types').Post[] }>('/v1/admin/posts/pending');
}

export function createPost(kind: import('./types').PostKind, text: string): Promise<import('./types').Post> {
  return request<import('./types').Post>('/v1/posts', {
    method: 'POST',
    body: JSON.stringify({ kind, text }),
  });
}

export function approvePost(postId: string): Promise<void> {
  return request<void>(`/v1/admin/posts/${encodeURIComponent(postId)}/approve`, {
    method: 'POST',
  });
}

export function togglePostLike(postId: string): Promise<void> {
  return request<void>(`/v1/posts/${encodeURIComponent(postId)}/like`, {
    method: 'POST',
  });
}

export function listPostComments(postId: string): Promise<{ comments: import('./types').PostComment[] }> {
  return request<{ comments: import('./types').PostComment[] }>(
    `/v1/posts/${encodeURIComponent(postId)}/comments`,
  );
}

export function createPostComment(postId: string, text: string): Promise<import('./types').PostComment> {
  return request<import('./types').PostComment>(`/v1/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

// Companions
export function getCompanionOptIn(): Promise<{ opted_in: boolean }> {
  return request<{ opted_in: boolean }>('/v1/me/companion-opt-in');
}

export function setCompanionOptIn(optIn: boolean): Promise<void> {
  return request<void>('/v1/me/companion-opt-in', {
    method: 'POST',
    body: JSON.stringify({ opt_in: optIn }),
  });
}

export function listCompanions(): Promise<{ companions: import('./types').CompanionCandidate[] }> {
  return request<{ companions: import('./types').CompanionCandidate[] }>('/v1/companions');
}

export function blockCompanion(alias: string): Promise<void> {
  return request<void>(`/v1/companions/${encodeURIComponent(alias)}/block`, {
    method: 'POST',
  });
}

export function reportCompanion(
  alias: string,
  reason: string,
): Promise<import('./types').CompanionReport> {
  return request<import('./types').CompanionReport>(
    `/v1/companions/${encodeURIComponent(alias)}/report`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    },
  );
}

// C4 planning session telemetry
export function recordPlanningSession(
  payload: import('./types').PlanningSessionPayload,
): Promise<void> {
  return request<void>('/v1/telemetry/planning-session', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
