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
}

export interface Plan {
  id: string;
  draft_id: string;
  group_id: string;
  version: number;
  stops: Stop[];
  result: ValidationResult;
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

export interface Profile {
  id: string;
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
  sources: PlaceSource[];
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
