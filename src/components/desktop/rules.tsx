import { useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Badge, Box, Button, ClosePanel, Dim, Head, Named, Panel, Press, RowLine, Select, SidePanel, TableCell, TableHead, useKit, useRoom } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { SwapText, Txt, webOutline } from '@/components/text';
import { TransactionIcon } from '@/components/transaction-row';
import { EmptyRow, Link, Segmented } from '@/components/ui';
import { containing } from '@/data/filter';
import { useFinance } from '@/data/finance';
import { categories, categoryIds, type CategoryId, type Ignore, type Rule } from '@/data/types';
import { money, shortDate } from '@/lib/format';
import { success } from '@/lib/haptics';
import { APPEAR, REFLOW, ROW_IN, VANISH } from '@/lib/motion';
import { useTheme } from '@/lib/theme';

const IGNORES: Ignore[] = ['none', 'budget', 'all'];
const KEEP = ' keep';
/** How many of the transactions a rule applies to are shown while you write it. */
const EXAMPLES = 5;

export function Rules() {
  const kit = useKit();
  const { roomy } = useRoom();
  const { deleteRule, rules, transactions } = useFinance();
  const [picked, setPicked] = useState<string | 'new' | null>(null);
  // Deleting takes a second click to confirm.
  const [confirming, setConfirming] = useState<string | null>(null);
  const chosen = rules.find((r) => r.id === picked);
  const editing = chosen ? chosen.id : 'new';

  return (
    <Page
      title="Rules"
      scoped={false}
      side={
        <SidePanel open={picked !== null} onClose={() => setPicked(null)} label={chosen ? 'Edit rule' : 'New rule'}>
          <Editor key={editing} rule={chosen ?? null} onDone={() => setPicked(null)} />
        </SidePanel>
      }>
      <Panel list label="Your rules">
        <Head title="Your rules" list>
          {roomy && !chosen ? null : (
            <Animated.View entering={APPEAR} exiting={VANISH}>
              <Button label="New rule" icon="add" quiet onPress={() => setPicked('new')} style={{ minHeight: 40, paddingHorizontal: 16 }} />
            </Animated.View>
          )}
        </Head>
        <Dim style={{ paddingHorizontal: 14, paddingBottom: 16, maxWidth: 680 }}>
          A rule renames, files or ignores every transaction whose name or statement text contains some words. A change you make to one transaction always wins over a rule.
        </Dim>
        {rules.length ? (
          <View role="table">
            <TableHead cells={[{ label: 'Contains', flex: 5 }, { label: 'What it does', flex: 6 }, { label: 'Matches', flex: 2, end: true }, { label: 'Delete', flex: 2, hidden: true }]} />
            {rules.map((rule) => {
              const count = containing(transactions, rule.match).length;
              return (
                <Animated.View key={rule.id} role="row" entering={ROW_IN} exiting={VANISH} layout={REFLOW}>
                  <RowLine />
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Press on={picked === rule.id} aria-current={picked === rule.id ? 'true' : undefined} onPress={() => setPicked(rule.id)} style={[kit.row, { flex: 13, marginVertical: 2 }]}>
                      <TableCell flex={5}>
                        <Named left={<Badge icon="flash-outline" />} name={rule.match} />
                      </TableCell>
                      <TableCell flex={6}>
                        <SwapText style={kit.dim}>{describe(rule)}</SwapText>
                      </TableCell>
                      <TableCell flex={2} end>
                        <Txt style={kit.amount}>{count.toLocaleString('en-US')}</Txt>
                      </TableCell>
                    </Press>
                    <View style={{ flex: 2, alignItems: 'flex-end', paddingRight: 14 }}>
                      <Link
                        tone="warning"
                        label={confirming === rule.id ? 'Click again' : 'Delete'}
                        onPress={() => {
                          if (confirming !== rule.id) return setConfirming(rule.id);
                          setConfirming(null);
                          deleteRule(rule.id);
                        }}
                      />
                    </View>
                  </View>
                </Animated.View>
              );
            })}
          </View>
        ) : (
          <EmptyRow>No rules yet. Write one here, or start from any transaction.</EmptyRow>
        )}
      </Panel>
    </Page>
  );
}

function describe(rule: Rule) {
  const does = [
    rule.rename ? `Rename to ${rule.rename}` : null,
    rule.category ? `File under ${categories[rule.category].name}` : null,
    rule.ignore === 'budget' ? 'Leave out of budgets' : rule.ignore === 'all' ? 'Leave out of every total' : null,
  ].filter((x) => x !== null);
  return does.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(', ') || 'No changes';
}

function Editor({ rule, onDone }: { rule: Rule | null; onDone: () => void }) {
  'use no memo'; // The compiler can't see `categories` being filled in once your data has loaded.
  const kit = useKit();
  const { c } = useTheme();
  const { addRule, transactions, updateRule } = useFinance();
  const [match, setMatch] = useState(rule?.match ?? '');
  const [rename, setRename] = useState(rule?.rename ?? '');
  const [category, setCategory] = useState<CategoryId | null>(rule?.category ?? null);
  const [ignore, setIgnore] = useState<Ignore>(rule?.ignore ?? 'none');
  const found = containing(transactions, match);
  const ready = match.trim().length > 0 && (rename.trim().length > 0 || category !== null || ignore !== 'none');

  const save = () => {
    if (!ready) return;
    success();
    const next = { match: match.trim(), rename: rename.trim() || null, category, ignore: ignore === 'none' ? null : ignore };
    if (rule) updateRule(rule.id, next);
    else {
      addRule(next);
      setMatch('');
      setRename('');
      setCategory(null);
      setIgnore('none');
    }
    onDone();
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <Txt role="heading" aria-level={2} style={kit.h2}>
          {rule ? 'Edit rule' : 'New rule'}
        </Txt>
        <ClosePanel />
      </View>
      <Dim style={{ marginTop: 6, marginBottom: 6 }}>When the name or statement text contains</Dim>
      <Box>
        <TextInput value={match} onChangeText={setMatch} onSubmitEditing={save} autoCapitalize="none" placeholder="NETFLIX" placeholderTextColor={c.textSecondary} accessibilityLabel="Text to look for" style={[kit.input, webOutline]} />
      </Box>
      <Dim style={{ marginTop: 16, marginBottom: 6 }}>Rename to</Dim>
      <Box>
        <TextInput value={rename} onChangeText={setRename} onSubmitEditing={save} placeholder="Keep the bank's name" placeholderTextColor={c.textSecondary} accessibilityLabel="New name" style={[kit.input, webOutline]} />
      </Box>
      <Dim style={{ marginTop: 16, marginBottom: 6 }}>File under</Dim>
      <Select
        onCard
        label="File under"
        value={category ?? KEEP}
        onChange={(id) => setCategory(id === KEEP ? null : id)}
        options={[{ value: KEEP, label: "Don't change the category" }, ...categoryIds.map((id) => ({ value: id, label: categories[id].name }))]}
      />
      <Dim style={{ marginTop: 16, marginBottom: 6 }}>In totals</Dim>
      <Segmented options={IGNORES} value={ignore} onChange={setIgnore} labels={{ none: 'Count it', budget: 'Not in budget', all: 'Ignore' }} />
      <Button label={rule ? 'Save rule' : 'Add rule'} disabled={!ready} onPress={save} style={{ marginTop: 20 }} />

      <SwapText containerStyle={{ marginTop: 22 }} style={kit.h3}>
        {match.trim() ? `${found.length.toLocaleString('en-US')} ${found.length === 1 ? 'transaction matches' : 'transactions match'}` : 'Type a few letters to see what matches'}
      </SwapText>
      <View style={{ marginTop: 4 }}>
        {found.slice(0, EXAMPLES).map((t) => (
          <Animated.View key={t.id} entering={ROW_IN} exiting={VANISH} layout={REFLOW} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Named left={<TransactionIcon transaction={t} size={34} />} name={rename.trim() || t.merchant} note={shortDate(t.date)} size={14} />
            </View>
            <Txt style={{ fontSize: 14, fontWeight: '600' }}>{money(Math.abs(t.amount), { cents: true })}</Txt>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}
