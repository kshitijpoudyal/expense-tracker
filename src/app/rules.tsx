import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { Card, Divider, EmptyRow, IconBadge, PrimaryButton, Row } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { categories, categoryIds, IGNORE_LABELS, type CategoryId, type Ignore, type Rule } from '@/data/types';

function describe(rule: Rule) {
  const actions = [
    rule.rename ? `rename to “${rule.rename}”` : null,
    rule.category ? `file under ${categories[rule.category].name}` : null,
    rule.ignore && rule.ignore !== 'none' ? `ignore ${IGNORE_LABELS[rule.ignore].toLowerCase()}` : null,
  ].filter(Boolean);
  return actions.join(', ') || 'no changes';
}

export default function Rules() {
  const { rules, deleteRule, transactions } = useFinance();
  // Deleting takes a second tap to confirm.
  const [confirming, setConfirming] = useState<string | null>(null);
  // The rule being edited, or `new` while adding one.
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);

  return (
    <Screen title="Rules" variant="plain" back rightIcon="add" onRight={() => setEditing('new')}>
      <Text style={styles.intro}>
        Rules rename, categorize or ignore transactions whose name or statement description contains some text. Add one with +, tap a rule to
        change it, or create one from any transaction. Changes you make to a single transaction always win over a rule.
      </Text>
      <Card>
        {rules.length === 0 ? <EmptyRow>No rules yet.</EmptyRow> : null}
        {rules.map((rule, i) => {
          const match = rule.match.toLowerCase();
          const count = transactions.filter((t) => `${t.bankMerchant}\n${t.description}`.toLowerCase().includes(match)).length;
          return (
            <View key={rule.id}>
              {i > 0 ? <Divider /> : null}
              <Row
                left={<IconBadge name="flash-outline" />}
                title={`Contains “${rule.match}”`}
                subtitle={`${describe(rule)} · ${count} ${count === 1 ? 'match' : 'matches'}`}
                onPress={() => setEditing(rule)}
                right={
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      if (confirming !== rule.id) return setConfirming(rule.id);
                      setConfirming(null);
                      deleteRule(rule.id);
                    }}>
                    <Text style={styles.delete}>{confirming === rule.id ? 'Tap again' : 'Delete'}</Text>
                  </Pressable>
                }
              />
            </View>
          );
        })}
      </Card>

      <Sheet visible={editing !== null} title={editing === 'new' ? 'New Rule' : 'Edit Rule'} onClose={() => setEditing(null)}>
        {editing !== null ? <RuleEditor rule={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

const IGNORES: Ignore[] = ['none', 'budget', 'all'];

function RuleEditor({ rule, onDone }: { rule: Rule | null; onDone: () => void }) {
  const { addRule, updateRule, transactions } = useFinance();
  const [match, setMatch] = useState(rule?.match ?? '');
  const [rename, setRename] = useState(rule?.rename ?? '');
  const [category, setCategory] = useState<CategoryId | null>(rule?.category ?? null);
  const [ignore, setIgnore] = useState<Ignore | null>(rule?.ignore ?? null);
  const text = match.trim().toLowerCase();
  const count = text ? transactions.filter((t) => `${t.bankMerchant}\n${t.description}`.toLowerCase().includes(text)).length : 0;
  const ready = text.length > 0 && (rename.trim().length > 0 || category !== null || (ignore !== null && ignore !== 'none'));

  const chip = (label: string, active: boolean, onPress: () => void) => (
    <Pressable key={label} onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );

  return (
    <>
      <Text style={styles.fieldLabel}>When the name or statement description contains</Text>
      <TextInput
        value={match}
        onChangeText={setMatch}
        style={styles.input}
        autoCapitalize="none"
        placeholder="e.g. NETFLIX"
        placeholderTextColor={Colors.textMuted}
      />
      <Text style={styles.hint}>{text ? `${count} ${count === 1 ? 'transaction matches' : 'transactions match'}` : ' '}</Text>

      <Text style={[styles.fieldLabel, { marginTop: Spacing.md }]}>Rename to (optional)</Text>
      <TextInput value={rename} onChangeText={setRename} style={styles.input} placeholder="Keep the bank's name" placeholderTextColor={Colors.textMuted} />

      <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Category</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {chip("Don't change", category === null, () => setCategory(null))}
        {categoryIds.map((c) => chip(categories[c].name, category === c, () => setCategory(c)))}
      </ScrollView>

      <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Ignore</Text>
      <View style={styles.wrap}>{IGNORES.map((i) => chip(IGNORE_LABELS[i], (ignore ?? 'none') === i, () => setIgnore(i === 'none' ? null : i)))}</View>

      <PrimaryButton
        label="Save rule"
        disabled={!ready}
        style={{ marginTop: Spacing.lg }}
        onPress={() => {
          const next = { match: match.trim(), rename: rename.trim() || null, category, ignore };
          if (rule) updateRule(rule.id, next);
          else addRule(next);
          onDone();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: 14, lineHeight: 20, color: Colors.textSecondary, marginHorizontal: Spacing.xl + 4, marginVertical: Spacing.lg },
  delete: { fontSize: 14, fontWeight: '600', color: Colors.accent },
  fieldLabel: { fontSize: 14, color: Colors.textSecondary, marginBottom: Spacing.sm },
  hint: { fontSize: 13, color: Colors.textMuted, marginTop: Spacing.xs },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    fontSize: 16,
    color: Colors.text,
    backgroundColor: Colors.background,
  },
  chips: { gap: Spacing.sm, paddingTop: Spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, paddingTop: Spacing.sm },
  chip: { paddingHorizontal: Spacing.md, paddingVertical: 7, borderRadius: Radius.pill, backgroundColor: Colors.chip },
  chipActive: { backgroundColor: Colors.ink },
  chipText: { fontSize: 13, color: Colors.text },
  chipTextActive: { color: Colors.white },
});
