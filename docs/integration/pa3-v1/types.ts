// pa3-integration-v1: implemented wire DTOs, not a generated API client.
export type DraftState = 'candidates_pending' | 'schedule_pending' | 'review' | 'saved';
export interface Selection { member_id: string; item_id: string; quantity: number }
export interface Stop { place_id: string; start: string; end: string; selections: Selection[] }
export interface Violation { rule: string; stop_index: number; member_id?: string }
// Before the first schedule update, Go's zero-value result contains null collections.
export interface ValidationResult { member_vnd: Record<string, number> | null; total_vnd: number; violations: Violation[] | null }
export interface Draft {
  id: string; group_id: string; owner_id: string; state: DraftState; version: number;
  candidates: string[]; pinned: string[]; removed: string[]; stops: Stop[] | null; result: ValidationResult;
  warning?: string;
}
export interface Plan { id: string; draft_id: string; group_id: string; version: number; stops: Stop[]; result: ValidationResult }
export interface GroupMember { member_id: string; cap_vnd: number | null }
export interface Group { id: string; total_cap_vnd: number; members: GroupMember[] }
export interface GroupCapRequest { total_cap_vnd: number }
export interface PersonalCapRequest { cap_vnd: number }
export interface Invitation { token: string; expires_at: string; redeem_path: string }
export interface JoinResponse { group_id: string }
export interface LoginRequest { id: string; password: string }
export interface CreateDraftRequest { candidate_place_ids: string[] }
export interface ConfirmCandidatesRequest { version: number; pinned_place_ids: string[]; removed_place_ids: string[] }
export interface UpdateScheduleRequest { version: number; stops: Stop[] }
export interface SaveRequest { version: number }
export interface APIError { error: { code: string; message: string; details: Violation[] } }
export interface Profile { id: string; interests: string[] }
export interface UpdateProfileRequest { interests: string[] }
export interface TripRequest {
  dates: string[]; daily_start: string; daily_end: string; start_place_id: string;
}
export interface AgentCandidatesRequest { trip: TripRequest }
export interface AgentScheduleRequest { version: number; trip: TripRequest }
