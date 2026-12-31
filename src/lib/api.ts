import { UserError } from '@/lib/errors';
import { API_BASE, sendLog } from '@/lib/log';
import { supabase } from '@/lib/supabase';

/** Calls one of the signed-in server functions under /api. */
export async function api<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data } = await supabase!.auth.getSession();
  const token = data.session?.access_token ?? '';
  // The server logs what goes wrong inside it. This covers the times it never got to answer.
  const unanswered = (reason: string, detail: object = {}) =>
    sendLog({ level: 'error', source: 'app', event: 'app.server_unreachable', message: `${path} got no answer from the server: ${reason}`, detail: { path, ...detail } }, token);
  const response = await fetch(`${API_BASE}/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  }).catch((e) => {
    unanswered(e instanceof Error ? e.message : 'no connection');
    throw e;
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) {
    // Our server words its errors for people. Without one, the reply came from something in between, such as a timeout.
    if (typeof json?.error !== 'string') unanswered(`HTTP ${response.status}`, { status: response.status });
    const cause = new Error(`${path} failed (${response.status})`);
    throw typeof json?.error === 'string' ? new UserError(json.error, { cause }) : cause;
  }
  return json as T;
}
