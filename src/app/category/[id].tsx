import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Bars } from '@/components/charts';
import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { OptionList, Sheet, usePick } from '@/components/sheet';
import { Roll, SwapText } from '@/components/text';
import { TransactionRow } from '@/components/transaction-row';
import { Card, SectionLabel } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { categories, isSpending, partsOf, type IconName, type Split, type Transaction } from '@/data/types';
import { transactionsCsv } from '@/lib/csv';
import { addMonths, compactMoney, isoDate, money, monthLong, monthShort } from '@/lib/format';
import { shareText } from '@/lib/share-file';
import { makeStyles, useTheme } from '@/lib/theme';

const MONTHS = 6;
const SORTS = ['Newest', 'Oldest', 'Largest', 'Smallest'] as const;
type Sort = (typeof SORTS)[number];

/**
 * Month-by-month totals for one slice of your money, with the transactions behind them.
 * `id` is a category, `spending` (all spending except bills) or `tag` (with a `name` parameter).
 */
export default function CategoryScreen() {
  const { id, name, month } = useLocalSearchParams<{ id: string; name?: string; month?: string }>();
  const styles = useStyles();
  const { c } = useTheme();
  const { transactions } = useFinance();
  const [selected, setSelected] = useState(() => Math.min(Math.max(Number(month ?? MONTHS - 1) || 0, 0), MONTHS - 1));
  const [sort, setSort] = useState<Sort>('Newest');
  const [sorting, setSorting] = useState(false);
  const { picked, pick } = usePick((s: Sort) => {
    setSort(s);
    setSorting(false);
  });

  const view = describe(id, name);
  const contribution = (t: Transaction) => partsOf(t).reduce((sum, p) => sum + (view.counts(p, t) ? p.amount : 0), 0);
  const relevant = (t: Transaction) => partsOf(t).some((p) => view.counts(p, t)) || (t.ignore === 'all' && view.counts(t, t));

  const now = new Date();
  const months = Array.from({ length: MONTHS }, (_, i) => {
    const start = addMonths(now, i - (MONTHS - 1));
    const from = isoDate(start);
    const to = isoDate(addMonths(start, 1));
    const items = transactions.filter((t) => t.date >= from && t.date < to && relevant(t));
    return { start, items, total: items.reduce((sum, t) => sum + contribution(t), 0) };
  });
  const current = months[selected];
  const sorted = [...current.items].sort((a, b) => {
    if (sort === 'Oldest') return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    if (sort === 'Largest') return Math.abs(contribution(b)) - Math.abs(contribution(a));
    if (sort === 'Smallest') return Math.abs(contribution(a)) - Math.abs(contribution(b));
    return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
  });
  const monthsBack = MONTHS - 1 - selected;
  const heading = monthsBack === 0 ? 'This month' : monthsBack === 1 ? 'Last month' : `${monthLong(current.start)} ${current.start.getFullYear()}`;

  return (
    <Screen
      title={view.title}
      back
      action={{
        icon: 'download-outline',
        label: 'Export these transactions',
        disabled: sorted.length === 0,
        onPress: () => shareText(`${view.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${isoDate(current.start).slice(0, 7)}.csv`, transactionsCsv(sorted)),
      }}>
      <Card style={styles.chart}>
        <SwapText style={styles.caption}>{heading}</SwapText>
        <Roll style={styles.hero}>{money(current.total, { cents: true })}</Roll>
        <View style={{ marginTop: Spacing.lg, marginHorizontal: -Spacing.sm }}>
          <Bars
            bars={months.map((m) => ({ label: monthShort(m.start), values: [m.total], caption: compactMoney(m.total) }))}
            colors={[c.accent]}
            selected={selected}
            onSelect={setSelected}
            describe={(b) => `${b.label}: ${money(b.values[0], { cents: false })}`}
          />
        </View>
      </Card>

      <SectionLabel action={sort} onAction={() => setSorting(true)}>
        Transactions
      </SectionLabel>
      <RowList
        items={sorted}
        id={(t) => t.id}
        empty="Nothing here this month."
        render={(t) => <TransactionRow transaction={t} dated subtitle={t.splits.length ? `Part of a split, ${money(Math.abs(contribution(t)), { cents: true })}` : undefined} />}
      />

      <Sheet visible={sorting} title="Sort by" onClose={() => setSorting(false)}>
        <OptionList options={SORTS.map((s) => ({ value: s, label: s }))} value={picked ?? sort} onChange={pick} />
      </Sheet>
    </Screen>
  );
}

function describe(id: string, name?: string): { title: string; icon: IconName; counts: (part: Split, t: Transaction) => boolean } {
  if (id === 'spending') {
    return { title: 'Spending', icon: 'wallet-outline', counts: (p) => isSpending(p.category) && p.category !== 'bills' };
  }
  if (id === 'tag' && name) {
    return { title: `#${name}`, icon: 'pricetag-outline', counts: (p, t) => isSpending(p.category) && t.tags.includes(name) };
  }
  const category = id in categories ? categories[id as keyof typeof categories] : categories.other;
  return { title: category.name, icon: category.icon, counts: (p) => p.category === category.id };
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    chart: { paddingHorizontal: Spacing.xl, paddingVertical: 18 },
    caption: { fontSize: 14.5, color: c.textSecondary },
    hero: { fontSize: 36, lineHeight: 44, fontWeight: '700', letterSpacing: -1.2 },
  }),
);
