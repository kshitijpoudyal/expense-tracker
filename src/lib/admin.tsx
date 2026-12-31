import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/** Null while it is still being looked up. */
const AdminContext = createContext<boolean | null>(null);

/**
 * Whether you may open the admin panel. This only decides what is shown: the database itself refuses the log
 * to anyone who is not in its `admins` table.
 */
export function AdminProvider({ children }: { children: ReactNode }) {
  const { enabled, session } = useAuth();
  const userId = session?.user.id ?? null;
  // Tagged with whose answer it is, so it never carries over to the next person who signs in.
  const [answer, setAnswer] = useState<{ userId: string; admin: boolean } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    supabase!.rpc('is_admin').then(({ data }) => {
      if (!cancelled) setAnswer({ userId, admin: data === true });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Without a backend the panel shows sample lines.
  const admin = !enabled ? true : !userId ? false : answer?.userId === userId ? answer.admin : null;
  return <AdminContext value={admin}>{children}</AdminContext>;
}

export const useAdmin = () => use(AdminContext);
