import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';

import { useAuth } from '@/lib/auth';
import { sendLog } from '@/lib/log';
import { supabase } from '@/lib/supabase';

const RETRIES = [2000, 10_000, 30_000];

/** Null while it is still being looked up. */
const AdminContext = createContext<boolean | null>(null);

/**
 * Whether you may open the admin panel. This only decides what is shown: the database itself refuses the log
 * to anyone who is not in its `admins` table.
 */
export function AdminProvider({ children }: { children: ReactNode }) {
  const { enabled, session } = useAuth();
  const userId = session?.user.id ?? null;
  const token = useRef('');
  useEffect(() => {
    token.current = session?.access_token ?? '';
  }, [session]);
  // Tagged with whose answer it is, so it never carries over to the next person who signs in.
  const [answer, setAnswer] = useState<{ userId: string; admin: boolean } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async (tries: number) => {
      const { data, error } = await supabase!.rpc('is_admin');
      if (cancelled) return;
      if (!error) return setAnswer({ userId, admin: data === true });
      // A failed check is not a no: ask again, a little later each time, before giving up.
      if (tries < RETRIES.length) {
        timer = setTimeout(() => ask(tries + 1), RETRIES[tries]);
        return;
      }
      setAnswer({ userId, admin: false });
      sendLog({ level: 'error', source: 'app', event: 'app.admin_check_failed', message: `Could not check who is an admin: ${error.message}`, detail: { code: error.code } });
    };
    ask(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId]);

  // Says when each person was last here, for the admin panel's list of users.
  useEffect(() => {
    if (userId) sendLog({ level: 'info', source: 'app', event: 'app.opened', message: 'Opened the app' }, token.current);
  }, [userId]);

  // Without a backend the panel shows sample lines.
  const admin = !enabled ? true : !userId ? false : answer?.userId === userId ? answer.admin : null;
  return <AdminContext value={admin}>{children}</AdminContext>;
}

export const useAdmin = () => use(AdminContext);
