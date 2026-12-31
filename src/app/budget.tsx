import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DesktopScreen } from '@/components/desktop';
import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { Tap } from '@/components/tap';
import { Field, Icon, Roll, Swap, SwapText, Txt } from '@/components/text';
import { Card, Chevron, IconBadge, Link, PrimaryButton, ProgressBar, Row, SectionLabel } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { categories, categoryIds, isSpending, type CategoryId } from '@/data/types';
import { useDesktop } from '@/lib/desktop';
import { tick } from '@/lib/haptics';
import { addMonths, money, monthLong } from '@/lib/format';
import { makeStyles, useTheme } from '@/lib/theme';

const whole = (value: number) => money(value, { cents: false });

export default function Budget() {
  return useDesktop() ? <DesktopScreen page="budget" /> : <MobileBudget />;
}

function MobileBudget() {
  const styles = useStyles();
  const { c } = useTheme();
  const { budgets, currentIncome, expectedIncome, recurring, setBudget, spentInMonth } = useFinance();
  const [monthOffset, setMonthOffset] = useState(0);
  // The category being added or edited; `new` while choosing which category to add.
  const [editing, setEditing] = useState<CategoryId | 'new' | null>(null);
  const today = new Date();
  const month = addMonths(today, monthOffset);
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(daysInMonth - today.getDate() + 1, 1);

  const rows = budgets.map((b) => ({ ...b, spent: spentInMonth(b.category, monthOffset) }));
  const budgeted = rows.reduce((t, r) => t + r.limit, 0);
  const left = budgeted - rows.reduce((t, r) => t + r.spent, 0);

  const billsTotal = recurring.filter((r) => r.kind === 'bill').reduce((t, r) => t + r.amount, 0);
  const billsPaid = spentInMonth('bills', 0);
  const available = categoryIds.filter((id) => isSpending(id) && !budgets.some((b) => b.category === id));

  const move = (by: number) => {
    tick();
    setMonthOffset((m) => Math.min(m + by, 0));
  };

  return (
    <Screen title="Budget" back scoped action={available.length ? { icon: 'add', label: 'Add a budget', onPress: () => setEditing('new') } : undefined}>
      <View style={styles.month}>
        <Tap style={styles.arrow} onPress={() => move(-1)} accessibilityLabel="Previous month">
          <Icon name="chevron-back" size={20} />
        </Tap>
        <SwapText containerStyle={{ flex: 1 }} style={styles.monthText}>{`${monthLong(month)} ${month.getFullYear()}`}</SwapText>
        <Tap style={styles.arrow} onPress={() => move(1)} disabled={monthOffset === 0} accessibilityLabel="Next month">
          <Icon name="chevron-forward" size={20} />
        </Tap>
      </View>

      {budgets.length ? (
        <Card style={styles.pad}>
          <SwapText style={styles.caption}>{left >= 0 ? (monthOffset === 0 ? 'Left to spend' : 'Left over') : 'Over budget'}</SwapText>
          <Roll style={[styles.hero, { color: left >= 0 ? c.ink : c.warning }]}>{whole(Math.abs(left))}</Roll>
          <SwapText style={styles.caption}>
            {monthOffset === 0 && left > 0 ? `of ${whole(budgeted)}. That is ${whole(left / daysLeft)} a day for ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}` : `of ${whole(budgeted)} budgeted`}
          </SwapText>
          <View style={{ marginTop: Spacing.md }}>
            <ProgressBar height={10} value={1 - left / budgeted} color={left >= 0 ? c.accent : c.warning} />
          </View>
        </Card>
      ) : null}

      <SectionLabel>Categories</SectionLabel>
      <RowList
        items={rows}
        id={(r) => r.category}
        empty="No budgets yet. Add one to set a monthly limit for a category."
        render={(r) => {
          const category = categories[r.category];
          const over = r.spent > r.limit;
          return (
            <Tap feel="row" onPress={() => setEditing(r.category)} style={styles.category} accessibilityHint="Changes the limit">
              <IconBadge name={category.icon} tint={category.color} />
              <View style={{ flex: 1 }}>
                <View style={styles.between}>
                  <SwapText containerStyle={{ flex: 1 }} style={styles.name} numberOfLines={1}>
                    {category.name}
                  </SwapText>
                  <Roll style={[styles.amount, { color: over ? c.warning : c.ink }]}>{`${whole(r.spent)} of ${whole(r.limit)}`}</Roll>
                </View>
                <View style={{ marginTop: Spacing.sm }}>
                  <ProgressBar value={r.spent / r.limit} color={over ? c.warning : c.accent} />
                </View>
              </View>
            </Tap>
          );
        }}
      />

      <SectionLabel>{`Also in ${monthLong(today)}`}</SectionLabel>
      <View style={styles.pair}>
        <Mini label="Bills" headline={`${whole(Math.max(billsTotal - billsPaid, 0))} to pay`} progress={billsPaid / billsTotal} foot={`${whole(billsPaid)} paid`} />
        <Mini label="Income" headline={`${whole(Math.max(expectedIncome - currentIncome, 0))} to come`} progress={currentIncome / expectedIncome} foot={`${whole(currentIncome)} so far`} />
      </View>

      <Sheet visible={editing !== null} title={editing === 'new' ? 'Add a budget' : editing ? `${categories[editing].name} budget` : ''} onClose={() => setEditing(null)}>
        <Swap id={editing === 'new' ? 'new' : 'limit'}>
          {editing === 'new' ? (
            <View style={{ marginHorizontal: -Spacing.lg }}>
              {available.map((id) => (
                <Row key={id} left={<IconBadge name={categories[id].icon} tint={categories[id].color} />} title={categories[id].name} right={<Chevron />} onPress={() => setEditing(id)} />
              ))}
            </View>
          ) : editing ? (
            <LimitForm
              initial={budgets.find((b) => b.category === editing)?.limit ?? null}
              spentLastMonth={spentInMonth(editing, -1)}
              onSave={(limit) => {
                setBudget(editing, limit);
                setEditing(null);
              }}
            />
          ) : null}
        </Swap>
      </Sheet>
    </Screen>
  );
}

/** Sets a monthly limit. An existing one can be removed too. */
function LimitForm({ initial, spentLastMonth, onSave }: { initial: number | null; spentLastMonth: number; onSave: (limit: number | null) => void }) {
  const styles = useStyles();
  const [text, setText] = useState(initial ? String(initial) : '');
  const limit = Number(text.replace(/[^0-9.]/g, ''));
  return (
    <View>
      <Txt style={[styles.caption, { marginBottom: Spacing.sm }]}>Monthly limit</Txt>
      <Field
        value={text}
        onChangeText={setText}
        accessibilityLabel="Monthly limit"
        keyboardType="decimal-pad"
        autoFocus
        placeholder={spentLastMonth > 0 ? String(Math.ceil(spentLastMonth / 10) * 10) : '200'}
        style={{ fontSize: 24, fontFamily: 'PlusJakartaSans_700Bold' }}
      />
      {spentLastMonth > 0 ? <Txt style={[styles.caption, { marginTop: Spacing.sm }]}>You spent {whole(spentLastMonth)} on this last month.</Txt> : null}
      <PrimaryButton label="Save" disabled={!(limit > 0)} onPress={() => onSave(limit)} style={{ marginTop: Spacing.lg }} />
      {initial ? (
        <View style={styles.remove}>
          <Link label="Remove budget" tone="warning" onPress={() => onSave(null)} />
        </View>
      ) : null}
    </View>
  );
}

function Mini({ label, headline, progress, foot }: { label: string; headline: string; progress: number; foot: string }) {
  const styles = useStyles();
  return (
    <Card style={[styles.pad, { flex: 1, marginHorizontal: 0 }]}>
      <Txt style={styles.caption}>{label}</Txt>
      <Roll style={styles.mini}>{headline}</Roll>
      <View style={{ marginVertical: Spacing.sm }}>
        <ProgressBar value={progress} />
      </View>
      <Txt style={styles.caption}>{foot}</Txt>
    </Card>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    pad: { paddingHorizontal: Spacing.xl, paddingVertical: 18 },
    month: { flexDirection: 'row', alignItems: 'center', marginHorizontal: Spacing.lg, marginBottom: Spacing.sm },
    monthText: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
    arrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card },
    caption: { fontSize: 14.5, lineHeight: 20, color: c.textSecondary },
    hero: { fontSize: 40, lineHeight: 48, fontWeight: '700', letterSpacing: -1.4 },
    category: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: 14, backgroundColor: `${c.card}00` },
    between: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
    name: { fontSize: 16, fontWeight: '600' },
    amount: { fontSize: 14.5, fontWeight: '600' },
    pair: { flexDirection: 'row', gap: Spacing.md, marginHorizontal: Spacing.lg },
    mini: { fontSize: 17, fontWeight: '700' },
    remove: { alignItems: 'center', marginTop: Spacing.lg },
  }),
);
