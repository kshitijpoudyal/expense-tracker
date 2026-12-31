import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Badge, Box, Button, ClosePanel, Dim, Press, Select, SidePanel, Slider, useKit } from '@/components/desktop/kit';
import { Reveal } from '@/components/reveal';
import { Icon, Roll, Swap, SwapText, Txt, webOutline } from '@/components/text';
import { RuleForm, SplitForm } from '@/components/transaction-forms';
import { Strike, TransactionIcon } from '@/components/transaction-row';
import { Chevron, Link, ProgressBar, Segmented, Toggle } from '@/components/ui';
import { useFinance } from '@/data/finance';
import { categories, categoryIds, isInflow, type CategoryId, type Ignore, type Transaction } from '@/data/types';
import { dayHeading, fullDate, money, monthLong, parseDate, shortDate } from '@/lib/format';
import { success, tick } from '@/lib/haptics';
import { APPEAR, REFLOW, VANISH } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

const IGNORES: Ignore[] = ['none', 'budget', 'all'];
/** How many past charges from the same merchant to list. */
const HISTORY = 8;

/** Everything about one transaction, changed in place. */
export function TransactionPanel({ transaction, open, onClose, onPick }: { transaction?: Transaction; open: boolean; onClose: () => void; onPick: (id: string) => void }) {
  return (
    <SidePanel own open={open} onClose={onClose} label="Transaction">
      {/* A new one starts over: nothing half typed or folded open is carried to it. */}
      {transaction ? <Details key={transaction.id} t={transaction} onPick={onPick} /> : <Dim>Pick a transaction to see more about it.</Dim>}
    </SidePanel>
  );
}

function Details({ t, onPick }: { t: Transaction; onPick: (id: string) => void }) {
  const kit = useKit();
  const styles = useStyles();
  const { c } = useTheme();
  const { budgets, spentInMonth, transactions, updateTransaction } = useFinance();
  const [unfolded, setUnfolded] = useState<null | 'category' | 'split' | 'rule'>(null);
  const flip = (which: typeof unfolded) => setUnfolded((now) => (now === which ? null : which));

  const filed = categories[t.category];
  const split = t.splits.length > 0;
  const inflow = isInflow(t);
  const ignored = t.ignore === 'all';
  const date = parseDate(t.date);
  const now = new Date();
  const budget = split ? undefined : budgets.find((b) => b.category === t.category);
  // The month this transaction is in, so the bar moves when you file it elsewhere or ignore it.
  const spent = budget ? spentInMonth(t.category, (date.getFullYear() - now.getFullYear()) * 12 + date.getMonth() - now.getMonth()) : 0;
  const over = budget !== undefined && spent > budget.limit;
  const history = transactions.filter((x) => x.id !== t.id && x.bankMerchant === t.bankMerchant).slice(0, HISTORY);

  return (
    <View>
      <View style={styles.between}>
        <Dim>{t.daysAgo < 7 ? dayHeading(t.daysAgo) : fullDate(t.date)}</Dim>
        <ClosePanel />
      </View>
      <View style={styles.title}>
        <View nativeID="picked-icon">
          <TransactionIcon transaction={t} size={52} />
        </View>
        <InlineText
          label="Name"
          value={t.merchant}
          placeholder={t.bankMerchant}
          style={styles.name}
          onSave={(name) => {
            success();
            updateTransaction(t.id, { name: name && name !== t.bankMerchant ? name : null });
          }}
        />
      </View>
      {t.merchant !== t.bankMerchant ? <Dim small style={{ marginBottom: 6 }}>{`Bank name: ${t.bankMerchant}`}</Dim> : null}
      <View nativeID="picked-amount" style={{ alignSelf: 'flex-start' }}>
        <Roll style={[kit.big, { color: ignored ? c.textSecondary : inflow ? c.positive : c.ink }]}>{`${inflow ? '+' : ''}${money(Math.abs(t.amount), { cents: true })}`}</Roll>
        <Strike on={ignored} />
      </View>
      {t.pending ? <Dim small>Pending. The bank may still change the amount.</Dim> : null}

      <Press aria-expanded={unfolded === 'category'} accessibilityHint="Changes the category" onPress={() => flip('category')} style={styles.category}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Dim small>Category</Dim>
          <SwapText numberOfLines={1} style={{ fontSize: 15, fontWeight: '600' }}>
            {split ? 'Split' : filed.name}
          </SwapText>
        </View>
        <Chevron open={unfolded === 'category'} />
      </Press>
      <Reveal open={unfolded === 'category'}>
        <View role="radiogroup" style={styles.choices}>
          {categoryIds.map((id) => {
            const on = !split && id === t.category;
            return (
              <View key={id} style={{ width: '50%' }}>
                <Press
                  accessibilityRole="radio"
                  aria-checked={on}
                  on={on}
                  hover={c.soft}
                  onPress={() => {
                    success();
                    updateTransaction(t.id, { category: id });
                    setUnfolded(null);
                  }}
                  style={styles.choice}>
                  <Badge icon={categories[id].icon} tint={categories[id].color} size={30} />
                  <Txt numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: on ? '600' : '500' }}>
                    {categories[id].name}
                  </Txt>
                </Press>
              </View>
            );
          })}
        </View>
      </Reveal>

      {budget ? (
        <Animated.View entering={APPEAR} exiting={VANISH} layout={REFLOW} style={{ gap: 8, marginTop: 6 }}>
          <View style={styles.between}>
            <SwapText containerStyle={{ flex: 1 }} numberOfLines={1} style={[kit.dim, kit.small]}>{`${filed.name} in ${monthLong(date)}`}</SwapText>
            <Roll style={{ fontSize: 13.5, fontWeight: '600', color: over ? c.warning : c.ink }}>{`${money(spent, { cents: false })} of ${money(budget.limit, { cents: false })}`}</Roll>
          </View>
          <ProgressBar value={spent / budget.limit} color={over ? c.warning : c.accent} />
        </Animated.View>
      ) : null}

      <View style={styles.part}>
        <View style={styles.set}>
          <Icon name="checkmark-outline" size={19} />
          <Txt style={styles.setText}>Reviewed</Txt>
          <Toggle label="Reviewed" value={t.reviewed} onValueChange={(reviewed) => updateTransaction(t.id, { reviewed })} />
        </View>
        <View style={styles.set}>
          <Icon name="repeat-outline" size={19} />
          <Txt style={styles.setText}>Repeats</Txt>
          <Toggle label="Repeats" value={t.recurring} onValueChange={(recurring) => updateTransaction(t.id, { recurring })} />
        </View>
        <View style={{ marginTop: 6 }}>
          <Segmented options={IGNORES} value={t.ignore} onChange={(ignore) => updateTransaction(t.id, { ignore })} labels={{ none: 'Count it', budget: 'Not in budget', all: 'Ignore' }} />
        </View>
      </View>

      <View style={{ gap: 10, marginTop: 14 }}>
        <Box>
          <Icon name="document-text-outline" size={18} color={c.textSecondary} />
          <InlineText label="Note" value={t.note} placeholder="Add a note" style={kit.input} onSave={(note) => updateTransaction(t.id, { note: note || null })} />
        </Box>
        <Box>
          <Icon name="pricetag-outline" size={18} color={c.textSecondary} />
          <InlineText
            label="Tags"
            value={t.tags.join(', ')}
            placeholder="Tags, separated by commas"
            style={kit.input}
            onSave={(text) => updateTransaction(t.id, { tags: [...new Set(text.split(',').map((tag) => tag.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))] })}
          />
        </Box>
      </View>

      <View style={{ flexDirection: 'row', gap: 20, paddingVertical: 14 }}>
        <Link label={unfolded === 'split' ? 'Close split' : split ? 'Change split' : 'Split'} onPress={() => flip('split')} />
        <Link label={unfolded === 'rule' ? 'Close rule' : 'Create a rule'} onPress={() => flip('rule')} />
      </View>
      <Reveal open={unfolded === 'split'}>
        <View style={{ paddingBottom: 18 }}>
          <Split t={t} onDone={() => setUnfolded(null)} />
        </View>
      </Reveal>
      <Reveal open={unfolded === 'rule'}>
        <View style={{ paddingBottom: 18 }}>
          <RuleForm transaction={t} onDone={() => setUnfolded(null)} />
        </View>
      </Reveal>

      <View style={[styles.part, { marginTop: 0 }]}>
        <Txt role="heading" aria-level={3} style={kit.h3}>
          From the bank
        </Txt>
        <Txt selectable style={{ fontSize: 13.5, marginTop: 6 }}>
          {t.description}
        </Txt>
        <Dim small>{`${[t.institution, t.account, t.accountMask].filter(Boolean).join(' ')}, ${fullDate(t.date, new Date(0))}`}</Dim>
      </View>

      {history.length ? (
        <View style={{ paddingTop: 18 }}>
          <Txt role="heading" aria-level={3} numberOfLines={1} style={kit.h3}>{`More from ${t.merchant}`}</Txt>
          <View style={{ marginHorizontal: -8, marginTop: 4 }}>
            {history.map((h) => (
              <Press key={h.id} onPress={() => onPick(h.id)} style={styles.past}>
                <Txt style={{ flex: 1, fontSize: 13.5 }}>{shortDate(h.date)}</Txt>
                <Txt style={{ fontSize: 13.5, fontVariant: ['tabular-nums'] }}>{money(Math.abs(h.amount), { cents: true })}</Txt>
              </Press>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Text you change where it stands. It saves when you press Enter or move on, and Escape puts it back. */
export function InlineText({ label, value, placeholder, style, onSave }: { label: string; value: string; placeholder?: string; style: object; onSave: (text: string) => void }) {
  const { c } = useTheme();
  const [text, setText] = useState(value);
  const [from, setFrom] = useState(value);
  if (from !== value) {
    setFrom(value);
    setText(value);
  }
  const save = () => {
    if (text.trim() !== value) onSave(text.trim());
    if (!text.trim()) setText(value);
  };
  return (
    <TextInput
      value={text}
      onChangeText={setText}
      onBlur={save}
      onSubmitEditing={(e) => (e.target as unknown as HTMLElement).blur()}
      onKeyPress={(e) => {
        if (e.nativeEvent.key !== 'Escape') return;
        e.stopPropagation();
        setText(value);
      }}
      accessibilityLabel={label}
      placeholder={placeholder}
      placeholderTextColor={c.textSecondary}
      selectionColor={c.accent}
      style={[style, webOutline]}
    />
  );
}

/** Two parts with a slider between them, or exact amounts for more parts. */
function Split({ t, onDone }: { t: Transaction; onDone: () => void }) {
  const kit = useKit();
  const { c, tone } = useTheme();
  const { setSplits } = useFinance();
  const total = Math.round(Math.abs(t.amount) * 100);
  const [exact, setExact] = useState(t.splits.length > 2);
  const [first, setFirst] = useState<CategoryId>(t.splits[0]?.category ?? t.category);
  const [second, setSecond] = useState<CategoryId>(t.splits[1]?.category ?? (t.category === 'other' ? 'shopping' : 'other'));
  const [cents, setCents] = useState(() => (t.splits.length ? Math.round(t.splits[0].amount * 100) : Math.round(total / 2)));
  const rest = total - cents;
  const share = total ? cents / total : 0;
  const options = categoryIds.map((id) => ({ value: id, label: categories[id].name }));
  const amount = (value: number) => money(value / 100, { cents: true });

  return (
    <Swap id={exact ? 'exact' : 'slider'}>
      {exact ? (
        <SplitForm transaction={t} onDone={onDone} />
      ) : (
        <View>
          <View aria-hidden style={{ flexDirection: 'row', gap: 2, height: 12 }}>
            <View style={{ flexGrow: share, flexBasis: 0, borderRadius: 4, backgroundColor: tone(categories[first].color) }} />
            <View style={{ flexGrow: 1 - share, flexBasis: 0, borderRadius: 4, backgroundColor: tone(categories[second].color) }} />
          </View>
          <Slider
            label={`Share for ${categories[first].name}`}
            text={`${amount(cents)} and ${amount(rest)}`}
            min={1}
            max={Math.max(total - 1, 1)}
            step={total > 2000 ? 100 : 1}
            value={cents}
            onChange={(value) => {
              tick();
              setCents(Math.min(value, total - 1));
            }}
          />
          {(
            [
              ['First category', first, setFirst, cents],
              ['Second category', second, setSecond, rest],
            ] as const
          ).map(([label, value, change, part]) => (
            <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 }}>
              <Select onCard label={label} value={value} onChange={change} options={options} style={{ flex: 1, height: 40 }} />
              <View style={{ width: 84, alignItems: 'flex-end' }}>
                <Txt style={[kit.amount, { fontVariant: ['tabular-nums'] }]}>{amount(part)}</Txt>
              </View>
            </View>
          ))}
          <Button
            label="Save split"
            disabled={first === second || cents <= 0 || rest <= 0}
            style={{ marginTop: 14 }}
            onPress={() => {
              success();
              setSplits(t.id, [
                { category: first, amount: cents / 100 },
                { category: second, amount: rest / 100 },
              ]);
              onDone();
            }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16, marginTop: 14 }}>
            <Link label="More parts or exact amounts" onPress={() => setExact(true)} />
            {t.splits.length ? (
              <Link
                label="Remove split"
                tone="warning"
                onPress={() => {
                  setSplits(t.id, []);
                  onDone();
                }}
              />
            ) : null}
          </View>
          {first === second ? <Dim small style={{ marginTop: 10, color: c.warning }}>Choose two different categories.</Dim> : null}
        </View>
      )}
    </Swap>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    title: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, marginBottom: 8 },
    name: { flex: 1, minWidth: 0, fontFamily: 'PlusJakartaSans_700Bold', fontSize: 23, letterSpacing: -0.7, color: c.ink, paddingHorizontal: 6, paddingVertical: 4, marginLeft: -4, borderRadius: 10 },
    category: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, marginHorizontal: -8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 14 },
    choices: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8, paddingBottom: 8 },
    choice: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 9, paddingVertical: 7, borderRadius: 14 },
    part: { marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderColor: c.border },
    set: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
    setText: { flex: 1, fontSize: 15, fontWeight: '600' },
    past: { flexDirection: 'row', alignItems: 'center', minHeight: 36, paddingHorizontal: 8, borderRadius: 12 },
  }),
);
