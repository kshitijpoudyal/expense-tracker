import { useState } from 'react';
import { View } from 'react-native';

import { Legend, LineChart } from '@/components/charts';
import { Column, Columns, Dim, GAP, Head, Named, Panel, Press, RowLine, Tip, useKit } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { useGo } from '@/components/desktop/shell';
import { LinkPrompt } from '@/components/link-prompt';
import { Roll, SwapText, Txt } from '@/components/text';
import { describeTransaction, Strike, TransactionIcon } from '@/components/transaction-row';
import { Avatar, Chevron, EmptyRow, IconBadge, Link, ProgressBar, Unfold } from '@/components/ui';
import { useFinance } from '@/data/finance';
import { accountGroups } from '@/data/groups';
import { categories, isInflow, type Recurring } from '@/data/types';
import { addDays, addMonths, compactMoney, money, monthLong, monthShort, relativeDue, shortDate } from '@/lib/format';
import { useTheme } from '@/lib/theme';

const whole = (value: number) => money(value, { cents: false });
/** The chart keeps this much room for the amounts beside it. */
const AXIS = 46;
const LATEST = 7;

export function Home() {
  const { user } = useFinance();
  return (
    <Page title={`Hi, ${user.firstName}`}>
      {/* The prompt is made for phones, where cards keep their distance from the edges. */}
      <View style={{ marginHorizontal: -16 }}>
        <LinkPrompt />
      </View>
      <Columns>
        <Column span={8}>
          <Month />
        </Column>
        <Column span={4}>
          <BudgetCard />
          <NetWorthCard />
        </Column>
      </Columns>
      <Columns style={{ marginTop: GAP }}>
        <Column span={7}>
          <Latest />
        </Column>
        <Column span={5}>
          <Accounts />
        </Column>
      </Columns>
    </Page>
  );
}

function Month() {
  const styles = useKit();
  const { c } = useTheme();
  const { currentSpend, lastMonthCumulative, recurring, thisMonthCumulative } = useFinance();
  // The day of the month under the pointer, counted from 0.
  const [scrub, setScrub] = useState<number | null>(null);
  const now = new Date();
  const lastMonth = addMonths(now, -1);
  const day = scrub ?? thisMonthCumulative.length - 1;
  const spent = scrub === null ? currentSpend : (thisMonthCumulative[day] ?? currentSpend);
  const diff = spent - (lastMonthCumulative[day] ?? 0);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const steps = Math.max(daysInMonth, lastMonthCumulative.length);
  const due = recurring.filter((r) => now.getDate() + r.dueIn <= daysInMonth);
  const toCome = due.reduce((t, r) => t + r.amount, 0);

  return (
    <Panel fill label={`Spending in ${monthLong(now)}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
        <View style={{ flexShrink: 1 }}>
          <SwapText style={styles.dim}>{scrub === null ? `Spent in ${monthLong(now)}` : `Spent by ${monthLong(now)} ${day + 1}`}</SwapText>
          <Roll style={styles.huge}>{whole(spent)}</Roll>
          <SwapText style={styles.dim}>
            {Math.round(diff) === 0 ? `The same as this point in ${monthLong(lastMonth)}` : `${whole(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than this point in ${monthLong(lastMonth)}`}
          </SwapText>
        </View>
        <Legend
          items={[
            { color: c.accent, label: monthLong(now) },
            { color: c.second, label: monthLong(lastMonth) },
          ]}
        />
      </View>
      <View style={{ marginTop: 18 }}>
        <LineChart
          label={`Spending in ${monthLong(now)}, day by day, compared with ${monthLong(lastMonth)}`}
          values={thisMonthCumulative}
          compare={lastMonthCumulative}
          steps={steps}
          height={300}
          zero
          yLabel={compactMoney}
          xLabels={[{ at: 0, text: `${monthShort(now)} 1` }, ...[5, 10, 15, 20, 25].map((d) => ({ at: d - 1, text: String(d) })), { at: steps - 1, text: String(steps) }]}
          onScrub={setScrub}
        />
      </View>
      <Due charges={due} steps={steps} />
      <Txt style={[styles.dim, styles.small, { marginLeft: AXIS }]}>
        <Txt style={{ fontWeight: '600' }}>{whole(toCome)}</Txt>
        {` in bills still to come this month`}
      </Txt>
    </Panel>
  );
}

/** What is still due this month, each on its day under the chart. */
function Due({ charges, steps }: { charges: Recurring[]; steps: number }) {
  const go = useGo();
  const { c } = useTheme();
  const today = new Date();
  const days = new Map<number, Recurring[]>();
  for (const r of charges) days.set(r.dueIn, [...(days.get(r.dueIn) ?? []), r]);
  if (!charges.length) return <View style={{ height: 14 }} />;
  return (
    <View style={{ height: 40, marginLeft: AXIS, marginTop: 4, zIndex: 2 }}>
      {[...days].map(([dueIn, list]) => {
        const at = (today.getDate() + dueIn - 1) / (steps - 1);
        const words = `${list.map((r) => `${r.name} ${r.approximate ? '~' : ''}${money(r.amount)}`).join(', ')}, ${relativeDue(dueIn)}`;
        return (
          <Tip key={dueIn} text={words} side="above" align={at > 0.7 ? 'end' : at < 0.2 ? 'start' : 'center'} style={{ position: 'absolute', top: 6, left: `${at * 100}%`, marginLeft: -14 }}>
            <Press feel="button" accessibilityLabel={words} hover={c.card} rest={c.card} onPress={() => go('/recurring')} style={{ borderRadius: 14 }}>
              {list.length > 1 ? (
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt style={{ fontSize: 12.5, fontWeight: '700', color: c.accent }}>{list.length}</Txt>
                </View>
              ) : (
                <Avatar label={list[0].name} color={list[0].color} size={28} />
              )}
            </Press>
          </Tip>
        );
      })}
    </View>
  );
}

function BudgetCard() {
  const styles = useKit();
  const { c } = useTheme();
  const go = useGo();
  const { budgets, spentInMonth } = useFinance();
  const now = new Date();
  const rows = budgets.map((b) => ({ ...b, spent: spentInMonth(b.category, 0) }));
  const total = rows.reduce((t, b) => t + b.limit, 0);
  const left = total - rows.reduce((t, b) => t + b.spent, 0);
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  const tightest = [...rows].sort((a, b) => b.spent / b.limit - a.spent / a.limit).slice(0, 4);

  return (
    <Panel label="Budget">
      <Head title="Budget">
        <Link label={total ? 'Open budget' : 'Set a budget'} onPress={() => go('/budget')} />
      </Head>
      {total ? (
        <>
          <SwapText style={styles.dim}>{left >= 0 ? 'Left to spend' : 'Over budget'}</SwapText>
          <Roll style={[styles.big, { color: left >= 0 ? c.ink : c.warning }]}>{whole(Math.abs(left))}</Roll>
          <Dim small>{left > 0 ? `${whole(left / daysLeft)} a day for ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}` : `of ${whole(total)} budgeted`}</Dim>
          <View style={{ gap: 14, marginTop: 18 }}>
            {tightest.map((b) => {
              const over = b.spent > b.limit;
              return (
                <View key={b.category}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 7 }}>
                    <Txt numberOfLines={1} style={{ flexShrink: 1, fontSize: 13.5, fontWeight: '600' }}>
                      {categories[b.category].name}
                    </Txt>
                    <Txt style={{ fontSize: 13.5, color: over ? c.warning : c.textSecondary }}>{`${whole(Math.abs(b.limit - b.spent))} ${over ? 'over' : 'left'}`}</Txt>
                  </View>
                  <ProgressBar value={b.spent / b.limit} color={over ? c.warning : c.accent} />
                </View>
              );
            })}
          </View>
        </>
      ) : (
        <Dim style={{ marginTop: 6 }}>Set a monthly limit for a category to see here what is left of it.</Dim>
      )}
    </Panel>
  );
}

function NetWorthCard() {
  const styles = useKit();
  const go = useGo();
  const { netWorthMonthChange, netWorthRange, totals } = useFinance();
  const grew = netWorthMonthChange >= 0;
  return (
    <Panel fill label="Net worth">
      <Head title="Net worth">
        <Link label="Open net worth" onPress={() => go('/net-worth')} />
      </Head>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 18, marginTop: 8 }}>
        <View>
          <Roll style={styles.mid}>{whole(totals.netWorth)}</Roll>
          <Dim small>{`${grew ? 'Up' : 'Down'} ${whole(Math.abs(netWorthMonthChange))} in a month`}</Dim>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <LineChart bare label="Net worth over the last year" values={netWorthRange('1Y')} height={56} yLabel={compactMoney} />
        </View>
      </View>
    </Panel>
  );
}

function Latest() {
  const styles = useKit();
  const { c } = useTheme();
  const go = useGo();
  const { transactions } = useFinance();
  return (
    <Panel list fill label="Latest transactions">
      <Head title="Latest" list>
        <Link label="See all" onPress={() => go('/transactions')} />
      </Head>
      {transactions.length ? null : <EmptyRow>No transactions yet.</EmptyRow>}
      {transactions.slice(0, LATEST).map((t) => {
        const inflow = isInflow(t);
        const ignored = t.ignore === 'all';
        return (
          <Press
            key={t.id}
            style={styles.row}
            onPress={() =>
              go({ pathname: '/transactions', params: { id: t.id } }, [
                [`icon-${t.id}`, 'picked-icon'],
                [`amount-${t.id}`, 'picked-amount'],
              ])
            }>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Named
                left={
                  <View nativeID={`icon-${t.id}`}>
                    <TransactionIcon transaction={t} size={40} />
                  </View>
                }
                name={t.merchant}
                note={describeTransaction(t)}
              />
            </View>
            <Dim small>{shortDate(t.date)}</Dim>
            <View style={{ width: 100, alignItems: 'flex-end' }}>
              <View nativeID={`amount-${t.id}`}>
                <Roll style={[styles.amount, { color: ignored ? c.textSecondary : inflow ? c.positive : c.ink }]}>{`${inflow ? '+' : ''}${money(Math.abs(t.amount), { cents: true })}`}</Roll>
                <Strike on={ignored} />
              </View>
            </View>
          </Press>
        );
      })}
    </Panel>
  );
}

function Accounts() {
  const styles = useKit();
  const { accounts, busy, connectBank, nextPayday, status, totals } = useFinance();
  const [open, setOpen] = useState<string[]>([]);
  const payday = nextPayday === null ? null : addDays(new Date(), nextPayday);
  return (
    <Panel list fill label="Accounts">
      <Head title="Accounts" list>
        {status === 'sample' ? null : <Link label={busy ? 'Working…' : 'Add account'} onPress={connectBank} disabled={busy} />}
      </Head>
      {accountGroups(accounts, totals).map((group) => {
        const expandable = group.members.length > 0;
        const shown = open.includes(group.label);
        const row = (
          <>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Named left={<IconBadge name={group.icon} size={40} />} name={group.label} note={expandable ? `${group.members.length} ${group.members.length === 1 ? 'account' : 'accounts'}` : undefined} />
            </View>
            <Roll style={styles.amount}>{whole(group.value)}</Roll>
            <View style={{ width: 18 }}>{expandable ? <Chevron open={shown} /> : null}</View>
          </>
        );
        return (
          <View key={group.label}>
            {expandable ? (
              <Press aria-expanded={shown} style={styles.row} onPress={() => setOpen((list) => (shown ? list.filter((l) => l !== group.label) : [...list, group.label]))}>
                {row}
              </Press>
            ) : (
              <View style={styles.row}>{row}</View>
            )}
            <Unfold open={shown}>
              {group.members.map((m) => (
                <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 10, paddingLeft: 66, paddingRight: 44 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt numberOfLines={1} style={{ fontSize: 15 }}>
                      {m.name}
                    </Txt>
                    <Dim small lines={1}>{`${m.institution}${m.mask ? ` ${m.mask}` : ''}`}</Dim>
                  </View>
                  <Txt style={{ fontSize: 15, fontVariant: ['tabular-nums'] }}>{whole(group.kind === 'credit' ? -m.balance || 0 : m.balance)}</Txt>
                </View>
              ))}
            </Unfold>
          </View>
        );
      })}
      {payday ? (
        <>
          <RowLine />
          <View style={styles.row}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Named left={<IconBadge name="calendar-outline" size={40} />} name="Next payday" note={`${monthLong(payday)} ${payday.getDate()}`} />
            </View>
            <Txt style={styles.amount}>{relativeDue(nextPayday!)}</Txt>
            <View style={{ width: 18 }} />
          </View>
        </>
      ) : null}
    </Panel>
  );
}
