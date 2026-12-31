import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';

import { Field, SwapText, Txt } from '@/components/text';
import { Check, Chip, Link, Message, PrimaryButton } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { categories, categoryIds, IGNORE_LABELS, type CategoryId, type Split, type Transaction } from '@/data/types';
import { money } from '@/lib/format';
import { success } from '@/lib/haptics';
import { APPEAR, REFLOW, VANISH } from '@/lib/motion';
import { makeStyles } from '@/lib/theme';

/** Turns what you did to one transaction into a rule for all like it. */
export function RuleForm({ transaction: t, onDone }: { transaction: Transaction; onDone: () => void }) {
  const styles = useStyles();
  const { addRule } = useFinance();
  const [match, setMatch] = useState(t.bankMerchant);
  const renamed = t.merchant !== t.bankMerchant;
  const [rename, setRename] = useState(renamed);
  const [category, setCategory] = useState(true);
  const [ignore, setIgnore] = useState(t.ignore !== 'none');
  const ready = match.trim().length > 0 && (rename || category || ignore);

  return (
    <>
      <Txt style={styles.fieldLabel}>When the name or statement description contains</Txt>
      <Field value={match} onChangeText={setMatch} autoCapitalize="none" accessibilityLabel="Text to look for" />
      <Txt style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Then</Txt>
      {renamed ? <Check label={`Rename to “${t.merchant}”`} on={rename} onChange={setRename} /> : null}
      <Check label={`Set category to ${categories[t.category].name}`} on={category} onChange={setCategory} />
      {t.ignore !== 'none' ? <Check label={`Ignore ${IGNORE_LABELS[t.ignore].toLowerCase()}`} on={ignore} onChange={setIgnore} /> : null}
      <Txt style={styles.hint}>The rule applies to past and future transactions. Changes you make to a single transaction still win.</Txt>
      <PrimaryButton
        label="Save rule"
        disabled={!ready}
        style={{ marginTop: Spacing.lg }}
        onPress={() => {
          success();
          addRule({
            match: match.trim(),
            rename: renamed && rename ? t.merchant : null,
            category: category ? t.category : null,
            ignore: ignore && t.ignore !== 'none' ? t.ignore : null,
          });
          onDone();
        }}
      />
    </>
  );
}

type Part = { key: number; category: CategoryId; amount: string };

/** Divides a transaction between categories, by exact amounts. */
export function SplitForm({ transaction: t, onDone }: { transaction: Transaction; onDone: () => void }) {
  const styles = useStyles();
  const { setSplits } = useFinance();
  const target = Math.round(Math.abs(t.amount) * 100) / 100;
  const [parts, setParts] = useState<Part[]>(() =>
    t.splits.length
      ? t.splits.map((s, i) => ({ key: i, category: s.category, amount: s.amount.toFixed(2) }))
      : [
          // Starts as an even split for the user to adjust.
          { key: 0, category: t.category, amount: (Math.ceil((target / 2) * 100) / 100).toFixed(2) },
          { key: 1, category: 'other', amount: (target - Math.ceil((target / 2) * 100) / 100).toFixed(2) },
        ],
  );
  const amounts = parts.map((p) => Number(p.amount.replace(/[^0-9.]/g, '')) || 0);
  const remaining = Math.round((target - amounts.reduce((a, b) => a + b, 0)) * 100) / 100;
  const valid = parts.length >= 2 && remaining === 0 && amounts.every((a) => a > 0);
  const update = (key: number, change: Partial<Part>) => setParts((list) => list.map((p) => (p.key === key ? { ...p, ...change } : p)));

  return (
    <>
      <Txt style={styles.hint}>Divide {money(target, { cents: true })} between categories. The parts must add up to the full amount.</Txt>
      <LayoutAnimationConfig skipEntering>
        {parts.map((p, i) => (
          <Animated.View key={p.key} entering={APPEAR} exiting={VANISH} layout={REFLOW} style={{ marginTop: Spacing.lg }}>
            <View style={styles.partTop}>
              <SwapText style={styles.partLabel}>{`Part ${i + 1}`}</SwapText>
              {parts.length > 2 ? <Link label="Remove" tone="warning" onPress={() => setParts((list) => list.filter((x) => x.key !== p.key))} /> : null}
            </View>
            <Field value={p.amount} onChangeText={(amount) => update(p.key, { amount })} keyboardType="decimal-pad" placeholder="0.00" accessibilityLabel={`Amount of part ${i + 1}`} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow} contentContainerStyle={styles.chips}>
              {categoryIds.map((id) => (
                <Chip key={id} label={categories[id].name} active={p.category === id} onPress={() => update(p.key, { category: id })} />
              ))}
            </ScrollView>
          </Animated.View>
        ))}
      </LayoutAnimationConfig>
      <Animated.View layout={REFLOW} style={styles.addPart}>
        <Link
          label="Add a part"
          onPress={() => setParts((list) => [...list, { key: Math.max(...list.map((p) => p.key)) + 1, category: 'other', amount: remaining > 0 ? remaining.toFixed(2) : '' }])}
        />
      </Animated.View>
      <Message tone={valid ? 'positive' : 'warning'}>
        {remaining > 0
          ? `${money(remaining, { cents: true })} left to assign`
          : remaining < 0
            ? `${money(-remaining, { cents: true })} too much`
            : valid
              ? 'Fully split'
              : 'Every part needs an amount'}
      </Message>
      <PrimaryButton
        label="Save split"
        disabled={!valid}
        style={{ marginTop: Spacing.lg }}
        onPress={() => {
          success();
          setSplits(t.id, parts.map((p, i): Split => ({ category: p.category, amount: amounts[i] })));
          onDone();
        }}
      />
      {t.splits.length ? (
        <View style={styles.unsplit}>
          <Link
            label="Remove split"
            tone="warning"
            onPress={() => {
              setSplits(t.id, []);
              onDone();
            }}
          />
        </View>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    hint: { fontSize: 14.5, lineHeight: 21, color: c.textSecondary, marginVertical: Spacing.sm },
    fieldLabel: { fontSize: 14.5, color: c.textSecondary, marginBottom: Spacing.sm },
    partTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm },
    partLabel: { fontSize: 14.5, color: c.textSecondary },
    chipRow: { marginHorizontal: -Spacing.xl },
    chips: { gap: Spacing.sm, paddingTop: Spacing.md, paddingHorizontal: Spacing.xl },
    addPart: { alignSelf: 'flex-start', marginVertical: Spacing.lg },
    unsplit: { alignItems: 'center', marginTop: Spacing.lg },
  }),
);
