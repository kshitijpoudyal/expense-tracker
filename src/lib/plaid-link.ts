import { createPlaidLinkSession } from 'react-native-plaid-link-sdk';

import { UserError } from '@/lib/errors';
import { sendLog } from '@/lib/log';

export type LinkResult = { publicToken: string; institution: { id: string; name: string } | null };

/** Opens Plaid Link. Resolves to null when the user closes it without linking. */
export function openPlaidLink(token: string): Promise<LinkResult | null> {
  return new Promise((resolve, reject) => {
    createPlaidLinkSession({
      token,
      onSuccess: (success) => {
        const institution = success.metadata.institution;
        resolve({ publicToken: success.publicToken, institution: institution ? { id: institution.id, name: institution.name } : null });
      },
      onEvent: () => {},
      onExit: ({ error }) => {
        if (error) sendLog({ level: 'warn', source: 'app', event: 'app.bank_link_failed', message: `Linking a bank stopped: ${error.errorMessage || error.errorCode}`, detail: { code: String(error.errorCode) } });
        if (error?.displayMessage) reject(new UserError(error.displayMessage));
        else resolve(null);
      },
    })
      .then((session) => session.open())
      .catch(reject);
  });
}
