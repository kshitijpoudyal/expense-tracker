import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, PrimaryButton } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

/**
 * Two steps: ask for the email and send a reset code, then take the code and a new password.
 * The Supabase "Reset password" email template must include {{ .Token }} for the code to appear in the email.
 */
export default function ResetPassword() {
  const insets = useSafeAreaInsets();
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
    if (result) setError(result);
  };

  const back = async () => {
    await cancelPasswordReset();
    if (router.canGoBack()) router.back();
    else router.replace('/sign-in');
  };

  return (
    <LinearGradient colors={Colors.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.root}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={styles.root}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xxl * 2, paddingBottom: insets.bottom + Spacing.xxl }]}>
          <Text style={styles.brand}>Reset password</Text>
          <Text style={styles.tagline}>
            {step === 'email' ? 'We will email you a code to set a new password' : 'Enter the code from the email and pick a new password'}
          </Text>
          <Card style={styles.card}>
            {step === 'email' ? (
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                onSubmitEditing={sendCode}
                style={styles.input}
              />
            ) : (
              <>
                <TextInput
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
                  placeholder="Code from the email"
                  placeholderTextColor={Colors.textMuted}
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  keyboardType="number-pad"
                  maxLength={10}
                  style={styles.input}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="New password (6 or more characters)"
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="none"
                  autoComplete="new-password"
                  secureTextEntry
                  style={styles.input}
                />
                <TextInput
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder="Confirm new password"
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="none"
                  autoComplete="new-password"
                  secureTextEntry
                  onSubmitEditing={submit}
                  style={styles.input}
                />
                {mismatch ? <Text style={styles.error}>The passwords do not match.</Text> : null}
              </>
            )}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            {step === 'email' ? (
              <PrimaryButton label={busy ? 'One moment…' : 'Send code'} onPress={sendCode} disabled={!emailReady || busy} style={styles.button} />
            ) : (
              <>
                <PrimaryButton label={busy ? 'One moment…' : 'Set new password'} onPress={submit} disabled={!codeReady || busy} style={styles.button} />
                <Pressable hitSlop={8} onPress={sendCode} disabled={busy} style={styles.resend}>
                  <Text style={styles.resendText}>Send a new code</Text>
                </Pressable>
              </>
            )}
          </Card>
          <Pressable hitSlop={10} onPress={back}>
            <Text style={styles.toggle}>Back to sign in</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  brand: { color: Colors.white, fontSize: 34, fontWeight: '700', paddingHorizontal: Spacing.xl + 4 },
  tagline: { color: 'rgba(255,255,255,0.85)', fontSize: 16, paddingHorizontal: Spacing.xl + 4, marginTop: Spacing.xs, marginBottom: Spacing.xxl },
  card: { padding: Spacing.xl, gap: Spacing.md },
  input: {
    backgroundColor: Colors.chip,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    fontSize: 16,
    color: Colors.text,
  },
  button: { marginTop: Spacing.xs },
  resend: { alignSelf: 'center' },
  resendText: { fontSize: 14, fontWeight: '600', color: Colors.blue },
  error: { fontSize: 14, color: Colors.accent },
  notice: { fontSize: 14, color: Colors.positive },
  toggle: { color: Colors.white, fontSize: 15, fontWeight: '600', textAlign: 'center', marginTop: Spacing.xl },
});
