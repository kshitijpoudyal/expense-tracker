import { UserError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

// The server functions are deployed with the website. The browser reaches them on its own origin;
// the Android app needs the full address.
const BASE = process.env.EXPO_PUBLIC_API_URL ?? (process.env.EXPO_OS === 'web' ? '' : 'https://expense.kshitijstudio.com');

/** Calls one of the signed-in server functions under /api. */
export async function api<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data } = await supabase!.auth.getSession();
  const response = await fetch(`${BASE}/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) {
    // Our server words its errors for people. Without one, the reply came from something in between, such as a timeout.
    const cause = new Error(`${path} failed (${response.status})`);
    throw typeof json?.error === 'string' ? new UserError(json.error, { cause }) : cause;
  }
  return json as T;
}
