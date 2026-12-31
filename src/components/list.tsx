import type { ReactNode } from 'react';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';

import { Card, Divider, EmptyRow } from '@/components/ui';
import { DURATION, REFLOW, ROW_IN, VANISH } from '@/lib/motion';

/**
 * A card of rows. A row that is added comes in at its place, one that is removed fades, and the
 * others slide to make or close the gap. Use for short lists; Transactions has its own.
 */
export function RowList<T>({
  items,
  id,
  render,
  empty,
  children,
}: {
  items: T[];
  id: (item: T) => string;
  render: (item: T, index: number) => ReactNode;
  /** Shown when there are no items. */
  empty?: string;
  /** Anything that belongs at the bottom of the card. */
  children?: ReactNode;
}) {
  return (
    <Card>
      <LayoutAnimationConfig skipEntering>
        {items.length === 0 && empty ? <EmptyRow key="empty">{empty}</EmptyRow> : null}
        {items.map((item, i) => (
          <Animated.View key={id(item)} entering={ROW_IN} exiting={VANISH} layout={REFLOW}>
            <Animated.View style={{ opacity: i > 0 ? 1 : 0, transitionProperty: 'opacity', transitionDuration: DURATION.small }}>
              <Divider />
            </Animated.View>
            {render(item, i)}
          </Animated.View>
        ))}
        {children}
      </LayoutAnimationConfig>
    </Card>
  );
}
