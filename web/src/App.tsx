import { AppShell } from './components/Layout';
import { AppProvider } from './context';
import { I18nProvider, useI18n } from './i18n';
import { Link, matchRoute, RouterProvider, useRouter } from './router';
import { AccountScreen } from './screens/AccountScreen';
import { DraftScreen } from './screens/DraftScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { GroupScreen } from './screens/GroupScreen';
import { HomeScreen } from './screens/HomeScreen';
import { JoinScreen } from './screens/JoinScreen';
import { PlaceDetailScreen } from './screens/PlaceDetailScreen';
import { SavedPlanScreen } from './screens/SavedPlanScreen';
import { TripSetupScreen } from './screens/TripSetupScreen';

function AppRoutes() {
  const { location } = useRouter();
  const { t } = useI18n();
  const matched = matchRoute(location.pathname);

  switch (matched.name) {
    case 'home':
      return <HomeScreen />;
    case 'explore':
      return <ExploreScreen />;
    case 'place_detail':
      return <PlaceDetailScreen placeId={matched.placeId} />;
    case 'account':
      return <AccountScreen />;
    case 'signin':
      return <AccountScreen standaloneSignIn />;
    case 'join':
      return <JoinScreen />;
    case 'groups_index':
      return <GroupScreen />;
    case 'group':
      return <GroupScreen groupId={matched.groupId} />;
    case 'trip_setup':
      return <TripSetupScreen groupId={matched.groupId} />;
    case 'draft':
      return <DraftScreen draftId={matched.draftId} groupId={matched.groupId} />;
    case 'saved_plan':
      return <SavedPlanScreen groupId={matched.groupId} planId={matched.planId} />;
    case 'not_found':
    default:
      return (
        <AppShell activeTab="home">
          <div className="page-narrow" style={{ padding: '40px 20px' }}>
            <h1 className="h1">{t.errNotFound}</h1>
            <div style={{ marginTop: 20 }}>
              <Link to="/" className="btn-primary">
                {t.backHome}
              </Link>
            </div>
          </div>
        </AppShell>
      );
  }
}

export function App() {
  return (
    <I18nProvider>
      <RouterProvider>
        <AppProvider>
          <AppRoutes />
        </AppProvider>
      </RouterProvider>
    </I18nProvider>
  );
}
