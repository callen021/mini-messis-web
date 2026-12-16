import { type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { cn } from '@/lib/cn';
import { hapticTick } from '@/lib/haptics';
import { GearIcon } from './icons';

export interface TabItem {
  to: string;
  label: string;
  icon: ReactNode;
  /** Other path prefixes that belong to this tab and keep it highlighted (D136). */
  also?: readonly string[];
}

export type TabbarPosition = 'top' | 'bottom';

export interface TabbarProps {
  tabs: readonly TabItem[];
  /** Route for the gear button. Omit to hide it. */
  gearTo?: string | null;
  /** Bottom (default, matches the skills prototype) or top (where the legacy app had it). */
  position?: TabbarPosition;
}

/** The path a page says it was opened from (router state `from`), without its query. */
function originOf(state: unknown): string | null {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/') ? (from.split(/[?#]/)[0] ?? null) : null;
}

/** Fixed tab bar with a trailing Settings gear. Taps give a haptic tick where supported. */
export function Tabbar({ tabs, gearTo = '/settings', position = 'bottom' }: TabbarProps) {
  const { pathname, state } = useLocation();
  // A game page opened from another tab keeps that tab lit (D145): its back button returns there.
  const from = pathname.startsWith('/games/') ? originOf(state) : null;
  const at = from ?? pathname;
  const within = (base: string) => at === base || at.startsWith(`${base}/`);
  const under = (t: TabItem) => (from !== null && within(t.to)) || !!t.also?.some(within);
  return (
    <nav className={cn('tabbar', position === 'top' && 'top')} aria-label="Main">
      <div className="tabs">
        {tabs.map((t) =>
          under(t) ? (
            // NavLink only knows its own path; a page that belongs to the tab marks it current here
            <Link key={t.to} to={t.to} className="tab active" aria-current="page" onClick={hapticTick}>
              {t.icon}
              <span>{t.label}</span>
            </Link>
          ) : from !== null ? (
            // somewhere else is lit: NavLink would light this tab for its own path
            <Link key={t.to} to={t.to} className="tab" onClick={hapticTick}>
              {t.icon}
              <span>{t.label}</span>
            </Link>
          ) : (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) => cn('tab', isActive && 'active')}
              onClick={hapticTick}
            >
              {t.icon}
              <span>{t.label}</span>
            </NavLink>
          ),
        )}
      </div>
      {gearTo && (
        <NavLink
          to={gearTo}
          className={({ isActive }) => cn('gear', (from !== null ? within(gearTo) : isActive) && 'active')}
          aria-label="Settings"
          title="Settings"
          onClick={hapticTick}
        >
          <GearIcon />
        </NavLink>
      )}
    </nav>
  );
}
