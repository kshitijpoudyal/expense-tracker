import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Roll, Swap, SwapText, Txt } from '@/components/text';
import { IconBadge } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { categories, type CategoryId } from '@/data/types';
import { money } from '@/lib/format';
import { BLEND, CSS_EASE, DURATION } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

/** Made-up charges: what the bank writes, and what the app turns it into. */
const CHARGES: { statement: string; name: string; category: CategoryId; amount: number }[] = [
  { statement: 'GREEN MKT 0482 PURCHASE', name: 'Green Market', category: 'groceries', amount: 64.2 },
  { statement: 'POS DEBIT CTY TRNST', name: 'City Transit', category: 'auto', amount: 22.5 },
  { statement: 'SQ *CORNER CFE 0231', name: 'Corner Cafe', category: 'dining', amount: 18.75 },
  { statement: 'NGHT CINEMA #12 TKT', name: 'Night Cinema', category: 'entertainment', amount: 31 },
  { statement: 'HARBOR PHRM 7719', name: 'Harbor Pharmacy', category: 'health', amount: 14.4 },
  { statement: 'THREAD+CO ONLINE', name: 'Thread & Co', category: 'shopping', amount: 48 },
];
const TOTAL = CHARGES.reduce((sum, c) => sum + c.amount, 0);
const ROW = 58;
/** Each charge lands, then is sorted a moment later. */
const LAND = 1700;
const SORT = 750;

/**
 * What the app does, played once: charges land as the bank writes them, then get a readable name and a
 * category while the total and the bar catch up. With reduced motion it shows the finished week.
 */
export function SortingDemo({ rows = 3 }: { rows?: number }) {
  const styles = useStyles();
  const { c, tone } = useTheme();
  const reduced = useReducedMotion();
  // Two steps for each charge: landed, then sorted. It opens with the first three already sorted.
  const [played, setPlayed] = useState(6);
  const step = reduced ? CHARGES.length * 2 : played;

  useEffect(() => {
    if (step >= CHARGES.length * 2) return;
    const timer = setTimeout(() => setPlayed(step + 1), step % 2 ? SORT : LAND - SORT);
    return () => clearTimeout(timer);
  }, [step]);

  const landed = Math.ceil(step / 2);
  const sorted = Math.floor(step / 2);
  const spent = CHARGES.slice(0, sorted).reduce((sum, charge) => sum + charge.amount, 0);

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel="An example week: bank charges arrive and are sorted into categories."
      style={[styles.card, BLEND]}>
      <View style={styles.top}>
        <Txt style={styles.label}>An example week</Txt>
        <Roll style={styles.total}>{money(spent, { cents: true })}</Roll>
        <Animated.View style={[styles.bar, BLEND]}>
          {CHARGES.map((charge, i) => (
            <Animated.View
              key={charge.name}
              style={{
                width: `${i < sorted ? (charge.amount / TOTAL) * 100 : 0}%`,
                backgroundColor: tone(categories[charge.category].color),
                borderRightWidth: i < sorted ? 2 : 0,
                borderColor: c.card,
                transitionProperty: 'width',
                transitionDuration: DURATION.number,
                transitionTimingFunction: CSS_EASE.out,
              }}
            />
          ))}
        </Animated.View>
      </View>
      <View style={{ height: ROW * rows, overflow: 'hidden' }}>
        {CHARGES.map((charge, i) => {
          const place = landed - 1 - i;
          const done = i < sorted;
          const category = categories[charge.category];
          return (
            <Animated.View
              key={charge.name}
              style={[
                styles.row,
                {
                  opacity: place >= 0 && place < rows ? 1 : 0,
                  transform: [{ translateY: Math.max(-1, Math.min(place, rows)) * ROW }],
                  transitionProperty: ['transform', 'opacity'],
                  transitionDuration: DURATION.number,
                  transitionTimingFunction: CSS_EASE.out,
                },
              ]}>
              <IconBadge size={38} name={done ? category.icon : 'card-outline'} tint={done ? category.color : undefined} />
              <Swap id={done ? 'sorted' : 'landed'} style={styles.words}>
                <Txt numberOfLines={1} style={done ? styles.name : styles.statement}>
                  {done ? charge.name : charge.statement}
                </Txt>
                {done ? (
                  <Txt numberOfLines={1} style={styles.category}>
                    {category.name}
                  </Txt>
                ) : null}
              </Swap>
              <SwapText style={styles.amount}>{money(charge.amount, { cents: true })}</SwapText>
            </Animated.View>
          );
        })}
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: { width: '100%', backgroundColor: c.card, borderRadius: Radius.lg, paddingBottom: Spacing.sm, overflow: 'hidden' },
    top: { padding: Spacing.lg, paddingBottom: Spacing.sm },
    label: { fontSize: 13.5, color: c.textSecondary },
    total: { fontSize: 30, lineHeight: 38, fontWeight: '700', letterSpacing: -0.8 },
    bar: { flexDirection: 'row', height: 12, marginTop: Spacing.sm, borderRadius: 6, overflow: 'hidden', backgroundColor: c.track },
    row: { position: 'absolute', left: 0, right: 0, height: ROW, flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg },
    words: { flex: 1 },
    name: { fontSize: 15, fontWeight: '600' },
    category: { fontSize: 13, color: c.textSecondary, marginTop: 1 },
    statement: { fontSize: 13.5, letterSpacing: 0.3, color: c.textSecondary },
    amount: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  }),
);
