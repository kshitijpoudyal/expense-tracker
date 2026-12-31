import Ionicons from '@expo/vector-icons/Ionicons';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useSyncExternalStore } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';

import { NoticeHost } from '@/components/notice';
import { FinanceProvider } from '@/data/finance';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ThemeProvider, useTheme } from '@/lib/theme';

// The splash screen stays until there is something to show, then fades into it.
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 250, fade: true });

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <AuthProvider>
          <FinanceProvider>
            <Navigator />
            <NoticeHost />
          </FinanceProvider>
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function Navigator() {
  const { c, dark } = useTheme();
  const reduced = useReducedMotion();
  const { enabled, loading, session, recovering } = useAuth();
  // The icons are a font too. Loading it here keeps them from popping in one by one.
  const [loaded, failed] = useFonts({ PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, ...Ionicons.font });
  // The web page is rendered ahead of time, before the saved color scheme is known. Drawing nothing there
  // means the first thing you see already has your colors.
  const inBrowser = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  // If a font can't be loaded, the system's own takes its place.
  const ready = (loaded || failed !== null) && !loading && inBrowser;

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  // Wait for the stored session, so signed-in users never see the sign-in form flash.
  if (!ready) return null;
  // Without a backend configured there is nothing to sign in to; the app shows sample data.
  // A password reset signs the user in when the code checks out; keep them on the reset screen until the new password is saved.
  const signedIn = !enabled || (session !== null && !recovering);

  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background }, animation: reduced ? 'fade' : 'default' }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="budget" />
          <Stack.Screen name="categories" />
          <Stack.Screen name="category/[id]" />
          <Stack.Screen name="net-worth" />
          <Stack.Screen name="rules" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="transaction/[id]" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
          <Stack.Screen name="reset-password" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
