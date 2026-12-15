import { Stack } from 'expo-router/stack';
import { View } from 'react-native';

import { Colors } from '@/constants/theme';
import { FinanceProvider } from '@/data/finance';
import { AuthProvider, useAuth } from '@/lib/auth';

export default function RootLayout() {
  return (
    <AuthProvider>
      <FinanceProvider>
        <Navigator />
      </FinanceProvider>
    </AuthProvider>
  );
}

function Navigator() {
  const { enabled, loading, session, recovering } = useAuth();
  // Hold a blank screen while the stored session is read, so signed-in users never see the sign-in form flash.
  if (loading) return <View style={{ flex: 1, backgroundColor: Colors.background }} />;
  // Without a backend configured there is nothing to sign in to; the app shows sample data.
  // A password reset signs the user in when the code checks out; keep them on the reset screen until the new password is saved.
  const signedIn = !enabled || (session !== null && !recovering);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.background } }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="budget" />
        <Stack.Screen name="categories" />
        <Stack.Screen name="category/[id]" />
        <Stack.Screen name="net-worth" />
        <Stack.Screen name="rules" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="transaction/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="reset-password" />
      </Stack.Protected>
    </Stack>
  );
}
