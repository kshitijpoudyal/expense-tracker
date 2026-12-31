import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Bars, Donut, Legend } from '@/components/charts';
import { DesktopScreen } from '@/components/desktop';
import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { Roll, Swap, SwapText, Txt } from '@/components/text';
import { Amount, Card, Chevron, Divider, EmptyRow, IconBadge, ProgressBar, Row, SectionLabel, Segmented, Toggle, Trailing, Unfold } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { PERIODS, useFinance, type Period } from '@/data/finance';
import { useDesktop } from '@/lib/desktop';
import { addMonths, money, monthLong } from '@/lib/format';
import { makeStyles, useTheme } from '@/lib/theme';

const BREAKDOWNS = ['Categories', 'Tags'] as const;
/** The category screen shows the last six months. */
const CATEGORY_MONTHS = 6;

export default function Spending() {
  return useDesktop() ? <DesktopScreen page="spending" /> : <MobileSpending />;
}

function MobileSpending() {
  const styles = useStyles();
  const { c, tone } = useTheme();
  const router = useRouter();
  const { budgets, periods, spentInMonth } = useFinance();
  const [period, setPeriod] = useState<Period>('Month');
  // Null selects the most recent bar, so switching period never leaves a stale index.
  const [picked, setPicked] = useState<number | null>(null);
  const [includeBills, setIncludeBills] = useState(true);
  const [spendOpen, setSpendOpen] = useState(false);
  const [breakdownTab, setBreakdownTab] = useState<(typeof BREAKDOWNS)[number]>('Categories');
  // The arc you tapped on the ring.
  const [slice, setSlice] = useState<string | null>(null);

  const series = periods[period];
  const selected = picked !== null && picked < series.length ? picked : series.length - 1;
  const current = series[selected];

  const breakdown = current.byCategory.filter((b) => includeBills || b.category.id !== 'bills');
  const breakdownTotal = breakdown.reduce((t, b) => t + b.amount, 0);
  const highlighted = breakdown.find((b) => b.category.id === slice);
  const tagTotal = current.byTag.reduce((t, b) => t + b.amount, 0);
  const net = current.income - current.spend;
  const verdict =
    current.income <= 0
      ? undefined
      : net < 0
        ? `You spent ${Math.round((-net / current.income) * 100)}% more than you earned`
        : `You kept ${Math.round((net / current.income) * 100)}% of what you earned`;

  // The budget follows the selected month; other periods show this month's budget.
  const monthsBack = period === 'Month' ? series.length - 1 - selected : 0;
  const budgetMonth = addMonths(new Date(), -monthsBack);
  const budgeted = budgets.reduce((t, b) => t + b.limit, 0);
  const budgetLeft = budgeted - budgets.reduce((t, b) => t + spentInMonth(b.category, -monthsBack), 0);

  /** Opens the month-by-month view, starting at the selected month when it is one of the last six. */
  const open = (id: string, name?: string) => {
    const month = monthsBack < CATEGORY_MONTHS ? String(CATEGORY_MONTHS - 1 - monthsBack) : undefined;
    router.push({ pathname: '/category/[id]', params: { id, ...(name ? { name } : {}), ...(month ? { month } : {}) } });
  };
  const amount = (value: number) => (
    <Trailing>
      <Amount>{money(value, { cents: false })}</Amount>
      <Chevron />
    </Trailing>
  );

  return (
    <Screen
      title="Spending"
      tabs={PERIODS}
      activeTab={period}
      onTab={(p) => {
        setPeriod(p);
        setPicked(null);
      }}>
      <Card style={styles.pad}>
        <Swap id={period}>
          <Bars
            bars={series.map((s) => ({ label: s.label, values: [s.income, s.spend] }))}
            colors={[c.second, c.accent]}
            selected={selected}
            onSelect={setPicked}
            columnWidth={58}
            height={96}
            describe={(b) => `${b.label}: ${money(b.values[0], { cents: false })} income, ${money(b.values[1], { cents: false })} spent`}
          />
        </Swap>
        <Legend
          items={[
            { color: c.second, label: 'Income' },
            { color: c.accent, label: 'Spending' },
          ]}
        />
      </Card>

      <Card style={{ marginTop: Spacing.md }}>
        <Row left={<IconBadge name="cash-outline" />} title="Income" right={amount(current.income)} onPress={() => open('income')} />
        <Divider />
        <Row
          left={<IconBadge name="card-outline" />}
          title="Total spend"
          right={
            <Trailing>
              <Amount>{money(current.spend, { cents: false })}</Amount>
              <Chevron open={spendOpen} />
            </Trailing>
          }
          onPress={() => setSpendOpen((o) => !o)}
        />
        <Unfold open={spendOpen}>
          <Divider />
          <Row left={<View style={styles.indent} />} title="Bills" right={amount(current.bills)} onPress={() => open('bills')} />
          <Divider />
          <Row left={<View style={styles.indent} />} title="Everything but bills" right={amount(current.spend - current.bills)} onPress={() => open('spending')} />
        </Unfold>
        <Divider />
        <Row
          left={<IconBadge name="reorder-two-outline" />}
          title="Net income"
          subtitle={verdict}
          subtitleLines={2}
          right={<Amount tone={net >= 0 ? 'positive' : undefined}>{money(net, { cents: false })}</Amount>}
        />
      </Card>

      <SectionLabel>Where it went</SectionLabel>
      <View style={styles.tabs}>
        <Segmented options={BREAKDOWNS} value={breakdownTab} onChange={setBreakdownTab} />
      </View>
      <Swap id={breakdownTab}>
        {breakdownTab === 'Categories' ? (
          <>
            <Card>
              <View style={styles.donut}>
                <Donut
                  data={breakdown.map((b) => ({ id: b.category.id, value: b.amount, color: tone(b.category.color) }))}
                  selected={highlighted ? slice : null}
                  onSelect={(id) => setSlice(id === slice ? null : id)}>
                  <SwapText style={styles.donutCaption} numberOfLines={1}>
                    {highlighted?.category.name ?? 'Total spend'}
                  </SwapText>
                  <Roll style={styles.donutValue}>{money(highlighted?.amount ?? breakdownTotal, { cents: false })}</Roll>
                </Donut>
              </View>
              <View style={styles.toggle}>
                <Txt style={styles.toggleText}>Include bills</Txt>
                <Toggle label="Include bills" value={includeBills} onValueChange={setIncludeBills} />
              </View>
            </Card>
            <View style={{ height: Spacing.md }} />
            <RowList
              items={breakdown}
              id={(b) => b.category.id}
              empty="No spending in this period."
              render={(b) => (
                <Row
                  left={<IconBadge name={b.category.icon} tint={b.category.color} />}
                  title={b.category.name}
                  subtitle={`${Math.round((b.amount / (breakdownTotal || 1)) * 100)}% of spend`}
                  right={amount(b.amount)}
                  onPress={() => open(b.category.id)}
                />
              )}
            />
          </>
        ) : (
          <RowList
            items={current.byTag}
            id={(t) => t.tag}
            empty="No tagged spending in this period. Add tags from a transaction."
            render={(t) => (
              <Row
                left={<IconBadge name="pricetag-outline" />}
                title={`#${t.tag}`}
                subtitle={`${Math.round((t.amount / (tagTotal || 1)) * 100)}% of tagged spend`}
                right={amount(t.amount)}
                onPress={() => open('tag', t.tag)}
              />
            )}
          />
        )}
      </Swap>

      <SectionLabel action="Open budget" onAction={() => router.push('/budget')}>
        Budget
      </SectionLabel>
      <Card>
        {budgets.length === 0 ? (
          <EmptyRow>No budgets yet. Open the budget to set a monthly limit for each category.</EmptyRow>
        ) : (
          <View style={styles.pad}>
            <SwapText style={styles.caption}>{`${budgetLeft >= 0 ? 'Left' : 'Over'} in ${monthLong(budgetMonth)}`}</SwapText>
            <Roll style={styles.budgetValue}>{money(Math.abs(budgetLeft), { cents: false })}</Roll>
            <View style={{ marginTop: Spacing.md }}>
              <ProgressBar value={1 - budgetLeft / budgeted} color={budgetLeft >= 0 ? c.accent : c.warning} />
            </View>
          </View>
        )}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    pad: { paddingHorizontal: Spacing.xl, paddingVertical: 18 },
    indent: { width: 44 },
    caption: { fontSize: 14.5, color: c.textSecondary },
    budgetValue: { fontSize: 30, lineHeight: 38, fontWeight: '700', letterSpacing: -0.9 },
    tabs: { marginHorizontal: Spacing.lg, marginBottom: Spacing.md },
    donut: { alignItems: 'center', paddingTop: Spacing.xl, paddingBottom: Spacing.md },
    donutCaption: { fontSize: 14, color: c.textSecondary, textAlign: 'center' },
    donutValue: { fontSize: 30, lineHeight: 38, fontWeight: '700', letterSpacing: -0.9 },
    toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.xl, paddingBottom: Spacing.lg },
    toggleText: { fontSize: 15, fontWeight: '600' },
  }),
);
