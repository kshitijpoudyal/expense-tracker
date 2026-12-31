import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/lib/theme';

const PULSE = { from: { opacity: 1 }, to: { opacity: 0.55 } };

/** Shapes in the places the content will take, shown while it loads. */
export function Skeleton() {
  const { c } = useTheme();
  const block = (height: number, extra?: object) => <View style={[{ height, borderRadius: Radius.lg, backgroundColor: c.track }, extra]} />;
  return (
    <Animated.View
      accessible
      accessibilityLabel="Loading"
      style={{
        paddingHorizontal: Spacing.lg,
        gap: Spacing.md,
        animationName: PULSE,
        animationDuration: 800,
        animationIterationCount: 'infinite',
        animationDirection: 'alternate',
        animationTimingFunction: 'ease-in-out',
      }}>
      {block(290)}
      {block(74)}
      {block(20, { width: 120, borderRadius: 8, marginTop: Spacing.lg })}
      {block(210)}
      {block(150)}
    </Animated.View>
  );
}
