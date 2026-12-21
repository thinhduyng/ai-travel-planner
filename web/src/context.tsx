import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, getMe, getPlaceDetail, logout, searchPlaces } from './api';
import { clearPrivateBookmarks } from './storage';
import type { Place, PlaceDetailResponse, Profile } from './types';

interface AppContextValue {
  me: Profile | null;
  authLoading: boolean;
  setMe: (p: Profile | null) => void;
  refreshMe: () => Promise<Profile | null>;
  signOut: () => Promise<void>;
  handleUnauthorized: () => void;
  catalogPlaces: Place[];
  catalogMap: Record<string, Place>;
  catalogLoading: boolean;
  catalogError: string | null;
  refreshCatalog: () => Promise<void>;
  getPlaceDetailCached: (id: string) => Promise<PlaceDetailResponse>;
  placeDetails: Record<string, PlaceDetailResponse>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [catalogPlaces, setCatalogPlaces] = useState<Place[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [placeDetails, setPlaceDetails] = useState<Record<string, PlaceDetailResponse>>({});
  const detailPromisesRef = useRef<Record<string, Promise<PlaceDetailResponse>>>({});

  const handleUnauthorized = useCallback(() => {
    clearPrivateBookmarks();
    setMe(null);
  }, []);

  const refreshMe = useCallback(async (): Promise<Profile | null> => {
    setAuthLoading(true);
    try {
      const profile = await getMe();
      setMe(profile);
      return profile;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearPrivateBookmarks();
      }
      setMe(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logout();
    } catch {
      // Clear local state regardless of transient network failure
    }
    clearPrivateBookmarks();
    setMe(null);
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const res = await searchPlaces({});
      const sorted = [...(res.places ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      setCatalogPlaces(sorted);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Catalog unavailable');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const getPlaceDetailCached = useCallback(
    async (id: string): Promise<PlaceDetailResponse> => {
      if (placeDetails[id]) return placeDetails[id];
      if (!detailPromisesRef.current[id]) {
        detailPromisesRef.current[id] = getPlaceDetail(id)
          .then((res) => {
            setPlaceDetails((prev) => ({ ...prev, [id]: res }));
            return res;
          })
          .finally(() => {
            delete detailPromisesRef.current[id];
          });
      }
      return detailPromisesRef.current[id];
    },
    [placeDetails],
  );

  useEffect(() => {
    void refreshMe();
    void refreshCatalog();
  }, [refreshMe, refreshCatalog]);

  const catalogMap = useMemo(() => {
    const map: Record<string, Place> = {};
    for (const p of catalogPlaces) {
      map[p.id] = p;
    }
    return map;
  }, [catalogPlaces]);

  return (
    <AppContext.Provider
      value={{
        me,
        authLoading,
        setMe,
        refreshMe,
        signOut,
        handleUnauthorized,
        catalogPlaces,
        catalogMap,
        catalogLoading,
        catalogError,
        refreshCatalog,
        getPlaceDetailCached,
        placeDetails,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
