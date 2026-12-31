import { useIsFocused } from 'expo-router';

import { Admin } from '@/components/desktop/admin';
import { Budget } from '@/components/desktop/budget';
import { Categories } from '@/components/desktop/categories';
import { Home } from '@/components/desktop/home';
import { NetWorth } from '@/components/desktop/net-worth';
import { Recurring } from '@/components/desktop/recurring';
import { Rules } from '@/components/desktop/rules';
import { Settings } from '@/components/desktop/settings';
import { Spending } from '@/components/desktop/spending';
import { Transactions } from '@/components/desktop/transactions';

import type { DesktopPage } from './index';

export { DesktopShell } from '@/components/desktop/shell';

const PAGES: Record<DesktopPage, () => React.ReactNode> = {
  home: Home,
  transactions: Transactions,
  spending: Spending,
  recurring: Recurring,
  budget: Budget,
  'net-worth': NetWorth,
  categories: Categories,
  rules: Rules,
  settings: Settings,
  admin: Admin,
};

/**
 * The desktop version of a route. Every visit from the rail adds to the browser's history, so Back works,
 * and only the screen you are on is kept on the page.
 */
export function DesktopScreen({ page }: { page: DesktopPage }) {
  const focused = useIsFocused();
  const Screen = PAGES[page];
  return focused ? <Screen /> : null;
}
