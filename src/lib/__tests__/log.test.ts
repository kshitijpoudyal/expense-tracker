import { describe, expect, jest, test } from '@jest/globals';

import { log, logFailure, redact } from '../../../api/_lib/log';
import { describeRequest } from '../log';

const SITE = 'https://abc.supabase.co';

describe('describeRequest', () => {
  test('says what a failed reset email was, without the address it was for', () => {
    const line = describeRequest('POST', `${SITE}/auth/v1/recover?redirect_to=x`, 504, null);
    expect(line).toMatchObject({ level: 'error', event: 'account.reset_email_failed', message: 'Could not send a password reset email: HTTP 504' });
  });

  test('tells a wrong password from a broken service', () => {
    const wrong = describeRequest('POST', `${SITE}/auth/v1/token?grant_type=password`, 400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    expect(wrong).toMatchObject({ level: 'warn', detail: { code: 'invalid_credentials' } });
    expect(describeRequest('POST', `${SITE}/auth/v1/token?grant_type=password`, 0, null)).toMatchObject({ level: 'error' });
  });

  test('stays quiet about routine requests', () => {
    expect(describeRequest('POST', `${SITE}/auth/v1/token?grant_type=refresh_token`, 200, {})).toBeNull();
    expect(describeRequest('GET', `${SITE}/auth/v1/user`, 401, {})).toBeNull();
    expect(describeRequest('GET', `${SITE}/rest/v1/accounts?select=*`, 200, [])).toBeNull();
  });

  test('names the table but not what was looked for', () => {
    const line = describeRequest('GET', `${SITE}/rest/v1/transactions?merchant=eq.Clinic`, 500, { message: 'boom', code: 'XX000' });
    expect(line?.message).toBe('Could not read transactions: boom');
    expect(JSON.stringify(line)).not.toContain('Clinic');
  });

  test('never logs its own requests', () => {
    expect(describeRequest('GET', `${SITE}/rest/v1/app_logs?select=id`, 500, {})).toBeNull();
    expect(describeRequest('POST', `${SITE}/rest/v1/rpc/is_admin`, 404, {})).toBeNull();
  });
});

describe('the server log', () => {
  const fakeDb = (insert: (row: unknown) => unknown) => ({ from: () => ({ insert }) }) as never;

  test.each([
    ['mail to kay@example.com failed', 'kay@example.com'],
    ['token eyJhbGciOi.eyJzdWIi.abc-_1 expired', 'eyJ'],
    ['bad access-production-1234-abcd', '1234'],
    ['key sb_secret_abc123', 'abc123'],
    ['Authorization: Bearer abcdef0123', 'abcdef0123'],
    ['url?secret=hunter2&x=1', 'hunter2'],
    ['balance $1,204.50 too low', '1,204'],
    ['account 123456789 missing', '123456789'],
  ])('takes the private part out of "%s"', (text, secret) => {
    expect(redact(text)).not.toContain(secret);
  });

  test('keeps what explains the problem', () => {
    const text = 'ITEM_LOGIN_REQUIRED, the login details of this item have changed (HTTP 400) code 42P01';
    expect(redact(text)).toBe(text);
  });

  test('logs a Plaid failure once, without the request that carries the keys', async () => {
    const rows: unknown[] = [];
    const db = fakeDb((row) => {
      rows.push(row);
      return Promise.resolve({ error: null });
    });
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
    const failure = Object.assign(new Error('Request failed'), {
      config: { headers: { 'PLAID-SECRET': 'plaid-secret-value' } },
      response: { status: 400, data: { error_code: 'ITEM_LOGIN_REQUIRED', error_message: 'sign in again', error_type: 'ITEM_ERROR', request_id: 'r1' } },
    });
    await logFailure(db, failure, { source: 'bank', event: 'bank.sync_failed', what: 'Sync failed' });
    await logFailure(db, failure, { source: 'server', event: 'server.failed', what: 'Request failed' });
    quiet.mockRestore();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ level: 'error', message: 'Sync failed: ITEM_LOGIN_REQUIRED, sign in again', detail: { plaid_request: 'r1' } });
    expect(JSON.stringify(rows)).not.toContain('plaid-secret-value');
  });

  test('never throws, even when the table is missing', async () => {
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
    const entry = { level: 'info', source: 'server', event: 'x', message: 'y' } as const;
    await expect(log(fakeDb(() => Promise.resolve({ error: { message: 'no table' } })), entry)).resolves.toBeUndefined();
    await expect(
      log(
        fakeDb(() => {
          throw new Error('down');
        }),
        entry,
      ),
    ).resolves.toBeUndefined();
    quiet.mockRestore();
  });
});
