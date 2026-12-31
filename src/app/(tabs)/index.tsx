import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Legend, LineChart } from '@/components/charts';
import { LinkPrompt } from '@/components/link-prompt';
import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { Roll, SwapText, Txt } from '@/components/text';
import { TransactionRow } from '@/components/transaction-row';
import { Amount, Avatar, Card, Chevron, Divider, IconBadge, Row, SectionLabel, Trailing, Unfold } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import type { Account, IconName } from '@/data/types';
import { addMonths, compactMoney, money, monthLong, monthShort, relativeDue, timeAgo } from '@/lib/format';
import { makeStyles, useTheme } from '@/lib/theme';

export default function Home() {
  const styles = useStyles();
  const { c } = useTheme();
  const router = useRouter();
  const [expanded, setExpanded] = useState<string[]>([]);
  // The day of the month under your finger on the chart, counted from 0.
  const [scrub, setScrub] = useState<number | null>(null);
  const {
    accounts,
    budgets,
    busy,
    connectBank,
    currentSpend,
    lastMonthCumulative,
    lastSynced,
    netWorthMonthChange,
    nextPayday,
    recurring,
    refresh,
    spentInMonth,
    status,
    syncing,
    thisMonthCumulative,
    totals,
    transactions,
    user,
  } = useFinance();
  const sample = status === 'sample';
  const now = new Date();
  const lastMonth = addMonths(now, -1);
  const day = scrub ?? thisMonthCumulative.length - 1;
  const spent = scrub === null ? currentSpend : (thisMonthCumulative[day] ?? currentSpend);
  const diff = spent - (lastMonthCumulative[day] ?? 0);
  const difference = money(Math.abs(diff), { cents: false });
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const steps = Math.max(daysInMonth, lastMonthCumulative.length);

  const upcoming = recurring.filter((r) => r.dueIn <= 7);
  const budgetTotal = budgets.reduce((t, b) => t + b.limit, 0);
  const budgetLeft = budgetTotal - budgets.reduce((t, b) => t + spentInMonth(b.category, 0), 0);
  const grew = netWorthMonthChange >= 0;

  const accountRows: { label: string; icon: IconName; value: number; kind?: Account['kind'] }[] = [
    { label: 'Card balance', icon: 'card-outline', value: -totals.credit || 0, kind: 'credit' },
    { label: 'Checking', icon: 'wallet-outline', value: totals.checking, kind: 'checking' },
    { label: 'Savings', icon: 'cash-outline', value: totals.savings, kind: 'savings' },
    { label: 'Investments', icon: 'trending-up-outline', value: totals.investments, kind: 'investment' },
    { label: 'Net cash', icon: 'swap-vertical-outline', value: totals.checking + totals.savings + totals.investments - totals.credit },
  ];
  const toggle = (label: string) => setExpanded((open) => (open.includes(label) ? open.filter((l) => l !== label) : [...open, label]));

  return (
    <Screen
      title={`Hi, ${user.firstName}`}
      action={sample ? undefined : { icon: 'sync-outline', label: 'Sync now', onPress: refresh, spinning: syncing, disabled: busy || syncing }}>
      <LinkPrompt />
      <Card style={styles.month}>
        <SwapText style={styles.caption}>{scrub === null ? `Spent in ${monthLong(now)}` : `Spent by ${monthLong(now)} ${day + 1}`}</SwapText>
        <Roll style={styles.hero}>{money(spent, { cents: false })}</Roll>
        <SwapText style={styles.caption}>
          {Math.round(diff) === 0 ? `The same as this point in ${monthLong(lastMonth)}` : `${difference} ${diff > 0 ? 'more' : 'less'} than this point in ${monthLong(lastMonth)}`}
        </SwapText>
        <View style={styles.chart}>
          <LineChart
            label={`Spending in ${monthLong(now)}, day by day, compared with ${monthLong(lastMonth)}`}
            values={thisMonthCumulative}
            compare={lastMonthCumulative}
            steps={steps}
            zero
            yLabel={compactMoney}
            xLabels={[
              { at: 0, text: `${monthShort(now)} 1` },
              { at: 9, text: '10' },
              { at: 19, text: '20' },
              { at: steps - 1, text: String(steps) },
            ]}
            onScrub={setScrub}
          />
        </View>
        <Legend
          items={[
            { color: c.accent, label: monthLong(now) },
            { color: c.second, label: monthLong(lastMonth) },
          ]}
        />
      </Card>

      <Card style={styles.gap}>
        <Row
          left={<IconBadge name="wallet-outline" />}
          title="Budget"
          subtitle={!budgetTotal ? 'Set a limit for each category' : budgetLeft >= 0 ? 'Left this month' : 'Over this month'}
          right={
            <Trailing>
              {budgetTotal ? <Amount style={budgetLeft < 0 && { color: c.warning }}>{money(Math.abs(budgetLeft), { cents: false })}</Amount> : null}
              <Chevron />
            </Trailing>
          }
          onPress={() => router.push('/budget')}
        />
        <Divider />
        <Row
          left={<IconBadge name="stats-chart-outline" />}
          title="Net worth"
          subtitle={`${grew ? 'Up' : 'Down'} ${money(Math.abs(netWorthMonthChange), { cents: false })} in a month`}
          right={
            <Trailing>
              <Amount>{money(totals.netWorth, { cents: false })}</Amount>
              <Chevron />
            </Trailing>
          }
          onPress={() => router.push('/net-worth')}
        />
        {nextPayday === null ? null : (
          <>
            <Divider />
            <Row left={<IconBadge name="cash-outline" />} title="Payday" right={<Amount>{nextPayday === 0 ? 'Today' : nextPayday === 1 ? 'Tomorrow' : `${nextPayday} days`}</Amount>} />
          </>
        )}
      </Card>

      <SectionLabel action="See all" onAction={() => router.navigate('/transactions')}>
        Latest
      </SectionLabel>
      <RowList items={transactions.slice(0, 5)} id={(t) => t.id} render={(t) => <TransactionRow transaction={t} />} empty="No transactions yet." />

      <SectionLabel action="See all" onAction={() => router.navigate('/recurring')}>
        Coming up
      </SectionLabel>
      <RowList
        items={upcoming}
        id={(r) => r.id}
        empty="Nothing due in the next 7 days."
        render={(r) => (
          <Row
            left={<Avatar label={r.name} color={r.color} />}
            title={r.name}
            subtitle={relativeDue(r.dueIn)}
            right={<Amount>{`${r.approximate ? '~' : ''}${money(r.amount)}`}</Amount>}
          />
        )}
      />

      <SectionLabel action={busy ? 'Working…' : 'Add account'} onAction={busy ? undefined : sample ? () => router.push('/settings') : connectBank}>
        Accounts
      </SectionLabel>
      <Card>
        {accountRows.map((a, i) => {
          const members = a.kind ? accounts.filter((x) => x.kind === a.kind) : [];
          const expandable = members.length > 1;
          const open = expandable && expanded.includes(a.label);
          return (
            <View key={a.label}>
              {i > 0 ? <Divider /> : null}
              <Row
                left={<IconBadge name={a.icon} />}
                title={a.label}
                subtitle={expandable ? `${members.length} accounts` : undefined}
                right={
                  <Trailing>
                    <Amount>{money(a.value, { cents: false })}</Amount>
                    {expandable ? <Chevron open={open} /> : null}
                  </Trailing>
                }
                onPress={expandable ? () => toggle(a.label) : undefined}
              />
              <Unfold open={open}>
                {members.map((m) => (
                  <View key={m.id} style={styles.subAccount}>
                    <View style={{ flex: 1 }}>
                      <Txt style={{ fontSize: 15 }} numberOfLines={1}>
                        {m.name}
                      </Txt>
                      <Txt style={styles.small} numberOfLines={1}>
                        {m.institution}
                        {m.mask ? ` ${m.mask}` : ''}
                      </Txt>
                    </View>
                    <Amount style={{ fontSize: 15 }}>{money(a.kind === 'credit' ? -m.balance || 0 : m.balance, { cents: false })}</Amount>
                  </View>
                ))}
              </Unfold>
            </View>
          );
        })}
      </Card>

      {lastSynced ? (
        <SwapText containerStyle={styles.synced} style={[styles.small, { textAlign: 'center' }]}>
          {syncing ? 'Syncing…' : `Synced ${timeAgo(lastSynced)}`}
        </SwapText>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    month: { paddingHorizontal: Spacing.xl, paddingVertical: 18, marginTop: Spacing.xs },
    caption: { fontSize: 14.5, color: c.textSecondary },
    hero: { fontSize: 40, lineHeight: 48, fontWeight: '700', letterSpacing: -1.4 },
    chart: { marginTop: Spacing.md },
    gap: { marginTop: Spacing.md },
    subAccount: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: 10, paddingRight: Spacing.lg, paddingLeft: Spacing.lg + 44 + Spacing.md },
    small: { fontSize: 13.5, color: c.textSecondary },
    synced: { marginTop: Spacing.lg },
  }),
);
