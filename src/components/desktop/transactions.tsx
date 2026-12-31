import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View, type FlatList } from 'react-native';
import Animated from 'react-native-reanimated';

import { Box, Button, Dim, Named, Pill, Press, RowLine, Select, TableCell, useKit, useRoom } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { TransactionPanel } from '@/components/desktop/transaction-panel';
import { Tap } from '@/components/tap';
import { Icon, Roll, SwapText, Txt, webOutline } from '@/components/text';
import { describeTransaction, Strike, TransactionIcon } from '@/components/transaction-row';
import { Link } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { byDay, matches, NO_FILTERS, type Filters, type Item } from '@/data/filter';
import { useFinance } from '@/data/finance';
import { categories, categoryIds, isInflow, type CategoryId, type Transaction } from '@/data/types';
import { transactionsCsv } from '@/lib/csv';
import { isoDate, money } from '@/lib/format';
import { APPEAR, BLEND, REFLOW, VANISH } from '@/lib/motion';
import { shareText } from '@/lib/share-file';
import { makeStyles, useTheme } from '@/lib/theme';
import { transition } from '@/lib/view-transition';

export function Transactions() {
  'use no memo'; // The compiler can't see `categories` being filled in once your data has loaded.
  const styles = useStyles();
  const kit = useKit();
  const { c, dark } = useTheme();
  const { roomy, spacious } = useRoom();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const { accounts, tags, transactions } = useFinance();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [picked, setPicked] = useState<string | null>(params.id ?? null);
  // Another screen can open this one on a transaction while it is already showing.
  const [asked, setAsked] = useState(params.id);
  if (params.id !== asked) {
    setAsked(params.id);
    if (params.id) setPicked(params.id);
  }

  const filtered = Object.values(filters).some((v) => v !== 'all');
  const visible = transactions.filter((t) => matches(t, query.trim().toLowerCase(), filters));
  const items = byDay(visible);
  const chosen = transactions.find((t) => t.id === picked) ?? (roomy ? visible[0] : undefined);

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

  // Opened on a transaction further down, the list starts there.
  const list = useRef<FlatList<Item>>(null);
  const [start] = useState(() => (params.id ? items.findIndex((i) => i.key === params.id) : -1));
  useEffect(() => {
    if (start < 8) return;
    const frame = requestAnimationFrame(() => list.current?.scrollToIndex({ index: start, viewPosition: 0.3, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [start]);

  const pick = (id: string) => {
    if (id === chosen?.id && picked) return;
    const show = () => {
      setPicked(id);
      // Keeps the address in step, so a reload or a shared link opens the same one.
      router.setParams({ id });
    };
    // In a narrow window the panel itself slides in, which is movement enough.
    if (!roomy) return show();
    transition('pick', show, {
      carry: [
        [`icon-${id}`, 'picked-icon'],
        [`amount-${id}`, 'picked-amount'],
      ],
    });
  };
  const close = () => {
    setPicked(null);
    router.setParams({ id: undefined });
  };

  // The categories you use most, as shortcuts.
  const counts = new Map<CategoryId, number>();
  for (const t of transactions) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
  const common = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);
  const set = (change: Partial<Filters>) => setFilters((f) => ({ ...f, ...change }));
  const flip = <K extends keyof Filters>(key: K, value: Filters[K]) => set({ [key]: filters[key] === value ? 'all' : value } as Partial<Filters>);

  const renderItem = ({ item, index }: { item: Item; index: number }) => (
    <Animated.View entering={changing ? APPEAR : undefined} exiting={VANISH}>
      {'t' in item ? (
        <Animated.View style={[styles.card, item.last && styles.last, BLEND]}>
          <RowLine />
          <Line t={item.t} on={item.t.id === chosen?.id} spacious={spacious} onPress={() => pick(item.t.id)} />
        </Animated.View>
      ) : (
        <Animated.View style={[styles.card, styles.day, index === 0 && { marginTop: 0 }, BLEND]}>
          <Txt role="heading" aria-level={2} style={{ fontSize: 15, fontWeight: '700' }}>
            {item.day}
          </Txt>
          <Roll style={[kit.small, { color: c.textSecondary }]}>{money(item.total, { cents: true })}</Roll>
        </Animated.View>
      )}
    </Animated.View>
  );

  return (
    <Page
      title="Transactions"
      fixed
      side={
        <SideOfList transaction={chosen} open={picked !== null} onClose={close} onPick={pick} />
      }>
      <View style={[kit.tools, { marginBottom: 10 }]}>
        <Box onCard={false} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260 }}>
          <Icon name="search" size={19} color={c.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search by name, note or tag"
            accessibilityLabel="Search transactions"
            placeholderTextColor={c.textSecondary}
            selectionColor={c.accent}
            keyboardAppearance={dark ? 'dark' : 'light'}
            style={[kit.input, webOutline]}
          />
          {/* Not worth the room until it says something about what you asked for. */}
          {query || filtered ? <SwapText style={[kit.dim, kit.small]}>{`${visible.length.toLocaleString('en-US')} ${visible.length === 1 ? 'transaction' : 'transactions'}`}</SwapText> : null}
          {query ? (
            <Tap hitSlop={12} onPress={() => setQuery('')} accessibilityLabel="Clear search">
              <Icon name="close-circle" size={19} color={c.textSecondary} />
            </Tap>
          ) : null}
        </Box>
        <Select
          label="Account"
          onCard={false}
          style={{ width: 170 }}
          value={filters.account}
          onChange={(account) => set({ account })}
          options={[{ value: 'all', label: 'All accounts' }, ...accounts.map((a) => ({ value: a.id, label: `${a.institution} ${a.name}${a.mask ? ` ${a.mask}` : ''}` }))]}
        />
        <Select
          label="Category"
          onCard={false}
          style={{ width: 170 }}
          value={filters.category}
          onChange={(category) => set({ category })}
          options={[{ value: 'all', label: 'All categories' }, ...categoryIds.map((id) => ({ value: id, label: categories[id].name }))]}
        />
        {tags.length ? (
          <Select label="Tag" onCard={false} style={{ width: 130 }} value={filters.tag} onChange={(tag) => set({ tag })} options={[{ value: 'all', label: 'Any tag' }, ...tags.map((tag) => ({ value: tag, label: `#${tag}` }))]} />
        ) : null}
        <Button label="Export" icon="download-outline" quiet disabled={!visible.length} onPress={() => shareText(`transactions-${isoDate(new Date())}.csv`, transactionsCsv(visible))} style={{ minHeight: 44, paddingHorizontal: 18 }} />
      </View>
      <View style={kit.tools}>
        <Pill label="All" on={!filtered} onPress={() => setFilters(NO_FILTERS)} />
        <Pill label="Pending" on={filters.status === 'pending'} onPress={() => flip('status', 'pending')} />
        <Pill label="Not reviewed" on={filters.status === 'unreviewed'} onPress={() => flip('status', 'unreviewed')} />
        <Pill label="Ignored" on={filters.status === 'ignored'} onPress={() => flip('status', 'ignored')} />
        {common.map((id) => (
          <Pill key={id} label={categories[id].name} on={filters.category === id} onPress={() => flip('category', id)} />
        ))}
      </View>
      <Animated.FlatList
        ref={list}
        data={items}
        extraData={`${chosen?.id}|${spacious}`}
        keyExtractor={(item) => item.key}
        renderItem={renderItem}
        itemLayoutAnimation={changing ? REFLOW : undefined}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={20}
        onScrollToIndexFailed={({ averageItemLength, index }) => list.current?.scrollToOffset({ offset: averageItemLength * index - 200, animated: false })}
        style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={{ paddingBottom: 32 }}
        ListEmptyComponent={
          <Animated.View entering={APPEAR} exiting={VANISH} style={styles.empty}>
            <Dim>{transactions.length ? 'No transactions match.' : 'No transactions yet.'}</Dim>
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
    </Page>
  );
}

function SideOfList({ transaction, open, onClose, onPick }: { transaction?: Transaction; open: boolean; onClose: () => void; onPick: (id: string) => void }) {
  // Keeps the last one on the panel while it slides away.
  const [kept, setKept] = useState(transaction);
  if (transaction && kept !== transaction) setKept(transaction);
  return <TransactionPanel transaction={transaction ?? kept} open={open && !!transaction} onClose={onClose} onPick={onPick} />;
}

function Line({ t, on, spacious, onPress }: { t: Transaction; on: boolean; spacious: boolean; onPress: () => void }) {
  const styles = useKit();
  const { c } = useTheme();
  const inflow = isInflow(t);
  const ignored = t.ignore === 'all';
  return (
    <Press on={on} aria-current={on ? 'true' : undefined} onPress={onPress} style={[styles.row, { marginVertical: 2 }]}>
      <TableCell flex={5}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Named
            left={
              <View nativeID={`icon-${t.id}`}>
                <TransactionIcon transaction={t} size={36} />
              </View>
            }
            name={t.merchant}
          />
          {t.reviewed ? null : (
            <Animated.View entering={APPEAR} exiting={VANISH} accessible accessibilityLabel="Not reviewed" style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.accent }} />
          )}
        </View>
      </TableCell>
      <TableCell flex={4}>
        <SwapText numberOfLines={1} style={[styles.dim, { fontSize: 14.5 }]}>
          {describeTransaction(t)}
        </SwapText>
      </TableCell>
      {spacious ? (
        <TableCell flex={3}>
          <Dim lines={1} style={{ fontSize: 14.5 }}>
            {t.account}
          </Dim>
        </TableCell>
      ) : null}
      <View style={{ width: 104, alignItems: 'flex-end' }}>
        <View nativeID={`amount-${t.id}`}>
          <Roll style={[styles.amount, { color: ignored ? c.textSecondary : inflow ? c.positive : c.ink }]}>{`${inflow ? '+' : ''}${money(Math.abs(t.amount), { cents: true })}`}</Roll>
          <Strike on={ignored} />
        </View>
      </View>
    </Press>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: { backgroundColor: c.card, paddingHorizontal: 8 },
    day: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingHorizontal: 22, paddingTop: 14, paddingBottom: 10, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg },
    last: { paddingBottom: 6, borderBottomLeftRadius: Radius.lg, borderBottomRightRadius: Radius.lg },
    empty: { alignItems: 'center', gap: 12, marginTop: 60 },
  }),
);
