import { Tabs } from 'expo-router/js-tabs';

import { TabBar, TABS } from '@/components/tab-bar';
import { useDesktop } from '@/lib/desktop';
import { DURATION } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

export default function TabLayout() {
  const { c } = useTheme();
  // On desktop the rail takes the place of the tab bar, and brings its own transitions.
  const desktop = useDesktop();
  return (
    <Tabs
      tabBar={(props) => (desktop ? null : <TabBar {...props} />)}
      screenOptions={{
        headerShown: false,
        // Tabs are opened many times a day, so they only fade, and quickly.
        animation: desktop ? 'none' : 'fade',
        transitionSpec: { animation: 'timing', config: { duration: DURATION.tab } },
        sceneStyle: { backgroundColor: c.background },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.title }} />
      ))}
    </Tabs>
  );
}
