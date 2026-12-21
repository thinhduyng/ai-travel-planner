export type MatchedRoute =
  | { name: 'home' }
  | { name: 'explore' }
  | { name: 'feed' }
  | { name: 'companions' }
  | { name: 'reports' }
  | { name: 'place_detail'; placeId: string }
  | { name: 'account' }
  | { name: 'signin' }
  | { name: 'join' }
  | { name: 'groups_index' }
  | { name: 'group'; groupId: string }
  | { name: 'trip_setup'; groupId: string }
  | { name: 'draft'; draftId: string; groupId?: string }
  | { name: 'saved_plan'; groupId: string; planId: string }
  | { name: 'not_found' };

export function matchRoute(pathname: string): MatchedRoute {
  const clean = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  if (clean === '/' || clean === '') return { name: 'home' };
  if (clean === '/explore') return { name: 'explore' };
  if (clean === '/feed') return { name: 'feed' };
  if (clean === '/companions') return { name: 'companions' };
  if (clean === '/reports') return { name: 'reports' };
  if (clean === '/account') return { name: 'account' };
  if (clean === '/signin') return { name: 'signin' };
  if (clean === '/join') return { name: 'join' };
  if (clean === '/groups') return { name: 'groups_index' };

  const placeMatch = clean.match(/^\/places\/([^/]+)$/);
  if (placeMatch) return { name: 'place_detail', placeId: decodeURIComponent(placeMatch[1]) };

  const tripMatch = clean.match(/^\/groups\/([^/]+)\/new$/);
  if (tripMatch) return { name: 'trip_setup', groupId: decodeURIComponent(tripMatch[1]) };

  const planMatch = clean.match(/^\/groups\/([^/]+)\/plans\/([^/]+)$/);
  if (planMatch) {
    return {
      name: 'saved_plan',
      groupId: decodeURIComponent(planMatch[1]),
      planId: decodeURIComponent(planMatch[2]),
    };
  }

  const groupDraftMatch = clean.match(/^\/groups\/([^/]+)\/drafts\/([^/]+)$/);
  if (groupDraftMatch) {
    return {
      name: 'draft',
      groupId: decodeURIComponent(groupDraftMatch[1]),
      draftId: decodeURIComponent(groupDraftMatch[2]),
    };
  }

  const groupMatch = clean.match(/^\/groups\/([^/]+)$/);
  if (groupMatch) return { name: 'group', groupId: decodeURIComponent(groupMatch[1]) };

  const draftMatch = clean.match(/^\/drafts\/([^/]+)$/);
  if (draftMatch) return { name: 'draft', draftId: decodeURIComponent(draftMatch[1]) };

  return { name: 'not_found' };
}
