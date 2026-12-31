import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Tap } from '@/components/tap';
import { Icon, Roll, SwapText } from '@/components/text';
import { IconBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { categories, isInflow, type Transaction } from '@/data/types';
import { money, shortDate } from '@/lib/format';
import { APPEAR, BLEND, CSS_EASE, DURATION, VANISH } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

/** The merchant's logo when the bank provides one, otherwise the category icon. Recurring ones get a badge. */
export function TransactionIcon({ transaction: t, size = 44, plain }: { transaction: Transaction; size?: number; /** Leaves out the badge, where it would cover a small icon. */ plain?: boolean }) {
  const styles = useStyles();
  const { c } = useTheme();
  const category = categories[t.splits.length ? 'other' : t.category];
  return (
    <View style={{ width: size, height: size }}>
      {t.logoUrl ? (
        <Image source={t.logoUrl} transition={DURATION.small} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" />
      ) : (
        <IconBadge name={t.splits.length ? 'git-branch-outline' : category.icon} tint={category.color} size={size} />
      )}
      {t.recurring && !plain ? (
        <Animated.View entering={APPEAR} exiting={VANISH} style={[styles.badge, BLEND]}>
          <Icon name="sync" size={11} color={c.onAccent} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** What a transaction is filed under, and anything unusual about it: "Groceries, pending". */
export function describeTransaction(t: Transaction) {
  return [t.splits.length ? 'Split' : categories[t.category].name, t.pending && 'pending', t.ignore === 'all' && 'ignored', t.ignore === 'budget' && 'not in budget']
    .filter(Boolean)
    .join(', ');
}

/** One transaction in a list. Tapping it opens the transaction. */
export function TransactionRow({ transaction: t, subtitle, dated }: { transaction: Transaction; subtitle?: string; dated?: boolean }) {
  const styles = useStyles();
  const { c } = useTheme();
  const router = useRouter();
  const inflow = isInflow(t);
  const ignored = t.ignore === 'all';
  return (
    <Tap feel="row" onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: t.id } })} style={styles.row}>
      <TransactionIcon transaction={t} />
      <View style={styles.text}>
        <SwapText style={[styles.title, ignored && styles.quiet]} numberOfLines={1}>
          {t.merchant}
        </SwapText>
        <SwapText style={styles.subtitle} numberOfLines={1}>
          {subtitle ?? (dated ? `${shortDate(t.date)}, ${describeTransaction(t)}` : describeTransaction(t))}
        </SwapText>
      </View>
      <View>
        <Roll style={[styles.amount, { color: ignored ? c.textSecondary : inflow ? c.positive : c.ink }]}>
          {`${inflow ? '+' : ''}${money(Math.abs(t.amount), { cents: true })}`}
        </Roll>
        <Strike on={ignored} />
      </View>
    </Tap>
  );
}

/** A line that draws itself through an amount that no longer counts. */
export function Strike({ on, color }: { on: boolean; color?: string }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: -2,
        right: -2,
        top: '50%',
        height: 2,
        backgroundColor: color ?? c.textSecondary,
        opacity: reduced && !on ? 0 : 1,
        transformOrigin: 'left',
        transform: [{ scaleX: on || reduced ? 1 : 0 }],
        transitionProperty: ['transform', 'opacity'],
        transitionDuration: DURATION.move,
        transitionTimingFunction: CSS_EASE.out,
      }}
    />
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, minHeight: 68, paddingVertical: 11, backgroundColor: `${c.card}00` },
    badge: {
      position: 'absolute',
      top: -3,
      right: -3,
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: c.accent,
      borderWidth: 1.5,
      borderColor: c.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text: { flex: 1 },
    title: { fontSize: 16, fontWeight: '600' },
    quiet: { color: c.textSecondary },
    subtitle: { fontSize: 13.5, color: c.textSecondary, marginTop: 2 },
    amount: { fontSize: 16, fontWeight: '700' },
  }),
);
