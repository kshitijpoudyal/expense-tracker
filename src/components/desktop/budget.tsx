import { useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Badge, Box, Button, ClosePanel, Column, Columns, Dim, GAP, Head, Mark, MonthBars, Panel, Press, RoundButton, SidePanel, Slider, useKit, useRoom } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { Roll, Swap, SwapText, Txt, webOutline } from '@/components/text';
import { EmptyRow, Link, ProgressBar } from '@/components/ui';
import { useFinance } from '@/data/finance';
import { categories, categoryIds, isSpending, type CategoryId } from '@/data/types';
import { addMonths, compactMoney, money, monthLong, monthShort } from '@/lib/format';
import { success, tick } from '@/lib/haptics';
import { APPEAR, REFLOW, ROW_IN, VANISH } from '@/lib/motion';
import { useTheme } from '@/lib/theme';
import { transition } from '@/lib/view-transition';

const whole = (value: number) => money(value, { cents: false });
const MONTHS = 6;

export function Budget() {
  const kit = useKit();
  const { c } = useTheme();
  const { roomy } = useRoom();
  const { budgets, currentIncome, expectedIncome, recurring, spentInMonth } = useFinance();
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<CategoryId | null>(null);
  const today = new Date();
  const month = addMonths(today, offset);
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(daysInMonth - today.getDate() + 1, 1);
  /** How much of the month is behind you. */
  const passed = today.getDate() / daysInMonth;

  const rows = budgets.map((b) => ({ ...b, spent: spentInMonth(b.category, offset) }));
  const budgeted = rows.reduce((t, r) => t + r.limit, 0);
  const spent = rows.reduce((t, r) => t + r.spent, 0);
  const left = budgeted - spent;
  const available = categoryIds.filter((id) => isSpending(id) && !budgets.some((b) => b.category === id));
  const chosen = picked ?? (roomy ? (budgets[0]?.category ?? null) : null);

  const billsTotal = recurring.filter((r) => r.kind === 'bill').reduce((t, r) => t + r.amount, 0);
  const billsPaid = spentInMonth('bills', 0);

  const move = (by: number) => {
    tick();
    setOffset((o) => Math.min(o + by, 0));
  };
  const pick = (id: CategoryId) => {
    if (id === picked) return;
    if (!roomy) return setPicked(id);
    transition('pick', () => setPicked(id), { carry: [[`budget-${id}`, 'picked-budget']] });
  };

  return (
    <Page title="Budget" side={<Side category={chosen} open={picked !== null} onClose={() => setPicked(null)} />}>
      <Panel label={`Budget for ${monthLong(month)}`}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: -8, marginBottom: 6, zIndex: 2 }}>
          <SwapText role="heading" aria-level={2} containerStyle={{ flex: 1 }} style={kit.h2}>{`${monthLong(month)} ${month.getFullYear()}`}</SwapText>
          <RoundButton plain icon="chevron-back" label="Previous month" onPress={() => move(-1)} />
          <RoundButton plain icon="chevron-forward" label="Next month" disabled={offset === 0} onPress={() => move(1)} />
        </View>
        {budgets.length ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20 }}>
              <View>
                <SwapText style={kit.dim}>{left >= 0 ? (offset === 0 ? 'Left to spend' : 'Left over') : 'Over budget'}</SwapText>
                <Roll style={[kit.huge, { color: left >= 0 ? c.ink : c.warning }]}>{whole(Math.abs(left))}</Roll>
              </View>
              <View style={{ alignItems: 'flex-end', paddingBottom: 8 }}>
                <Roll style={kit.amount}>{`${whole(spent)} of ${whole(budgeted)}`}</Roll>
                {offset === 0 && left > 0 ? <Dim small>{`${whole(left / daysLeft)} a day for ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`}</Dim> : null}
              </View>
            </View>
            <View style={{ marginTop: 14, marginBottom: offset === 0 ? 4 : 0 }}>
              <ProgressBar height={16} value={spent / budgeted} color={left >= 0 ? c.accent : c.warning} />
              {offset === 0 ? <Mark at={passed} /> : null}
            </View>
            {offset === 0 ? (
              <Animated.View entering={APPEAR} exiting={VANISH} style={{ marginTop: 8 }}>
                <Dim small>{`The mark is today. ${spent / budgeted > passed ? 'You are spending faster than the month is passing.' : 'You are spending slower than the month is passing.'}`}</Dim>
              </Animated.View>
            ) : null}
          </>
        ) : (
          <Dim>No budgets yet. Choose a category below to set a monthly limit for it.</Dim>
        )}
      </Panel>

      <Panel list label="Categories" style={{ marginTop: GAP }}>
        <Head title="Categories" list />
        {rows.length ? null : <EmptyRow>No budgets yet.</EmptyRow>}
        {rows.map((r) => {
          const category = categories[r.category];
          const over = r.spent > r.limit;
          const share = r.spent / r.limit;
          // Worth a warning only while there is still time to slow down.
          const fast = offset === 0 && !over && passed < 0.95 && share > 0.5 && share > passed + 0.12;
          return (
            <Animated.View key={r.category} entering={ROW_IN} exiting={VANISH} layout={REFLOW}>
              <Press on={chosen === r.category} aria-current={chosen === r.category ? 'true' : undefined} accessibilityHint="Shows the last months and changes the limit" onPress={() => pick(r.category)} style={[kit.row, { marginVertical: 2 }]}>
                <View nativeID={`budget-${r.category}`}>
                  <Badge icon={category.icon} tint={category.color} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 7 }}>
                    <SwapText numberOfLines={1} containerStyle={{ flex: 1, minWidth: 0 }} style={{ fontSize: 15, fontWeight: '600' }}>
                      {category.name}
                    </SwapText>
                    <SwapText style={[kit.small, { color: over ? c.warning : c.textSecondary }]}>{over ? `${whole(r.spent - r.limit)} over` : fast ? `Going fast, ${whole(r.limit - r.spent)} left` : `${whole(r.limit - r.spent)} left`}</SwapText>
                    <Roll style={kit.amount}>{`${whole(r.spent)} of ${whole(r.limit)}`}</Roll>
                  </View>
                  <View>
                    <ProgressBar value={share} color={over ? c.warning : c.accent} />
                    {offset === 0 ? <Mark at={passed} behind={chosen === r.category ? c.soft : c.card} /> : null}
                  </View>
                </View>
              </Press>
            </Animated.View>
          );
        })}
        {available.length ? (
          <View style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: 8 }}>
            <Dim small>Add a budget</Dim>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {available.map((id) => (
                <Press key={id} feel="button" rest={c.background} hover={c.soft} on={chosen === id} onPress={() => pick(id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 5, paddingRight: 14, height: 40, borderRadius: 20 }}>
                  <View nativeID={`budget-${id}`}>
                    <Badge icon={categories[id].icon} tint={categories[id].color} size={30} />
                  </View>
                  <Txt style={{ fontSize: 14, fontWeight: '600' }}>{categories[id].name}</Txt>
                </Press>
              ))}
            </View>
          </View>
        ) : null}
      </Panel>

      <Columns style={{ marginTop: GAP }}>
        <Column span={1}>
          <Mini label={`Bills in ${monthLong(today)}`} headline={`${whole(Math.max(billsTotal - billsPaid, 0))} to pay`} progress={billsPaid / billsTotal} foot={`${whole(billsPaid)} paid`} />
        </Column>
        <Column span={1}>
          <Mini label={`Income in ${monthLong(today)}`} headline={`${whole(Math.max(expectedIncome - currentIncome, 0))} to come`} progress={currentIncome / expectedIncome} foot={`${whole(currentIncome)} so far`} />
        </Column>
      </Columns>
    </Page>
  );
}

function Mini({ label, headline, progress, foot }: { label: string; headline: string; progress: number; foot: string }) {
  const kit = useKit();
  return (
    <Panel fill label={label}>
      <Dim>{label}</Dim>
      <Roll style={[kit.mid, { marginBottom: 10 }]}>{headline}</Roll>
      <ProgressBar value={progress} />
      <Dim small style={{ marginTop: 8 }}>
        {foot}
      </Dim>
    </Panel>
  );
}

function Side({ category, open, onClose }: { category: CategoryId | null; open: boolean; onClose: () => void }) {
  // Keeps the last one on the panel while it slides away.
  const [kept, setKept] = useState(category);
  if (category && kept !== category) setKept(category);
  const shown = category ?? kept;
  return (
    <SidePanel open={open && category !== null} onClose={onClose} label="Limit">
      {shown ? <Limit key={shown} id={shown} onDone={onClose} /> : <Dim>Pick a category to see its last months and set its limit.</Dim>}
    </SidePanel>
  );
}

function Limit({ id, onDone }: { id: CategoryId; onDone: () => void }) {
  const kit = useKit();
  const { budgets, setBudget, spentInMonth } = useFinance();
  const category = categories[id];
  const saved = budgets.find((b) => b.category === id)?.limit ?? null;
  const now = new Date();
  const months = Array.from({ length: MONTHS }, (_, i) => {
    const value = spentInMonth(id, i - MONTHS + 1);
    return { label: monthShort(addMonths(now, i - MONTHS + 1)), value, text: compactMoney(value) };
  });
  const past = months.slice(0, -1).map((m) => m.value);
  const usual = past.reduce((t, v) => t + v, 0) / past.length;
  const [limit, setLimit] = useState(saved ?? Math.max(Math.ceil(usual / 10) * 10, 50));
  // Room to raise it well past the most you have spent, without the slider's scale moving under your hand.
  const [max] = useState(() => Math.max(200, Math.ceil((Math.max(limit, ...months.map((m) => m.value)) * 1.5) / 50) * 50));
  const step = max > 2000 ? 25 : max > 600 ? 10 : 5;
  const over = past.filter((v) => v > limit).length;

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View nativeID="picked-budget">
          <Badge icon={category.icon} tint={category.color} size={48} />
        </View>
        <Txt role="heading" aria-level={2} numberOfLines={2} style={[kit.h2, { flex: 1 }]}>
          {category.name}
        </Txt>
        <ClosePanel />
      </View>
      <View style={{ marginTop: 28 }}>
        <MonthBars bars={months} selected={MONTHS - 1} limit={limit} />
      </View>
      <Dim small style={{ marginTop: 6 }}>{`${whole(usual)} in a usual month`}</Dim>

      <Dim style={{ marginTop: 20 }}>Monthly limit</Dim>
      <Box style={{ height: 56, marginTop: 6, marginBottom: 12 }}>
        <Txt style={kit.mid}>$</Txt>
        <TextInput
          value={limit ? String(limit) : ''}
          onChangeText={(text) => setLimit(Math.min(Number(text.replace(/[^0-9]/g, '')) || 0, 1_000_000))}
          onSubmitEditing={() => {
            if (limit > 0 && limit !== saved) setBudget(id, limit);
          }}
          accessibilityLabel="Monthly limit"
          inputMode="numeric"
          style={[kit.input, kit.mid, { fontFamily: 'PlusJakartaSans_700Bold' }, webOutline]}
        />
      </Box>
      <Slider label="Monthly limit" text={whole(limit)} min={0} max={max} step={step} value={limit} onChange={setLimit} />
      <SwapText containerStyle={{ marginTop: 8 }} style={[kit.dim, kit.small]}>
        {over === 0 ? `You stayed under this in each of the last ${past.length} months.` : `You went over this in ${over} of the last ${past.length} months.`}
      </SwapText>
      <Swap id={saved === null ? 'new' : 'saved'}>
        <Button
          label={saved === null ? 'Add budget' : limit === saved ? 'Saved' : 'Save limit'}
          disabled={limit <= 0 || limit === saved}
          style={{ marginTop: 18 }}
          onPress={() => {
            success();
            setBudget(id, limit);
          }}
        />
        {saved === null ? null : (
          <Link
            label="Remove budget"
            tone="warning"
            style={{ alignSelf: 'center', marginTop: 16 }}
            onPress={() => {
              setBudget(id, null);
              onDone();
            }}
          />
        )}
      </Swap>
    </View>
  );
}
