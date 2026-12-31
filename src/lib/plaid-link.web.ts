import { UserError } from '@/lib/errors';
import { sendLog } from '@/lib/log';

import type { LinkResult } from './plaid-link';

type PlaidWeb = {
  create(config: {
    token: string;
    onSuccess: (publicToken: string, metadata: { institution: { institution_id: string; name: string } | null }) => void;
    onExit: (error: { display_message?: string | null; error_message?: string; error_code?: string } | null) => void;
  }): { open(): void };
};

let loading: Promise<PlaidWeb> | null = null;

function loadPlaid() {
  loading ??= new Promise<PlaidWeb>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
    script.onload = () => resolve((window as unknown as { Plaid: PlaidWeb }).Plaid);
    script.onerror = () => {
      loading = null;
      reject(new UserError('Could not load Plaid. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** Opens Plaid Link. Resolves to null when the user closes it without linking. */
export async function openPlaidLink(token: string): Promise<LinkResult | null> {
  const plaid = await loadPlaid();
  return new Promise((resolve, reject) => {
    plaid
      .create({
        token,
        onSuccess: (publicToken, metadata) =>
          resolve({
            publicToken,
            institution: metadata.institution ? { id: metadata.institution.institution_id, name: metadata.institution.name } : null,
          }),
        onExit: (error) => {
          if (!error) return resolve(null);
          sendLog({ level: 'warn', source: 'app', event: 'app.bank_link_failed', message: `Linking a bank stopped: ${error.error_message ?? error.error_code ?? 'no reason given'}`, detail: { code: error.error_code } });
          reject(error.display_message ? new UserError(error.display_message) : new Error(error.error_message));
        },
      })
      .open();
  });
}
