import type { CSSProperties } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudRain,
  Coffee,
  Compass,
  Copy,
  ExternalLink,
  Home,
  Landmark,
  LayoutGrid,
  Link2,
  List,
  Lock,
  Map,
  MapPin,
  Minus,
  Navigation,
  Pin,
  Plus,
  Route,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Soup,
  Ticket,
  Trash2,
  Trees,
  User,
  Users,
  Utensils,
  X,
} from 'lucide-react';

interface IconProps {
  size?: number;
  style?: CSSProperties;
  ariaLabel?: string;
}

function wrap(
  Comp: typeof MapPin,
  { size = 20, style, ariaLabel }: IconProps,
) {
  return (
    <Comp
      size={size}
      strokeWidth={1.85}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      style={{ flex: 'none', ...style }}
    />
  );
}

export const IconHome = (p: IconProps) => wrap(Home, p);
export const IconGrid = (p: IconProps) => wrap(LayoutGrid, p);
export const IconMapPin = (p: IconProps) => wrap(MapPin, p);
export const IconCompass = (p: IconProps) => wrap(Compass, p);
export const IconUsers = (p: IconProps) => wrap(Users, p);
export const IconUser = (p: IconProps) => wrap(User, p);
export const IconChevronRight = (p: IconProps) => wrap(ChevronRight, p);
export const IconChevronLeft = (p: IconProps) => wrap(ChevronLeft, p);
export const IconChevronDown = (p: IconProps) => wrap(ChevronDown, p);
export const IconClose = (p: IconProps) => wrap(X, p);
export const IconFilter = (p: IconProps) => wrap(SlidersHorizontal, p);
export const IconMap = (p: IconProps) => wrap(Map, p);
export const IconList = (p: IconProps) => wrap(List, p);
export const IconTicket = (p: IconProps) => wrap(Ticket, p);
export const IconLock = (p: IconProps) => wrap(Lock, p);
export const IconLink = (p: IconProps) => wrap(Link2, p);
export const IconWarning = (p: IconProps) => wrap(AlertTriangle, p);
export const IconRain = (p: IconProps) => wrap(CloudRain, p);
export const IconPin = (p: IconProps) => wrap(Pin, p);
export const IconRoute = (p: IconProps) => wrap(Route, p);
export const IconCheckCircle = (p: IconProps) => wrap(CheckCircle2, p);
export const IconCheck = (p: IconProps) => wrap(Check, p);
export const IconClock = (p: IconProps) => wrap(Clock, p);
export const IconBuilding = (p: IconProps) => wrap(Building2, p);
export const IconSearch = (p: IconProps) => wrap(Search, p);
export const IconCopy = (p: IconProps) => wrap(Copy, p);
export const IconExternalLink = (p: IconProps) => wrap(ExternalLink, p);
export const IconCalendar = (p: IconProps) => wrap(Calendar, p);
export const IconArrowUp = (p: IconProps) => wrap(ArrowUp, p);
export const IconArrowDown = (p: IconProps) => wrap(ArrowDown, p);
export const IconTrash = (p: IconProps) => wrap(Trash2, p);
export const IconPlus = (p: IconProps) => wrap(Plus, p);
export const IconMinus = (p: IconProps) => wrap(Minus, p);
export const IconNavigation = (p: IconProps) => wrap(Navigation, p);

export function CategoryIcon({ category, size = 18 }: { category: string; size?: number }) {
  switch (category) {
    case 'street_food':
      return wrap(Soup, { size });
    case 'cafe':
      return wrap(Coffee, { size });
    case 'museum':
    case 'art_culture':
      return wrap(Landmark, { size });
    case 'market':
    case 'shopping_mall':
      return wrap(ShoppingBag, { size });
    case 'religious_site':
      return wrap(Building2, { size });
    case 'park_nature':
      return wrap(Trees, { size });
    case 'restaurant':
      return wrap(Utensils, { size });
    case 'nightlife':
    case 'entertainment':
      return wrap(Sparkles, { size });
    case 'landmark':
    default:
      return wrap(Landmark, { size });
  }
}
