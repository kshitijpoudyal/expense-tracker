import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Bars, Donut, Legend, niceTicks } from '@/components/charts';
import { Badge, Column, Columns, Dim, Figure, GAP, Head, MonthBars, Named, Panel, Press, RoundButton, RowLine, Select, TableCell, TableHead, useKit } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { useGo } from '@/components/desktop/shell';
import { Icon, Roll, Swap, SwapText, Txt } from '@/components/text';
import { EmptyRow, Link, ProgressBar, Segmented, Toggle } from '@/components/ui';
import type { Bucket } from '@/data/compute';
import { PERIODS, useFinance, type Period } from '@/data/finance';
import { describeSlice, SLICE_MONTHS, sliceMonths, sortSlice, SORTS, spentBetween, type Sort } from '@/data/slice';
import { isInflow, type IconName } from '@/data/types';
import { transactionsCsv } from '@/lib/csv';
import { addDays, compactMoney, isoDate, money, monthLong, monthShort, parseDate, shortDate } from '@/lib/format';
import { REFLOW, ROW_IN, VANISH } from '@/lib/motion';
import { shareText } from '@/lib/share-file';
import { makeStyles, useTheme } from '@/lib/theme';
import { transition } from '@/lib/view-transition';

const whole = (value: number) => money(value, { cents: false });
const BREAKDOWNS = ['Categories', 'Tags'] as const;
const PLOT = 220;
const AXIS = 46;
/** How many purchases to list before the rest is asked for. */
const FIRST = 6;

/** What the smaller card looks into: a category, `income`, `spending` (all but bills), or a tag. */
type Inside = { id: string; name?: string };

const DAY_WORDS: Record<Period, string> = { Week: 'week', Month: 'month', Quarter: 'quarter', Year: 'year' };

/** The period in words: "December", "Week of Dec 27", "Q4 2026". */
function nameOf(period: Period, bucket: Bucket) {
  const start = parseDate(bucket.start);
  if (period === 'Month') return monthLong(start);
  if (period === 'Week') return `Week of ${bucket.label}`;
  if (period === 'Quarter') return `${bucket.label} ${start.getFullYear()}`;
  return bucket.label;
}

export function Spending() {
  const kit = useKit();
  const params = useLocalSearchParams<{ in?: string; name?: string; month?: string }>();
  const { periods, tags, transactions } = useFinance();
  const [period, setPeriod] = useState<Period>('Month');
  // Null selects the most recent bar, so switching period never leaves a stale index.
  const [picked, setPicked] = useState<number | null>(null);
  const [includeBills, setIncludeBills] = useState(true);
  const [breakdown, setBreakdown] = useState<(typeof BREAKDOWNS)[number]>('Categories');
  // The category under the pointer, on the ring or in the table.
  const [hovered, setHovered] = useState<string | null>(null);
  const [inside, setInside] = useState<Inside | null>(params.in ? { id: params.in, name: params.name } : null);
  const [month, setMonth] = useState(() => Math.min(Math.max(Number(params.month ?? SLICE_MONTHS - 1) || 0, 0), SLICE_MONTHS - 1));

  const series = periods[period];
  const selected = picked !== null && picked < series.length ? picked : series.length - 1;
  const current = series[selected];
  const before = series[selected - 1] as Bucket | undefined;
  const newest = selected === series.length - 1;

  const rows = current.byCategory.filter((b) => includeBills || b.category.id !== 'bills');
  const total = rows.reduce((t, b) => t + b.amount, 0);
  const highlighted = rows.find((b) => b.category.id === hovered);

  // A period that isn't over is compared with as many days of the one before.
  const days = Math.round((parseDate(current.end).getTime() - parseDate(current.start).getTime()) / 86_400_000);
  const until = before && newest ? isoDate(addDays(parseDate(before.start), days)) : undefined;
  const compared = before ? spentBetween(transactions, before.start, until && until < before.end ? until : before.end) : null;

  /** Opens a slice where the ring is, starting at the selected month when it is one of the last six. */
  const look = (next: Inside) => {
    const back = period === 'Month' ? series.length - 1 - selected : 0;
    transition(
      'pick',
      () => {
        setMonth(back < SLICE_MONTHS ? SLICE_MONTHS - 1 - back : SLICE_MONTHS - 1);
        setInside(next);
        setHovered(null);
      },
      { carry: [[`slice-${next.id}`, 'picked-slice']] },
    );
  };
  const leave = () => transition('pick', () => setInside(null), { carry: inside ? [['picked-slice', `slice-${inside.id}`]] : [] });

  return (
    <Page title="Spending">
      <View style={{ width: 380, marginBottom: GAP }}>
        <Segmented
          options={PERIODS}
          value={period}
          onChange={(p) => {
            setPeriod(p);
            setPicked(null);
          }}
        />
      </View>
      <Columns>
        <Column span={8}>
          <InAndOut
            period={period}
            series={series}
            selected={selected}
            onSelect={(i) => {
              setPicked(i);
              const back = series.length - 1 - i;
              if (period === 'Month' && back < SLICE_MONTHS) setMonth(SLICE_MONTHS - 1 - back);
            }}
          />
        </Column>
        <Column span={4}>
          <Figures title={`${nameOf(period, current)}${newest ? ' so far' : ''}`} current={current} onLook={look} />
        </Column>
      </Columns>

      <Columns style={{ marginTop: GAP, alignItems: 'flex-start' }}>
        <Column span={4} style={{ alignSelf: 'stretch' }}>
          {inside ? (
            <Look key={`${inside.id}-${inside.name}`} inside={inside} month={month} onMonth={setMonth} onLeave={leave} />
          ) : (
            <Ring rows={rows} total={total} highlighted={highlighted} when={nameOf(period, current)} onHover={setHovered} onLook={look} includeBills={includeBills} onIncludeBills={setIncludeBills} />
          )}
        </Column>
        <Column span={8} style={{ alignSelf: 'stretch' }}>
          <Panel list fill label="Where it went">
            <Head title={breakdown} list>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                {before && breakdown === 'Categories' ? (
                  <SwapText style={[kit.dim, kit.small]} numberOfLines={1}>
                    {newest ? `Change is against the same days of the ${DAY_WORDS[period]} before` : `Change is against ${nameOf(period, before)}`}
                  </SwapText>
                ) : null}
                {tags.length ? (
                  <View style={{ width: 200 }}>
                    <Segmented options={BREAKDOWNS} value={breakdown} onChange={setBreakdown} />
                  </View>
                ) : null}
              </View>
            </Head>
            <Swap id={breakdown}>
              {breakdown === 'Categories' ? (
                <ShareTable
                  rows={rows.map((b) => ({ id: b.category.id, icon: b.category.icon, name: b.category.name, color: b.category.color, amount: b.amount, change: compared ? b.amount - (compared.get(b.category.id) ?? 0) : null }))}
                  total={total}
                  of="spend"
                  selected={inside?.id ?? null}
                  hovered={hovered}
                  onHover={setHovered}
                  onLook={(id) => look({ id })}
                  empty="No spending in this period."
                />
              ) : (
                <ShareTable
                  rows={current.byTag.map((t) => ({ id: t.tag, icon: 'pricetag-outline', name: `#${t.tag}`, amount: t.amount, change: null }))}
                  total={current.byTag.reduce((t, b) => t + b.amount, 0)}
                  of="tagged spend"
                  selected={inside?.id === 'tag' ? (inside.name ?? null) : null}
                  hovered={null}
                  onHover={() => {}}
                  onLook={(name) => look({ id: 'tag', name })}
                  empty="No tagged spending in this period. Add tags from a transaction."
                />
              )}
            </Swap>
          </Panel>
        </Column>
      </Columns>
    </Page>
  );
}

function InAndOut({ period, series, selected, onSelect }: { period: Period; series: Bucket[]; selected: number; onSelect: (i: number) => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  const peak = Math.max(1, ...series.flatMap((s) => [Math.abs(s.income), Math.abs(s.spend)]));
  return (
    <Panel fill label="Money in and out">
      <Head title="Money in and out">
        <Legend
          items={[
            { color: c.second, label: 'Income' },
            { color: c.accent, label: 'Spending' },
          ]}
        />
      </Head>
      <Swap id={period} style={{ marginTop: 18 }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 4, height: PLOT }}>
          {niceTicks(0, peak).map((t) => (
            <View key={t} style={[styles.tick, { bottom: (t / peak) * PLOT }]}>
              <Txt style={styles.tickText}>{compactMoney(t)}</Txt>
              <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
            </View>
          ))}
        </View>
        <View style={{ marginLeft: AXIS }}>
          <Bars
            wide
            bars={series.map((s) => ({ label: s.label, values: [s.income, s.spend] }))}
            colors={[c.second, c.accent]}
            selected={selected}
            onSelect={onSelect}
            height={PLOT}
            describe={(b) => `${b.label}: ${whole(b.values[0])} income, ${whole(b.values[1])} spent`}
          />
        </View>
      </Swap>
    </Panel>
  );
}

function Figures({ title, current, onLook }: { title: string; current: Bucket; onLook: (inside: Inside) => void }) {
  const styles = useKit();
  const { c } = useTheme();
  const net = current.income - current.spend;
  const verdict =
    current.income <= 0
      ? 'Nothing came in'
      : net < 0
        ? `You spent ${Math.round((-net / current.income) * 100)}% more than you earned`
        : `${Math.round((net / current.income) * 100)}% of what came in`;
  return (
    <Panel fill label={title}>
      <Head title={title} />
      <SwapText containerStyle={{ marginTop: 14 }} style={styles.dim}>
        {net >= 0 ? 'Kept' : 'Overspent'}
      </SwapText>
      <Roll style={[styles.big, { color: net >= 0 ? c.ink : c.warning }]}>{whole(Math.abs(net))}</Roll>
      <SwapText style={[styles.dim, styles.small]}>{verdict}</SwapText>
      <View style={{ marginTop: 16 }}>
        <Figure line label="Income" value={whole(current.income)} onPress={() => onLook({ id: 'income' })} />
        <Figure line label="Total spend" value={whole(current.spend)} />
        <Figure quiet label="Bills" value={whole(current.bills)} onPress={() => onLook({ id: 'bills' })} />
        <Figure quiet label="Everything but bills" value={whole(current.spend - current.bills)} onPress={() => onLook({ id: 'spending' })} />
      </View>
    </Panel>
  );
}

function Ring({
  rows,
  total,
  highlighted,
  when,
  onHover,
  onLook,
  includeBills,
  onIncludeBills,
}: {
  rows: Bucket['byCategory'];
  total: number;
  highlighted?: Bucket['byCategory'][number];
  when: string;
  onHover: (id: string | null) => void;
  onLook: (inside: Inside) => void;
  includeBills: boolean;
  onIncludeBills: (on: boolean) => void;
}) {
  const styles = useKit();
  const { tone } = useTheme();
  return (
    <Panel fill label="Share of spending">
      <Head title="Where it went" />
      <View style={{ alignItems: 'center', marginTop: 12 }} onPointerLeave={() => onHover(null)}>
        <Donut
          size={250}
          stroke={28}
          data={rows.map((b) => ({ id: b.category.id, value: b.amount, color: tone(b.category.color) }))}
          selected={highlighted?.category.id ?? null}
          onHover={onHover}
          onSelect={(id) => onLook({ id })}>
          <SwapText style={[styles.dim, styles.small, { textAlign: 'center' }]} numberOfLines={1}>
            {highlighted?.category.name ?? 'Total spend'}
          </SwapText>
          <Roll style={[styles.mid, { fontSize: 28, lineHeight: 36 }]}>{whole(highlighted?.amount ?? total)}</Roll>
          <SwapText style={[styles.dim, styles.small, { textAlign: 'center' }]}>{highlighted ? `${Math.round((highlighted.amount / (total || 1)) * 100)}%` : when}</SwapText>
        </Donut>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 }}>
        <Txt style={{ fontSize: 15, fontWeight: '600' }}>Include bills</Txt>
        <Toggle label="Include bills" value={includeBills} onValueChange={onIncludeBills} />
      </View>
    </Panel>
  );
}

type Share = { id: string; icon: IconName; name: string; color?: string; amount: number; change: number | null };

function ShareTable({
  rows,
  total,
  of,
  selected,
  hovered,
  onHover,
  onLook,
  empty,
}: {
  rows: Share[];
  total: number;
  of: string;
  selected: string | null;
  hovered: string | null;
  onHover: (id: string | null) => void;
  onLook: (id: string) => void;
  empty: string;
}) {
  const styles = useKit();
  const { c, tone } = useTheme();
  const most = Math.max(1, ...rows.map((r) => r.amount));
  if (!rows.length) return <EmptyRow>{empty}</EmptyRow>;
  return (
    <View role="table" onPointerLeave={() => onHover(null)}>
      <TableHead cells={[{ label: 'Name', flex: 32 }, { label: `Share of ${of}`, flex: 28 }, { label: 'Percent', flex: 8, hidden: true }, { label: rows.some((r) => r.change !== null) ? 'Change' : ' ', flex: 16, end: true }, { label: 'Spent', flex: 16, end: true }]} />
      {rows.map((r) => (
        <Animated.View key={r.id} role="row" entering={ROW_IN} exiting={VANISH} layout={REFLOW}>
          <RowLine />
          <Press on={r.id === selected} rest={r.id === hovered ? c.background : undefined} onHoverIn={() => onHover(r.id)} onPress={() => onLook(r.id)} style={[styles.row, { marginVertical: 2, paddingVertical: 7 }]}>
            <TableCell flex={32}>
              <Named
                left={
                  <View nativeID={`slice-${r.id}`}>
                    <Badge icon={r.icon} tint={r.color} />
                  </View>
                }
                name={r.name}
              />
            </TableCell>
            <TableCell flex={28}>
              <ProgressBar clear value={r.amount / most} color={r.color ? tone(r.color) : c.accent} />
            </TableCell>
            <TableCell flex={8}>
              <Dim style={{ fontSize: 14.5 }}>{`${Math.round((r.amount / (total || 1)) * 100)}%`}</Dim>
            </TableCell>
            <TableCell flex={16} end>
              {r.change === null ? null : <Dim lines={1} style={{ fontSize: 14.5 }}>{Math.round(r.change) === 0 ? 'Same' : `${whole(Math.abs(r.change))} ${r.change > 0 ? 'more' : 'less'}`}</Dim>}
            </TableCell>
            <TableCell flex={16} end>
              <Roll style={styles.amount}>{whole(r.amount)}</Roll>
            </TableCell>
          </Press>
        </Animated.View>
      ))}
    </View>
  );
}

/** One slice of your money, in the place of the ring: six months of it, and what it was spent on. */
function Look({ inside, month, onMonth, onLeave }: { inside: Inside; month: number; onMonth: (month: number) => void; onLeave: () => void }) {
  const styles = useKit();
  const { c } = useTheme();
  const go = useGo();
  const { budgets, transactions } = useFinance();
  const [sort, setSort] = useState<Sort>('Newest');
  const [all, setAll] = useState(false);
  const slice = describeSlice(inside.id, inside.name);
  const months = sliceMonths(slice, transactions);
  const current = months[month];
  const sorted = sortSlice(slice, current.items, sort);
  const limit = budgets.find((b) => b.category === slice.category)?.limit ?? null;
  const count = current.items.length;

  return (
    <Panel fill label={slice.title}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: -8, marginBottom: 4 }}>
        <Press feel="button" onPress={onLeave} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 8, marginLeft: -8, borderRadius: 10 }}>
          <Icon name="arrow-back" size={18} color={c.accent} />
          <Txt style={{ fontSize: 14.5, fontWeight: '600', color: c.accent }}>All categories</Txt>
        </Press>
        <RoundButton
          plain
          icon="download-outline"
          label="Export these"
          disabled={!count}
          onPress={() => shareText(`${slice.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${isoDate(current.start).slice(0, 7)}.csv`, transactionsCsv(sorted))}
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View nativeID="picked-slice">
          <Badge icon={slice.icon} tint={slice.color} size={52} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt role="heading" aria-level={2} numberOfLines={1} style={styles.h2}>
            {slice.title}
          </Txt>
          <SwapText style={[styles.dim, styles.small]}>{`${count} ${count === 1 ? 'transaction' : 'transactions'} in ${monthLong(current.start)}`}</SwapText>
        </View>
      </View>
      <Roll style={[styles.big, { marginTop: 12, marginBottom: 8 }]}>{whole(current.total)}</Roll>
      <MonthBars bars={months.map((m) => ({ label: monthShort(m.start), value: m.total, text: compactMoney(m.total) }))} selected={month} onSelect={onMonth} limit={limit} />
      {limit ? <Dim small style={{ marginTop: 6 }}>{`The dashed line is your limit, ${whole(limit)} a month.`}</Dim> : null}
      {count > 1 ? <Select onCard label="Sort by" value={sort} onChange={setSort} options={SORTS.map((s) => ({ value: s, label: `${s} first` }))} style={{ width: 150, height: 38, marginTop: 16 }} /> : null}
      <View style={{ marginHorizontal: -14, marginTop: 8 }}>
        {count ? null : <EmptyRow>Nothing here this month.</EmptyRow>}
        {(all ? sorted : sorted.slice(0, FIRST)).map((t) => (
          <Press key={t.id} onPress={() => go({ pathname: '/transactions', params: { id: t.id } })} style={[styles.row, { minHeight: 48, paddingVertical: 6 }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt numberOfLines={1} style={{ fontSize: 15, fontWeight: '600' }}>
                {t.merchant}
              </Txt>
              <Dim small>{`${shortDate(t.date)}${t.splits.length ? ', part of a split' : t.ignore === 'all' ? ', ignored' : ''}`}</Dim>
            </View>
            <Txt style={[styles.amount, { color: t.ignore === 'all' ? c.textSecondary : isInflow(t) ? c.positive : c.ink }]}>{money(Math.abs(slice.part(t) || t.amount), { cents: true })}</Txt>
          </Press>
        ))}
        {sorted.length > FIRST ? <Link label={all ? 'Show fewer' : `Show all ${sorted.length}`} onPress={() => setAll(!all)} style={{ alignSelf: 'flex-start', padding: 14 }} /> : null}
      </View>
    </Panel>
  );
}

const useStyles = makeStyles((c) => ({
  tick: { position: 'absolute', left: 0, right: 0, height: 0, flexDirection: 'row', alignItems: 'center' } as const,
  tickText: { width: AXIS, fontSize: 11.5, lineHeight: 18, color: c.textSecondary, fontVariant: ['tabular-nums'] as 'tabular-nums'[] },
}));
