export type PlanningMode = 'ai' | 'manual';
export type CandidateConfirmationAction = 'schedule' | 'edit' | 'stay';

export function candidateConfirmationAction(
  mode: PlanningMode,
  hasValidTrip: boolean,
): CandidateConfirmationAction {
  if (mode === 'manual') return 'edit';
  return hasValidTrip ? 'schedule' : 'stay';
}
