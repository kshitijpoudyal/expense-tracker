import { describe, expect, test } from '@jest/globals';
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';

import { friendlyError, UserError } from '../errors';

const FALLBACK = 'We could not do that. Try again.';

describe('friendlyError', () => {
  test('hides a gateway timeout from the sign-in service', () => {
    expect(friendlyError(new AuthRetryableFetchError('HTTP 504', 504), FALLBACK)).toBe(FALLBACK);
  });

  test('explains the codes people can act on', () => {
    expect(friendlyError(new AuthApiError('Token has expired or is invalid', 403, 'otp_expired'), FALLBACK)).toMatch(/send a new one/);
  });

  test('says so when there is no connection', () => {
    expect(friendlyError(new TypeError('Network request failed'), FALLBACK)).toMatch(/offline/);
    expect(friendlyError(new AuthRetryableFetchError('Failed to fetch', 0), FALLBACK)).toMatch(/offline/);
  });

  test('keeps messages written for people', () => {
    expect(friendlyError(new UserError('Pick another bank.'), FALLBACK)).toBe('Pick another bank.');
    expect(friendlyError({ code: 'P0001', message: 'That invite code is not valid or has expired.' }, FALLBACK)).toMatch(/invite code/);
  });

  test('never lets anything else through', () => {
    for (const raw of [new Error('relation "x" does not exist'), { code: '42P01', message: 'boom' }, { code: 'toString' }, 'HTTP 500', null, undefined])
      expect(friendlyError(raw, FALLBACK)).toBe(FALLBACK);
  });
});
