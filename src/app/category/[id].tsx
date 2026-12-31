import { Redirect, useLocalSearchParams } from 'expo-router';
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
import { describeSlice, SLICE_MONTHS, sliceMonths, sortSlice, SORTS, type Sort } from '@/data/slice';
import { transactionsCsv } from '@/lib/csv';
import { useDesktop } from '@/lib/desktop';
import { compactMoney, isoDate, money, monthLong, monthShort } from '@/lib/format';
import { shareText } from '@/lib/share-file';
import { makeStyles, useTheme } from '@/lib/theme';

/**
 * Month-by-month totals for one slice of your money, with the transactions behind them.
 * `id` is a category, `spending` (all spending except bills) or `tag` (with a `name` parameter).
 */
export default function CategoryScreen() {
  const { id, name, month } = useLocalSearchParams<{ id: string; name?: string; month?: string }>();
  // On desktop it opens inside the spending screen.
  return useDesktop() ? <Redirect href={{ pathname: '/spending', params: { in: id, name, month } }} /> : <MobileCategory />;
}

function MobileCategory() {
  const { id, name, month } = useLocalSearchParams<{ id: string; name?: string; month?: string }>();
  const styles = useStyles();
  const { c } = useTheme();
  const { transactions } = useFinance();
  const [selected, setSelected] = useState(() => Math.min(Math.max(Number(month ?? SLICE_MONTHS - 1) || 0, 0), SLICE_MONTHS - 1));
  const [sort, setSort] = useState<Sort>('Newest');
  const [sorting, setSorting] = useState(false);
  const { picked, pick } = usePick((s: Sort) => {
    setSort(s);
    setSorting(false);
  });

  const view = describeSlice(id, name);
  const months = sliceMonths(view, transactions);
  const current = months[selected];
  const sorted = sortSlice(view, current.items, sort);
  const monthsBack = SLICE_MONTHS - 1 - selected;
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
        render={(t) => <TransactionRow transaction={t} dated subtitle={t.splits.length ? `Part of a split, ${money(Math.abs(view.part(t)), { cents: true })}` : undefined} />}
      />

      <Sheet visible={sorting} title="Sort by" onClose={() => setSorting(false)}>
        <OptionList options={SORTS.map((s) => ({ value: s, label: s }))} value={picked ?? sort} onChange={pick} />
      </Sheet>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    chart: { paddingHorizontal: Spacing.xl, paddingVertical: 18 },
    caption: { fontSize: 14.5, color: c.textSecondary },
    hero: { fontSize: 36, lineHeight: 44, fontWeight: '700', letterSpacing: -1.2 },
  }),
);
