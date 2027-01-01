import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { Reveal } from '@/components/reveal';
import { Field, Icon, SwapText, Txt } from '@/components/text';
import { Link, Message, PrimaryButton, QuietButton } from '@/components/ui';
import { useWide, WelcomeFrame } from '@/components/welcome-frame';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { failure } from '@/lib/haptics';
import { makeStyles, useTheme } from '@/lib/theme';

/** The first page: what the app does, then signing in or creating an account without leaving it. */
export default function SignIn() {
  const styles = useStyles();
  const { c } = useTheme();
  const { signIn, signUp } = useAuth();
  const wide = useWide();
  const [opened, setOpened] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // On a wide screen there is room for the form from the start.
  const form = opened || wide;
  const ready = email.includes('@') && password.length >= 6 && (!creating || name.trim().length > 0);

  // Android's back button closes the form before it closes the app.
  useEffect(() => {
    if (!opened || wide) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpened(false);
      return true;
    });
    return () => back.remove();
  }, [opened, wide]);

  const open = (create: boolean) => {
    setCreating(create);
    setError(null);
    setOpened(true);
  };

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    if (creating) {
      const result = await signUp(name.trim(), email.trim(), password);
      setError(result.error);
      if (result.error) failure();
      if (result.needsConfirmation) {
        setNotice('Check your email for a confirmation link, then sign in.');
        setCreating(false);
      }
    } else {
      const problem = await signIn(email.trim(), password);
      setError(problem);
      if (problem) failure();
    }
    setBusy(false);
  };

  return (
    <WelcomeFrame form={form} onBack={opened && !wide ? () => setOpened(false) : undefined}>
      <Reveal open={!form}>
        <View style={styles.choices}>
          <PrimaryButton label="Create account" count="Started sign-up" onPress={() => open(true)} />
          <QuietButton label="Sign in" count="Started sign-in" onPress={() => open(false)} />
        </View>
      </Reveal>
      <Reveal open={form}>
        <SwapText accessibilityRole="header" style={styles.title}>
          {creating ? 'Create your account' : 'Sign in'}
        </SwapText>
        <Reveal open={creating}>
          <View style={styles.gap}>
            <Field value={name} onChangeText={setName} placeholder="Your name" accessibilityLabel="Your name" autoComplete="name" />
          </View>
        </Reveal>
        <View style={styles.fields}>
          <Field value={email} onChangeText={setEmail} placeholder="Email" accessibilityLabel="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
          <Field
            value={password}
            onChangeText={setPassword}
            placeholder="Password (6 or more characters)"
            accessibilityLabel="Password"
            autoCapitalize="none"
            autoComplete={creating ? 'new-password' : 'current-password'}
            secureTextEntry
            onSubmitEditing={submit}
          />
        </View>
        <Reveal open={!creating}>
          <View style={styles.forgot}>
            <Link label="Forgot password?" count="Forgot password" onPress={() => router.push({ pathname: '/reset-password', params: email.includes('@') ? { email: email.trim() } : {} })} />
          </View>
        </Reveal>
        <Reveal open={error !== null}>
          <Message style={styles.message}>{error}</Message>
        </Reveal>
        <Reveal open={notice !== null}>
          <Message tone="positive" style={styles.message}>
            {notice}
          </Message>
        </Reveal>
        <PrimaryButton label={busy ? 'One moment…' : creating ? 'Create account' : 'Sign in'} count={creating ? 'Sent sign-up form' : 'Sent sign-in form'} onPress={submit} disabled={!ready || busy} style={styles.submit} />
        <Link label={creating ? 'Already have an account? Sign in' : 'New here? Create an account'} count={creating ? 'Started sign-in' : 'Started sign-up'} onPress={() => open(!creating)} style={styles.other} />
      </Reveal>
      <View style={styles.promise}>
        <Icon name="lock-closed-outline" size={16} color={c.textSecondary} />
        <Txt style={styles.promiseText}>Banks connect through Plaid. Kay Money never sees your bank password.</Txt>
      </View>
    </WelcomeFrame>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    choices: { gap: Spacing.sm },
    title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6, marginBottom: Spacing.lg },
    gap: { paddingBottom: Spacing.md },
    fields: { gap: Spacing.md },
    forgot: { alignItems: 'flex-end', paddingTop: Spacing.md },
    message: { paddingTop: Spacing.md },
    submit: { marginTop: Spacing.lg },
    other: { paddingVertical: Spacing.lg },
    promise: { flexDirection: 'row', gap: Spacing.sm, paddingTop: Spacing.md, justifyContent: 'center' },
    promiseText: { flexShrink: 1, fontSize: 13, lineHeight: 18, color: c.textSecondary },
  }),
);
