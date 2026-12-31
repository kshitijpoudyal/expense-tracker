import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Field, Swap, SwapText, Txt } from '@/components/text';
import { Link, Message, PrimaryButton } from '@/components/ui';
import { WelcomeFrame } from '@/components/welcome-frame';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { failure, success } from '@/lib/haptics';
import { REFLOW } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

/**
 * Two steps: ask for the email and send a reset code, then take the code and a new password.
 * The Supabase "Reset password" email template must include {{ .Token }} for the code to appear in the email.
 */
export default function ResetPassword() {
  const { c } = useTheme();
  const params = useLocalSearchParams<{ email?: string }>();
  const { sendPasswordReset, resetPassword, cancelPasswordReset } = useAuth();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const emailReady = email.trim().includes('@');
  const mismatch = confirm.length > 0 && confirm !== password;
  const codeReady = /^\d{6,10}$/.test(code.trim()) && password.length >= 6 && password === confirm;

  const sendCode = async () => {
    if (!emailReady || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await sendPasswordReset(email.trim());
    setBusy(false);
    if (result) {
      failure();
      setError(result);
      return;
    }
    setStep('code');
    setNotice(`If an account exists for ${email.trim()}, we sent it a code. It can take a minute to arrive.`);
  };

  const submit = async () => {
    if (!codeReady || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    // On success the user is signed in and the app opens; this screen goes away on its own.
    const result = await resetPassword(email.trim(), code.trim(), password);
    setBusy(false);
    if (result) {
      failure();
      setError(result);
    } else success();
  };

  const back = async () => {
    await cancelPasswordReset();
    if (router.canGoBack()) router.back();
    else router.replace('/sign-in');
  };

  return (
    <WelcomeFrame form onBack={back}>
      <View style={{ gap: Spacing.md, paddingBottom: Spacing.sm }}>
        <View style={{ gap: Spacing.xs, marginBottom: Spacing.xs }}>
          <Txt accessibilityRole="header" style={{ fontSize: 24, fontWeight: '700', letterSpacing: -0.6 }}>
            Reset password
          </Txt>
          <SwapText style={{ fontSize: 15, lineHeight: 22, color: c.textSecondary }}>
            {step === 'email' ? 'We will email you a code to set a new password.' : 'Enter the code from the email and pick a new password.'}
          </SwapText>
        </View>
        <Swap id={step}>
          {step === 'email' ? (
            <Field
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              accessibilityLabel="Email"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              onSubmitEditing={sendCode}
            />
          ) : (
            <View style={{ gap: 12 }}>
              <Field
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
                placeholder="Code from the email"
                accessibilityLabel="Code from the email"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                keyboardType="number-pad"
                maxLength={10}
              />
              <Field
                value={password}
                onChangeText={setPassword}
                placeholder="New password (6 or more characters)"
                accessibilityLabel="New password"
                autoCapitalize="none"
                autoComplete="new-password"
                secureTextEntry
              />
              <Field
                value={confirm}
                onChangeText={setConfirm}
                placeholder="Confirm new password"
                accessibilityLabel="Confirm new password"
                autoCapitalize="none"
                autoComplete="new-password"
                secureTextEntry
                onSubmitEditing={submit}
              />
            </View>
          )}
        </Swap>
        <Message>{mismatch ? 'The passwords do not match.' : error}</Message>
        <Message tone="positive">{notice}</Message>
        <Animated.View layout={REFLOW}>
          {step === 'email' ? (
            <PrimaryButton label={busy ? 'One moment…' : 'Send code'} onPress={sendCode} disabled={!emailReady || busy} />
          ) : (
            <View style={{ gap: 16, alignItems: 'stretch' }}>
              <PrimaryButton label={busy ? 'One moment…' : 'Set new password'} onPress={submit} disabled={!codeReady || busy} />
              <Link label="Send a new code" onPress={sendCode} disabled={busy} style={{ alignSelf: 'center' }} />
            </View>
          )}
        </Animated.View>
      </View>
    </WelcomeFrame>
  );
}
