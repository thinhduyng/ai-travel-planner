import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';

export interface RouteLocation {
  pathname: string;
  search: string;
}

interface RouterContextValue {
  location: RouteLocation;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
  back: (fallback?: string) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function readLocation(): RouteLocation {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  };
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState<RouteLocation>(readLocation);

  useEffect(() => {
    const onPop = () => setLocation(readLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string, opts?: { replace?: boolean }) => {
    const url = new URL(to, window.location.origin);
    const nextPath = url.pathname + url.search + url.hash;
    if (opts?.replace) {
      window.history.replaceState(null, '', nextPath);
    } else {
      window.history.pushState(null, '', nextPath);
    }
    setLocation({ pathname: url.pathname, search: url.search });
    if (!url.hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const back = useCallback(
    (fallback = '/') => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        navigate(fallback, { replace: true });
      }
    },
    [navigate],
  );

  return (
    <RouterContext.Provider value={{ location, navigate, back }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside RouterProvider');
  return ctx;
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
  replace?: boolean;
}

export function Link({ to, replace, onClick, children, ...rest }: LinkProps) {
  const { navigate } = useRouter();
  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (onClick) onClick(e);
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.altKey ||
      e.ctrlKey ||
      e.shiftKey ||
      rest.target === '_blank'
    ) {
      return;
    }
    if (to.startsWith('http://') || to.startsWith('https://') || to.startsWith('#')) {
      return;
    }
    e.preventDefault();
    navigate(to, { replace });
  };

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}

export type MatchedRoute =
  | { name: 'home' }
  | { name: 'explore' }
  | { name: 'place_detail'; placeId: string }
  | { name: 'account' }
  | { name: 'signin' }
  | { name: 'join' }
  | { name: 'groups_index' }
  | { name: 'group'; groupId: string }
  | { name: 'trip_setup'; groupId: string }
  | { name: 'draft'; draftId: string }
  | { name: 'saved_plan'; groupId: string; planId: string }
  | { name: 'not_found' };

export function matchRoute(pathname: string): MatchedRoute {
  const clean = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  if (clean === '/' || clean === '') return { name: 'home' };
  if (clean === '/explore') return { name: 'explore' };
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

  const groupMatch = clean.match(/^\/groups\/([^/]+)$/);
  if (groupMatch) return { name: 'group', groupId: decodeURIComponent(groupMatch[1]) };

  const draftMatch = clean.match(/^\/drafts\/([^/]+)$/);
  if (draftMatch) return { name: 'draft', draftId: decodeURIComponent(draftMatch[1]) };

  return { name: 'not_found' };
}
