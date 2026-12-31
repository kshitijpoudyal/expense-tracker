import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { DesktopScreen } from '@/components/desktop';
import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { Field, SwapText, Txt } from '@/components/text';
import { Chip, IconBadge, Link, PrimaryButton, Row } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { categories, IGNORE_LABELS, type CategoryId, type Ignore, type Rule } from '@/data/types';
import { useDesktop } from '@/lib/desktop';
import { success } from '@/lib/haptics';
import { makeStyles } from '@/lib/theme';

function describe(rule: Rule) {
  const actions = [
    rule.rename ? `rename to “${rule.rename}”` : null,
    rule.category ? `file under ${categories[rule.category].name}` : null,
    rule.ignore && rule.ignore !== 'none' ? `ignore ${IGNORE_LABELS[rule.ignore].toLowerCase()}` : null,
  ].filter(Boolean);
  return actions.join(', ') || 'no changes';
}

export default function Rules() {
  return useDesktop() ? <DesktopScreen page="rules" /> : <MobileRules />;
}

function MobileRules() {
  const styles = useStyles();
  const { rules, deleteRule, transactions } = useFinance();
  // Deleting takes a second tap to confirm.
  const [confirming, setConfirming] = useState<string | null>(null);
  // The rule being edited, or `new` while adding one.
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);

  return (
    <Screen title="Rules" back action={{ icon: 'add', label: 'New rule', onPress: () => setEditing('new') }}>
      <Txt style={styles.intro}>
        A rule renames, files or ignores every transaction whose name or statement text contains some words. A change you make to one transaction
        always wins over a rule.
      </Txt>
      <RowList
        items={rules}
        id={(rule) => rule.id}
        empty="No rules yet. Add one with the plus at the top, or from any transaction."
        render={(rule) => {
          const match = rule.match.toLowerCase();
          const count = transactions.filter((t) => `${t.bankMerchant}\n${t.description}`.toLowerCase().includes(match)).length;
          return (
            <Row
              left={<IconBadge name="flash-outline" />}
              title={`Contains “${rule.match}”`}
              subtitle={`${describe(rule)}, ${count} ${count === 1 ? 'match' : 'matches'}`}
              subtitleLines={2}
              onPress={() => setEditing(rule)}
              right={
                <Link
                  tone="warning"
                  label={confirming === rule.id ? 'Tap again' : 'Delete'}
                  onPress={() => {
                    if (confirming !== rule.id) return setConfirming(rule.id);
                    setConfirming(null);
                    deleteRule(rule.id);
                  }}
                />
              }
            />
          );
        }}
      />

      <Sheet visible={editing !== null} title={editing === 'new' ? 'New rule' : 'Edit rule'} onClose={() => setEditing(null)}>
        {editing !== null ? <RuleEditor rule={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

const IGNORES: Ignore[] = ['none', 'budget', 'all'];

function RuleEditor({ rule, onDone }: { rule: Rule | null; onDone: () => void }) {
  const styles = useStyles();
  const { addRule, categoryIds, updateRule, transactions } = useFinance();
  const [match, setMatch] = useState(rule?.match ?? '');
  const [rename, setRename] = useState(rule?.rename ?? '');
  const [category, setCategory] = useState<CategoryId | null>(rule?.category ?? null);
  const [ignore, setIgnore] = useState<Ignore | null>(rule?.ignore ?? null);
  const text = match.trim().toLowerCase();
  const count = text ? transactions.filter((t) => `${t.bankMerchant}\n${t.description}`.toLowerCase().includes(text)).length : 0;
  const ready = text.length > 0 && (rename.trim().length > 0 || category !== null || (ignore !== null && ignore !== 'none'));

  return (
    <>
      <Txt style={styles.label}>When the name or statement text contains</Txt>
      <Field value={match} onChangeText={setMatch} autoCapitalize="none" placeholder="NETFLIX" accessibilityLabel="Text to look for" />
      <SwapText containerStyle={{ marginTop: Spacing.sm }} style={styles.hint}>
        {text ? `${count} ${count === 1 ? 'transaction matches' : 'transactions match'}` : 'Type a few letters to see how many match'}
      </SwapText>

      <Txt style={styles.label}>Rename to (optional)</Txt>
      <Field value={rename} onChangeText={setRename} placeholder="Keep the bank's name" accessibilityLabel="New name" />

      <Txt style={styles.label}>Category</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Spacing.xl }} contentContainerStyle={styles.chips}>
        <Chip label="Don't change" active={category === null} onPress={() => setCategory(null)} />
        {categoryIds.map((id) => (
          <Chip key={id} label={categories[id].name} active={category === id} onPress={() => setCategory(id)} />
        ))}
      </ScrollView>

      <Txt style={styles.label}>Ignore</Txt>
      <View style={styles.wrap}>
        {IGNORES.map((i) => (
          <Chip key={i} label={IGNORE_LABELS[i]} active={(ignore ?? 'none') === i} onPress={() => setIgnore(i === 'none' ? null : i)} />
        ))}
      </View>

      <PrimaryButton
        label="Save rule"
        disabled={!ready}
        style={{ marginTop: Spacing.xl }}
        onPress={() => {
          success();
          const next = { match: match.trim(), rename: rename.trim() || null, category, ignore };
          if (rule) updateRule(rule.id, next);
          else addRule(next);
          onDone();
        }}
      />
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    intro: { fontSize: 14.5, lineHeight: 21, color: c.textSecondary, marginHorizontal: Spacing.xl, marginBottom: Spacing.lg },
    label: { fontSize: 14.5, color: c.textSecondary, marginTop: Spacing.lg, marginBottom: Spacing.sm },
    hint: { fontSize: 13.5, color: c.textSecondary },
    chips: { gap: Spacing.sm, paddingHorizontal: Spacing.xl },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  }),
);
