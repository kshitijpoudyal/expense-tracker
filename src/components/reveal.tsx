import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { CSS_EASE, DURATION } from '@/lib/motion';

/**
 * Opens and closes a part of a screen by growing or shrinking the room it takes, so whatever is around it
 * slides along. Closed content is removed once it is out of sight.
 */
export function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const [height, setHeight] = useState<number | null>(null);
  const [mounted, setMounted] = useState(open);
  // What was open from the start takes its own height, with nothing to play.
  const [settled, setSettled] = useState(open);
  if (open && !mounted) setMounted(true);
  if (!open && settled && height !== null) setSettled(false);

  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => {
      setMounted(false);
      setHeight(null);
    }, DURATION.sheet);
    return () => clearTimeout(timer);
  }, [open]);

  if (!mounted) return null;
  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      style={{
        height: open ? (settled && height === null ? undefined : (height ?? 0)) : 0,
        opacity: open && (settled || height !== null) ? 1 : 0,
        overflow: 'hidden',
        transitionProperty: reduced ? 'opacity' : ['height', 'opacity'],
        transitionDuration: DURATION.sheet,
        transitionTimingFunction: CSS_EASE.out,
      }}>
      <View
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
        style={settled && height === null ? undefined : { position: 'absolute', top: 0, left: 0, right: 0 }}>
        {children}
      </View>
    </Animated.View>
  );
}
