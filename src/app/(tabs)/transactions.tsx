import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Loaded, ScreenHeader, useBottomSpace } from '@/components/screen';
import { OptionList, Sheet } from '@/components/sheet';
import { Tap } from '@/components/tap';
import { Icon, Roll, Txt, webOutline } from '@/components/text';
import { TransactionRow } from '@/components/transaction-row';
import { Chip, Divider, Link, PrimaryButton } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { categories, categoryIds, spendOf, type CategoryId, type Transaction } from '@/data/types';
import { transactionsCsv } from '@/lib/csv';
import { dayHeading, fullDate, isoDate, money } from '@/lib/format';
import { APPEAR, BLEND, REFLOW, VANISH } from '@/lib/motion';
import { shareText } from '@/lib/share-file';
import { makeStyles, useTheme } from '@/lib/theme';

const STATUSES = ['all', 'pending', 'unreviewed', 'ignored'] as const;
type Status = (typeof STATUSES)[number];
const STATUS_LABELS: Record<Status, string> = { all: 'Any status', pending: 'Pending', unreviewed: 'Not reviewed', ignored: 'Ignored' };

type Filters = { account: string; category: 'all' | CategoryId; tag: string; status: Status };
const NO_FILTERS: Filters = { account: 'all', category: 'all', tag: 'all', status: 'all' };

function matches(t: Transaction, query: string, f: Filters) {
  if (f.account !== 'all' && t.accountId !== f.account) return false;
  if (f.category !== 'all' && t.category !== f.category && !t.splits.some((s) => s.category === f.category)) return false;
  if (f.tag !== 'all' && !t.tags.includes(f.tag)) return false;
  if (f.status === 'pending' && !t.pending) return false;
  if (f.status === 'unreviewed' && t.reviewed) return false;
  if (f.status === 'ignored' && t.ignore === 'none') return false;
  if (!query) return true;
  const text = `${t.merchant}\n${t.description}\n${t.note}\n${t.tags.join(' ')}\n${categories[t.category].name}`.toLowerCase();
  return text.includes(query);
}

/** The list is flat so it can be recycled while scrolling: a heading for each day, then that day's rows. */
type Item = { key: string; day: string; total: number } | { key: string; t: Transaction; first: boolean; last: boolean };

function byDay(transactions: Transaction[]) {
  const items: Item[] = [];
  for (let i = 0; i < transactions.length; ) {
    const { date, daysAgo } = transactions[i];
    let end = i;
    while (end < transactions.length && transactions[end].date === date) end++;
    const day = transactions.slice(i, end);
    items.push({ key: date, day: daysAgo < 7 ? dayHeading(daysAgo) : fullDate(date), total: day.reduce((sum, t) => sum + spendOf(t), 0) });
    day.forEach((t, k) => items.push({ key: t.id, t, first: k === 0, last: k === day.length - 1 }));
    i = end;
  }
  return items;
}

export default function Transactions() {
  const styles = useStyles();
  const { c, dark } = useTheme();
  const { accounts, tags, transactions } = useFinance();
  const bottom = useBottomSpace();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [filtering, setFiltering] = useState(false);
  const filtered = Object.values(filters).some((v) => v !== 'all');

  const visible = transactions.filter((t) => matches(t, query.trim().toLowerCase(), filters));
  const items = byDay(visible);

  // Rows fade in only when the list itself has just changed. A row that scrolls into view is simply there.
  const shape = `${query}|${JSON.stringify(filters)}|${transactions.length}|${transactions[0]?.id}`;
  const [last, setLast] = useState(shape);
  const [changing, setChanging] = useState(false);
  if (last !== shape) {
    setLast(shape);
    setChanging(true);
  }
  useEffect(() => {
    if (!changing) return;
    const timer = setTimeout(() => setChanging(false), 350);
    return () => clearTimeout(timer);
  }, [changing, shape]);

  // The categories you use most, as shortcuts. Any other one you filter by joins them.
  const counts = new Map<CategoryId, number>();
  for (const t of transactions) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
  const common = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => id);
  const shortcuts = filters.category === 'all' || common.includes(filters.category) ? common : [filters.category, ...common];
  const set = (change: Partial<Filters>) => setFilters((f) => ({ ...f, ...change }));

  const renderItem = ({ item }: { item: Item }) => (
    <Animated.View entering={changing ? APPEAR : undefined} exiting={VANISH}>
      {'t' in item ? (
        <Animated.View style={[styles.row, item.first && styles.first, item.last && styles.last, BLEND]}>
          {item.first ? null : <Divider />}
          <TransactionRow transaction={item.t} />
        </Animated.View>
      ) : (
        <View style={styles.day}>
          <Txt accessibilityRole="header" style={styles.dayText}>
            {item.day}
          </Txt>
          <Roll style={styles.dayTotal}>{money(item.total, { cents: true })}</Roll>
        </View>
      )}
    </Animated.View>
  );

  return (
    <Animated.View style={[styles.root, BLEND]}>
      <View style={styles.column}>
        <ScreenHeader
          title="Transactions"
          action={{
            icon: 'download-outline',
            label: 'Export these transactions',
            disabled: visible.length === 0,
            onPress: () => shareText(`transactions-${isoDate(new Date())}.csv`, transactionsCsv(visible)),
          }}
        />
        <Animated.View style={[styles.search, BLEND]}>
          <Icon name="search" size={19} color={c.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search transactions"
            accessibilityLabel="Search transactions"
            placeholderTextColor={c.textSecondary}
            selectionColor={c.accent}
            keyboardAppearance={dark ? 'dark' : 'light'}
            returnKeyType="search"
            style={[styles.input, webOutline]}
          />
          {query ? (
            <Animated.View entering={APPEAR} exiting={VANISH}>
              <Tap hitSlop={12} onPress={() => setQuery('')} accessibilityLabel="Clear search">
                <Icon name="close-circle" size={20} color={c.textSecondary} />
              </Tap>
            </Animated.View>
          ) : null}
          <Tap hitSlop={12} onPress={() => setFiltering(true)} accessibilityLabel={filtered ? 'Change filters. Some are on.' : 'Filter transactions'}>
            <Icon name="options-outline" size={22} color={filtered ? c.accent : c.ink} />
          </Tap>
        </Animated.View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.chipRow} contentContainerStyle={styles.chips}>
          <Chip onCard={false} label="All" active={!filtered} onPress={() => setFilters(NO_FILTERS)} />
          <Chip onCard={false} label="Pending" active={filters.status === 'pending'} onPress={() => set({ status: filters.status === 'pending' ? 'all' : 'pending' })} />
          {shortcuts.map((id) => (
            <Animated.View key={id} entering={APPEAR} exiting={VANISH} layout={REFLOW}>
              <Chip onCard={false} label={categories[id].name} active={filters.category === id} onPress={() => set({ category: filters.category === id ? 'all' : id })} />
            </Animated.View>
          ))}
        </ScrollView>
        <Loaded style={{ flex: 1 }}>
          <Animated.FlatList
            data={items}
            keyExtractor={(item) => item.key}
            renderItem={renderItem}
            itemLayoutAnimation={changing ? REFLOW : undefined}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            initialNumToRender={14}
            contentContainerStyle={{ paddingBottom: bottom }}
            ListEmptyComponent={
              <Animated.View entering={APPEAR} exiting={VANISH} style={styles.empty}>
                <Txt style={styles.emptyText}>{transactions.length ? 'No transactions match.' : 'No transactions yet.'}</Txt>
                {filtered || query ? (
                  <Link
                    label="Show all"
                    onPress={() => {
                      setQuery('');
                      setFilters(NO_FILTERS);
                    }}
                  />
                ) : null}
              </Animated.View>
            }
          />
        </Loaded>
      </View>

      <Sheet visible={filtering} title="Filter" onClose={() => setFiltering(false)}>
        <Txt style={styles.group}>Status</Txt>
        <OptionList options={STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))} value={filters.status} onChange={(status) => set({ status })} />
        <Txt style={styles.group}>Account</Txt>
        <OptionList
          options={[{ value: 'all', label: 'All accounts' }, ...accounts.map((a) => ({ value: a.id, label: `${a.institution} ${a.name}${a.mask ? ` ${a.mask}` : ''}` }))]}
          value={filters.account}
          onChange={(account) => set({ account })}
        />
        <Txt style={styles.group}>Category</Txt>
        <OptionList
          options={[{ value: 'all' as const, label: 'All categories' }, ...categoryIds.map((id) => ({ value: id, label: categories[id].name }))]}
          value={filters.category}
          onChange={(category) => set({ category })}
        />
        {tags.length ? (
          <>
            <Txt style={styles.group}>Tag</Txt>
            <OptionList options={[{ value: 'all', label: 'Any tag' }, ...tags.map((tag) => ({ value: tag, label: `#${tag}` }))]} value={filters.tag} onChange={(tag) => set({ tag })} />
          </>
        ) : null}
        <PrimaryButton label={`Show ${visible.length} ${visible.length === 1 ? 'transaction' : 'transactions'}`} onPress={() => setFiltering(false)} style={{ marginTop: Spacing.xl }} />
        <View style={styles.clear}>
          <Link label="Clear filters" disabled={!filtered} onPress={() => setFilters(NO_FILTERS)} />
        </View>
      </Sheet>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    column: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.md,
      backgroundColor: c.card,
      borderRadius: Radius.pill,
      paddingHorizontal: Spacing.lg,
      marginHorizontal: Spacing.lg,
      height: 50,
    },
    input: { flex: 1, minWidth: 0, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 16, color: c.ink, paddingVertical: 0, height: '100%' },
    chipRow: { flexGrow: 0 },
    chips: { gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
    day: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: Spacing.xl, marginTop: Spacing.lg, marginBottom: Spacing.sm },
    dayText: { fontSize: 15.5, fontWeight: '700' },
    dayTotal: { fontSize: 14.5, color: c.textSecondary },
    row: { marginHorizontal: Spacing.lg, backgroundColor: c.card, overflow: 'hidden' },
    first: { borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg },
    last: { borderBottomLeftRadius: Radius.lg, borderBottomRightRadius: Radius.lg },
    empty: { alignItems: 'center', gap: Spacing.md, marginTop: Spacing.xxl },
    emptyText: { fontSize: 15, color: c.textSecondary },
    group: { fontSize: 14, fontWeight: '600', color: c.textSecondary, marginTop: Spacing.lg, marginBottom: Spacing.xs },
    clear: { alignItems: 'center', marginTop: Spacing.lg },
  }),
);
