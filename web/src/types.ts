// Mirrors docs/integration/pa3-v1/types.ts plus public catalog place/menu shapes.

export type DraftState = 'candidates_pending' | 'schedule_pending' | 'review' | 'saved';

export interface Selection {
  member_id: string;
  item_id: string;
  quantity: number;
}

export interface Stop {
  place_id: string;
  start: string;
  end: string;
  selections: Selection[];
}

export interface Violation {
  rule: string;
  stop_index: number;
  member_id?: string;
}

export interface ValidationResult {
  member_vnd: Record<string, number> | null;
  total_vnd: number;
  violations: Violation[] | null;
}

export interface Draft {
  id: string;
  group_id: string;
  owner_id: string;
  state: DraftState;
  version: number;
  candidates: string[];
  pinned: string[];
  removed: string[];
  stops: Stop[] | null;
  result: ValidationResult;
  warning?: string;
  run_id?: string;
}

export interface Plan {
  id: string;
  draft_id: string;
  group_id: string;
  version: number;
  stops: Stop[];
  result: ValidationResult;
  run_id?: string;
}

export interface GroupMember {
  member_id: string;
  cap_vnd: number | null;
}

export interface Group {
  id: string;
  total_cap_vnd: number;
  members: GroupMember[];
}

export interface Invitation {
  token: string;
  expires_at: string;
  redeem_path: string;
}

export interface JoinResponse {
  group_id: string;
}

export type AccountRole = 'member' | 'business' | 'admin';

export interface Profile {
  id: string;
  role?: AccountRole;
  interests: string[];
}

export interface TripRequest {
  dates: string[];
  daily_start: string;
  daily_end: string;
  start_place_id: string;
}

export interface APIErrorPayload {
  error: {
    code: string;
    message: string;
    details: Violation[];
  };
}

export interface PlaceSource {
  url: string;
  covers: string[];
}

export interface Place {
  id: string;
  name: string;
  name_en: string | null;
  category: string;
  category_vi: string;
  district: string;
  address: string;
  lat: number;
  lon: number;
  coord_precision: string;
  description: string;
  indoor_outdoor: string;
  ticket_price_vnd: number | null;
  price_level: number;
  typical_duration_min: number;
  opening_hours: Record<string, [string, string][]>;
  opening_hours_note: string | null;
  interests: string[];
  photos?: string[];
  sources: PlaceSource[];
}

export type ProblemReportCategory =
  | 'closed'
  | 'wrong_price'
  | 'too_far'
  | 'not_a_good_fit'
  | 'agent_error'
  | 'invalid_schedule'
  | 'wrong_place'
  | 'other';

export interface ProblemReport {
  id: string;
  run_id: string;
  place_id?: string;
  category: ProblemReportCategory;
  details: string;
}

export type PostKind = 'moment' | 'promotion';

export interface Post {
  id: string;
  kind: PostKind;
  text: string;
  status: string;
  like_count?: number;
  comment_count?: number;
  liked_by_me?: boolean;
}

export interface PostComment {
  id: string;
  post_id: string;
  text: string;
}

export interface CompanionCandidate {
  alias: string;
  shared_interests: number;
  match_score: number;
  match_reason?: string;
}

export interface CompanionReport {
  id: string;
  target_alias: string;
  reason: string;
}

export interface PlanningSessionPayload {
  event: 'request_opened' | 'plan_saved';
  session_id: string;
  run_id?: string;
  mode: 'agent' | 'manual';
  request_id?: string;
  duration_ms?: number;
  edits_before_save?: number;
  violations_blocked?: number;
}

export interface MenuItem {
  item_id: string;
  place_id: string;
  name: string;
  kind: string;
  price_vnd: number | null;
}

export interface PlaceDetailResponse {
  place: Place;
  menu: MenuItem[];
}

export interface PlacesSearchResponse {
  places: Place[];
}
