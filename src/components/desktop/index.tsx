import type { ReactNode } from 'react';

export type DesktopPage = 'home' | 'transactions' | 'spending' | 'recurring' | 'budget' | 'net-worth' | 'categories' | 'rules' | 'settings' | 'admin';

// The desktop layout is for the web only, so phone builds carry none of it. The real one is in index.web.tsx.

export function DesktopShell({ children }: { on: boolean; children: ReactNode }) {
  return children;
}

export function DesktopScreen(_: { page: DesktopPage }): ReactNode {
  return null;
}
