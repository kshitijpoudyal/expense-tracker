import { router } from 'expo-router';
import { useState } from 'react';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';

import { AuthShell } from '@/components/auth-shell';
import { Field } from '@/components/text';
import { Link, Message, PrimaryButton } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { failure } from '@/lib/haptics';
import { APPEAR, REFLOW, VANISH } from '@/lib/motion';

export default function SignIn() {
  const { signIn, signUp } = useAuth();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const ready = email.includes('@') && password.length >= 6 && (!creating || name.trim().length > 0);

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
    <AuthShell
      title="Kay Money"
      tagline={creating ? 'Create your account' : 'Sign in to see your money'}
      link={creating ? 'Already have an account? Sign in' : 'New here? Create an account'}
      onLink={() => {
        setCreating((c) => !c);
        setError(null);
      }}>
      <LayoutAnimationConfig skipEntering>
        {creating ? (
          <Animated.View key="name" entering={APPEAR} exiting={VANISH}>
            <Field value={name} onChangeText={setName} placeholder="Your name" accessibilityLabel="Your name" autoComplete="name" />
          </Animated.View>
        ) : null}
        <Animated.View key="fields" layout={REFLOW} style={{ gap: 12 }}>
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
        </Animated.View>
        {!creating ? (
          <Animated.View key="forgot" entering={APPEAR} exiting={VANISH} style={{ alignSelf: 'flex-end' }}>
            <Link label="Forgot password?" onPress={() => router.push({ pathname: '/reset-password', params: email.includes('@') ? { email: email.trim() } : {} })} />
          </Animated.View>
        ) : null}
        <Message key="error">{error}</Message>
        <Message key="notice" tone="positive">
          {notice}
        </Message>
        <Animated.View key="button" layout={REFLOW}>
          <PrimaryButton label={busy ? 'One moment…' : creating ? 'Create account' : 'Sign in'} onPress={submit} disabled={!ready || busy} />
        </Animated.View>
      </LayoutAnimationConfig>
    </AuthShell>
  );
}
