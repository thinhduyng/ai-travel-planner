import { useEffect, useState } from 'react';
import { ApiError, getMe, logout } from './api';
import { AuthView } from './components/AuthView';
import { GroupsView } from './components/GroupsView';
import { InviteView } from './components/InviteView';
import { PlacesView } from './components/PlacesView';
import { PlannerView } from './components/PlannerView';
import { PlanView } from './components/PlanView';
import { clearPrivateBookmarks } from './storage';
import type { Profile } from './types';

function parseRoute(pathname: string) {
  const clean = pathname.replace(/\/+$/, '') || '/';

  const placeMatch = /^\/places\/([^/]+)$/.exec(clean);
  if (placeMatch) return { page: 'places' as const, placeId: decodeURIComponent(placeMatch[1]) };
  if (clean === '/' || clean === '/places') return { page: 'places' as const, placeId: null };

  const inviteMatch = /^\/invite\/([^/]+)$/.exec(clean);
  if (inviteMatch) return { page: 'invite' as const, token: decodeURIComponent(inviteMatch[1]) };

  const planMatch = /^\/groups\/([^/]+)\/plans\/([^/]+)$/.exec(clean);
  if (planMatch) {
    return {
      page: 'plan' as const,
      groupId: decodeURIComponent(planMatch[1]),
      planId: decodeURIComponent(planMatch[2]),
    };
  }

  const plannerMatch = /^\/groups\/([^/]+)\/plan$/.exec(clean);
  if (plannerMatch) {
    return { page: 'planner' as const, groupId: decodeURIComponent(plannerMatch[1]) };
  }

  const groupMatch = /^\/groups\/([^/]+)$/.exec(clean);
  if (groupMatch) return { page: 'groups' as const, groupId: decodeURIComponent(groupMatch[1]) };
  if (clean === '/groups') return { page: 'groups' as const, groupId: null };

  if (clean === '/login' || clean === '/profile') return { page: 'auth' as const };
  return { page: 'places' as const, placeId: null };
}

export function App() {
  const [path, setPath] = useState(() => window.location.pathname);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    let active = true;
    getMe()
      .then((me) => {
        if (active) setProfile(me);
      })
      .catch((err) => {
        if (active && err instanceof ApiError && err.status === 401) {
          setProfile(null);
        }
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  function navigate(nextPath: string) {
    if (nextPath !== window.location.pathname) {
      window.history.pushState({}, '', nextPath);
    }
    setPath(nextPath);
  }

  function handleUnauthorized() {
    clearPrivateBookmarks();
    setProfile(null);
    navigate('/login');
  }

  async function handleLogout() {
    try {
      await logout();
    } catch {
      // clear local state regardless
    }
    clearPrivateBookmarks();
    setProfile(null);
    navigate('/login');
  }

  const route = parseRoute(path);

  return (
    <div className="shell">
      <header className="topbar">
        <a
          className="brand"
          href="/places"
          onClick={(e) => {
            e.preventDefault();
            navigate('/places');
          }}
        >
          AI Travel Planner · HCMC
        </a>
        <nav className="nav" aria-label="Main navigation">
          <button
            type="button"
            className={`link-btn ${route.page === 'places' ? 'active' : ''}`}
            onClick={() => navigate('/places')}
          >
            Places
          </button>
          <button
            type="button"
            className={`link-btn ${route.page === 'groups' || route.page === 'planner' || route.page === 'plan' ? 'active' : ''}`}
            onClick={() => navigate('/groups')}
          >
            Groups
          </button>
          {profile ? (
            <>
              <button
                type="button"
                className={`link-btn ${route.page === 'auth' ? 'active' : ''}`}
                onClick={() => navigate('/profile')}
              >
                Profile ({profile.id})
              </button>
              <button type="button" className="btn-secondary" onClick={handleLogout}>
                Sign out
              </button>
            </>
          ) : (
            <button type="button" className="btn-primary" onClick={() => navigate('/login')}>
              Sign in
            </button>
          )}
        </nav>
      </header>

      <main className="main">
        {!authChecked ? (
          <p className="muted">Checking session...</p>
        ) : route.page === 'places' ? (
          <PlacesView selectedPlaceId={route.placeId} onNavigate={navigate} />
        ) : route.page === 'groups' ? (
          <GroupsView
            profile={profile}
            selectedGroupId={route.groupId}
            onNavigate={navigate}
            onUnauthorized={handleUnauthorized}
          />
        ) : route.page === 'planner' ? (
          <PlannerView
            groupId={route.groupId}
            profile={profile}
            onNavigate={navigate}
            onUnauthorized={handleUnauthorized}
          />
        ) : route.page === 'plan' ? (
          <PlanView
            groupId={route.groupId}
            planId={route.planId}
            profile={profile}
            onNavigate={navigate}
            onUnauthorized={handleUnauthorized}
          />
        ) : route.page === 'invite' ? (
          <InviteView
            token={route.token}
            profile={profile}
            onNavigate={navigate}
            onUnauthorized={handleUnauthorized}
          />
        ) : (
          <AuthView
            profile={profile}
            onAuthChange={setProfile}
            onSuccessRedirect={() => navigate('/groups')}
          />
        )}
      </main>

      <footer className="footer">
        Place coordinates &amp; map data ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>{' '}
        contributors · Images &amp; cultural references via{' '}
        <a href="https://commons.wikimedia.org/" target="_blank" rel="noreferrer">
          Wikimedia
        </a>{' '}
        · Weather forecasts powered by{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>{' '}
        (CC BY 4.0).
      </footer>
    </div>
  );
}
