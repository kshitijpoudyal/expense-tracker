import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Column, Columns, Dim, GAP, Head, Named, Panel, Press, RoundButton, useKit } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { useGo } from '@/components/desktop/shell';
import { Roll, Swap, SwapText, Txt } from '@/components/text';
import { TransactionIcon } from '@/components/transaction-row';
import { Avatar, EmptyRow, Segmented } from '@/components/ui';
import { following } from '@/data/compute';
import { useFinance } from '@/data/finance';
import { isInflow, type Recurring as Charge, type Transaction } from '@/data/types';
import { addDays, addMonths, DAYS, isoDate, money, monthLong, monthShort, parseDate, relativeDue } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { BLEND, REFLOW, ROW_IN, VANISH } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

const KINDS = ['All', 'Subscriptions', 'Bills'] as const;
/** How far back the calendar goes. */
const BACK = 5;
/** More than this many on one day are counted instead of listed. */
const FIT = 2;

type Entry = { key: string; name: string; amount: number; approximate?: boolean; paid?: Transaction; charge?: Charge };

const sum = (list: { amount: number }[]) => list.reduce((t, r) => t + r.amount, 0);
const whole = (value: number) => money(value, { cents: false });

export function Recurring() {
  const { recurring } = useFinance();
  const [kind, setKind] = useState<(typeof KINDS)[number]>('All');
  // The one under the pointer, in the calendar or in the list.
  const [hovered, setHovered] = useState<string | null>(null);
  const shown = recurring.filter((r) => kind === 'All' || r.kind === (kind === 'Bills' ? 'bill' : 'subscription'));
  const soon = shown.filter((r) => r.dueIn <= 7);
  const later = shown.filter((r) => r.dueIn > 7);

  return (
    <Page title="Recurring">
      <View style={{ width: 340, marginBottom: GAP }}>
        <Segmented options={KINDS} value={kind} onChange={setKind} />
      </View>
      <Columns>
        <Column span={8}>
          <Calendar charges={shown} kind={kind} hovered={hovered} onHover={setHovered} />
        </Column>
        <Column span={4}>
          <Totals />
          <Panel list fill label="What is due">
            <Due title="Due in the next 7 days" charges={soon} hovered={hovered} onHover={setHovered} />
            <Due title="Later" charges={later} hovered={hovered} onHover={setHovered} />
          </Panel>
        </Column>
      </Columns>
    </Page>
  );
}

function Totals() {
  const styles = useKit();
  const { recurring } = useFinance();
  const subscriptions = recurring.filter((r) => r.kind === 'subscription');
  const bills = recurring.filter((r) => r.kind === 'bill');
  return (
    <Panel label="Totals">
      <View style={{ flexDirection: 'row', gap: 20 }}>
        {(
          [
            ['Subscriptions', subscriptions],
            ['Bills', bills],
          ] as const
        ).map(([label, list]) => (
          <View key={label} style={{ flex: 1, minWidth: 0 }}>
            <Dim>{label}</Dim>
            <Roll style={styles.mid}>{whole(sum(list))}</Roll>
            <Dim small>{`${list.length} active`}</Dim>
          </View>
        ))}
      </View>
    </Panel>
  );
}

function Due({ title, charges, hovered, onHover }: { title: string; charges: Charge[]; hovered: string | null; onHover: (name: string | null) => void }) {
  const styles = useKit();
  const { c } = useTheme();
  return (
    <Animated.View layout={REFLOW} style={{ paddingBottom: 10 }}>
      <Head title={title} list>
        <Roll style={[styles.amount, { color: c.textSecondary }]}>{whole(sum(charges))}</Roll>
      </Head>
      {charges.length ? null : <EmptyRow>Nothing here.</EmptyRow>}
      {charges.map((r) => (
        <Animated.View key={r.id} entering={ROW_IN} exiting={VANISH} layout={REFLOW} onPointerEnter={() => onHover(r.name)} onPointerLeave={() => onHover(null)}>
          <Animated.View style={[styles.row, { backgroundColor: hovered === r.name ? c.background : `${c.background}00` }, BLEND]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Named left={<Avatar label={r.name} color={r.color} size={40} />} name={r.name} note={when(r.dueIn)} />
            </View>
            <Txt style={styles.amount}>{`${r.approximate ? '~' : ''}${money(r.amount)}`}</Txt>
          </Animated.View>
        </Animated.View>
      ))}
    </Animated.View>
  );
}

function when(dueIn: number) {
  const day = addDays(new Date(), dueIn);
  return `${monthShort(day)} ${day.getDate()}, ${relativeDue(dueIn).toLowerCase()}`;
}

/** One month, with what was charged on the days behind you and what is due on the ones ahead. */
function Calendar({ charges, kind, hovered, onHover }: { charges: Charge[]; kind: (typeof KINDS)[number]; hovered: string | null; onHover: (name: string | null) => void }) {
  const styles = useStyles();
  const kit = useKit();
  const { c } = useTheme();
  const go = useGo();
  const { nextPayday, transactions } = useFinance();
  const [offset, setOffset] = useState(0);
  const now = new Date();
  const today = isoDate(now);
  const month = addMonths(now, offset);
  const from = isoDate(month);
  const to = isoDate(addMonths(month, 1));

  const days = new Map<string, Entry[]>();
  const add = (day: string, entry: Entry) => days.set(day, [...(days.get(day) ?? []), entry]);
  for (const t of transactions) {
    if (!t.recurring || isInflow(t) || t.date < from || t.date >= to) continue;
    if (kind !== 'All' && (t.category === 'bills') !== (kind === 'Bills')) continue;
    add(t.date, { key: t.id, name: t.merchant, amount: Math.abs(t.amount), paid: t });
  }
  for (const r of charges) {
    for (let day = addDays(now, r.dueIn), i = 0; isoDate(day) < to && i < 60; day = following(day, r.frequency), i++) {
      const key = isoDate(day);
      // On the day itself the bank may already have it.
      if (key < from || days.get(key)?.some((e) => e.name === r.name)) continue;
      add(key, { key: `${r.id}-${key}`, name: r.name, amount: r.amount, approximate: r.approximate, charge: r });
    }
  }
  const payday = nextPayday === null ? null : isoDate(addDays(now, nextPayday));

  const lead = month.getDay();
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const weeks = Array.from({ length: Math.ceil((lead + length) / 7) }, (_, w) => Array.from({ length: 7 }, (_, d) => w * 7 + d - lead + 1));
  const all = [...days.values()].flat();
  const move = (by: number) => {
    tick();
    setOffset((o) => o + by);
  };

  return (
    <Panel fill label="Calendar" style={{ paddingHorizontal: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: -8, marginBottom: 12, zIndex: 2 }}>
        <View style={{ flex: 1, minWidth: 0, paddingLeft: 6 }}>
          <SwapText role="heading" aria-level={2} style={kit.h2}>{`${monthLong(month)} ${month.getFullYear()}`}</SwapText>
          <SwapText style={[kit.dim, kit.small]}>{`${whole(sum(all.filter((e) => e.paid)))} charged, ${whole(sum(all.filter((e) => e.charge)))} to come`}</SwapText>
        </View>
        <RoundButton plain icon="chevron-back" label="Previous month" disabled={offset <= -BACK} onPress={() => move(-1)} />
        <RoundButton plain icon="chevron-forward" label="Next month" disabled={offset >= 1} onPress={() => move(1)} />
      </View>
      <View style={styles.week}>
        {DAYS.map((d) => (
          <Txt key={d} style={styles.dayName}>
            {d}
          </Txt>
        ))}
      </View>
      <Swap id={from}>
        {weeks.map((week) => (
          <View key={week[0]} style={styles.week}>
            {week.map((day) => {
              if (day < 1 || day > length) return <View key={day} style={styles.cell} />;
              const key = isoDate(new Date(month.getFullYear(), month.getMonth(), day));
              const entries = days.get(key) ?? [];
              const isToday = key === today;
              const extra = entries.length - FIT;
              return (
                <Animated.View key={day} style={[styles.cell, styles.day, { backgroundColor: isToday ? c.soft : c.background }, BLEND]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingHorizontal: 5 }}>
                    <Txt accessibilityLabel={`${monthLong(parseDate(key))} ${day}${isToday ? ', today' : ''}`} style={{ fontSize: 13, fontWeight: isToday ? '700' : '500', color: isToday ? c.accent : c.textSecondary }}>
                      {isToday ? `${day} Today` : String(day)}
                    </Txt>
                    {key === payday ? (
                      <Txt numberOfLines={1} style={{ flexShrink: 1, fontSize: 12.5, fontWeight: '600', color: c.positive }}>
                        Payday
                      </Txt>
                    ) : null}
                  </View>
                  {/* Two fit. More would make the whole week taller, so the rest are counted. */}
                  {entries.slice(0, extra > 0 ? FIT - 1 : FIT).map((e) => {
                    const words = `${e.name}, ${e.approximate ? 'about ' : ''}${money(e.amount)}`;
                    const lit = hovered === e.name;
                    const body = (
                      <>
                        {e.paid ? <TransactionIcon plain transaction={e.paid} size={24} /> : <Avatar label={e.name} color={e.charge!.color} size={24} />}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Txt numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 16, fontWeight: '600', color: e.paid ? c.textSecondary : c.ink }}>
                            {e.name}
                          </Txt>
                          <Txt style={{ fontSize: 12, lineHeight: 15, color: c.textSecondary }}>{`${e.approximate ? '~' : ''}${whole(e.amount)}`}</Txt>
                        </View>
                      </>
                    );
                    const look = { rest: lit ? c.card : undefined, hover: c.card, onHoverIn: () => onHover(e.name), onHoverOut: () => onHover(null), accessibilityLabel: words, style: styles.entry };
                    return e.paid ? (
                      <Press key={e.key} {...look} accessibilityHint="Opens the transaction" onPress={() => go({ pathname: '/transactions', params: { id: e.paid!.id } })}>
                        {body}
                      </Press>
                    ) : (
                      <View key={e.key} accessible accessibilityLabel={words} onPointerEnter={look.onHoverIn} onPointerLeave={look.onHoverOut}>
                        <Animated.View style={[styles.entry, { backgroundColor: lit ? c.card : `${c.card}00` }, BLEND]}>{body}</Animated.View>
                      </View>
                    );
                  })}
                  {extra > 0 ? <Txt style={{ fontSize: 12.5, color: c.textSecondary, paddingHorizontal: 6 }}>{`${extra + 1} more`}</Txt> : null}
                </Animated.View>
              );
            })}
          </View>
        ))}
      </Swap>
    </Panel>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    week: { flexDirection: 'row', gap: 6, marginBottom: 6 },
    dayName: { flex: 1, fontSize: 13, color: c.textSecondary, paddingLeft: 9 },
    cell: { flex: 1, minWidth: 0, minHeight: 106 },
    day: { borderRadius: 14, paddingVertical: 7, paddingHorizontal: 4, gap: 2 },
    entry: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 4, borderRadius: 11 },
  }),
);
