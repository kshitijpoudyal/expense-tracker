import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { OptionList, Sheet, TextSheet, usePick } from '@/components/sheet';
import { Tap } from '@/components/tap';
import { Icon, Roll, SwapText, Txt } from '@/components/text';
import { RuleForm, SplitForm } from '@/components/transaction-forms';
import { Strike, TransactionRow } from '@/components/transaction-row';
import { Amount, Card, Chevron, Divider, EmptyRow, IconBadge, ProgressBar, Row, SectionLabel, SwapIcon, Toggle } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { categories, IGNORE_LABELS, isInflow, type CategoryId, type Ignore } from '@/data/types';
import { useDesktop } from '@/lib/desktop';
import { dayHeading, fullDate, money } from '@/lib/format';
import { success } from '@/lib/haptics';
import { APPEAR, REFLOW, VANISH } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

type Open = null | 'category' | 'rename' | 'ignore' | 'tags' | 'note' | 'rule' | 'split';

const IGNORES = Object.keys(IGNORE_LABELS) as Ignore[];
/** How many past charges from the same merchant to list. */
const HISTORY = 12;

export default function TransactionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // On desktop a transaction opens beside the list.
  return useDesktop() ? <Redirect href={{ pathname: '/transactions', params: { id } }} /> : <MobileTransaction />;
}

function MobileTransaction() {
  const styles = useStyles();
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { budgets, categoryIds, spentInMonth, transactions, updateTransaction } = useFinance();
  const [open, setOpen] = useState<Open>(null);
  const t = transactions.find((x) => x.id === id);
  const close = () => setOpen(null);
  const category = usePick((next: CategoryId) => {
    success();
    updateTransaction(id, { category: next });
    close();
  });
  const ignore = usePick((next: Ignore) => {
    success();
    updateTransaction(id, { ignore: next });
    close();
  });

  if (!t) {
    return (
      <Screen title="Transaction" back>
        <Card>
          <EmptyRow>This transaction is no longer available. The bank may have replaced it when it posted.</EmptyRow>
        </Card>
      </Screen>
    );
  }

  const filed = categories[t.category];
  const split = t.splits.length > 0;
  const inflow = isInflow(t);
  const ignored = t.ignore === 'all';
  const history = transactions.filter((x) => x.id !== t.id && x.bankMerchant === t.bankMerchant).slice(0, HISTORY);
  // The bar shows the month this transaction is in, so it moves when you change the category or ignore it.
  const now = new Date();
  const [year, month] = t.date.split('-').map(Number);
  const budget = split ? undefined : budgets.find((b) => b.category === t.category);
  const spent = budget ? spentInMonth(t.category, (year - now.getFullYear()) * 12 + (month - 1 - now.getMonth())) : 0;
  const over = budget !== undefined && spent > budget.limit;

  return (
    <Screen title={t.daysAgo < 7 ? dayHeading(t.daysAgo) : fullDate(t.date)} back>
      <View style={styles.hero}>
        <SwapText style={styles.name}>{t.merchant}</SwapText>
        <View>
          <Roll style={[styles.amount, { color: ignored ? c.textSecondary : inflow ? c.positive : c.ink }]}>{`${inflow ? '+' : ''}${money(Math.abs(t.amount), { cents: true })}`}</Roll>
          <Strike on={ignored} />
        </View>
        <Tap onPress={() => setOpen('category')} style={styles.category} accessibilityHint="Changes the category">
          <SwapIcon name={split ? 'git-branch-outline' : filed.icon} size={19} color={c.accent} />
          <SwapText style={styles.categoryText}>{split ? 'Split' : filed.name}</SwapText>
          <Icon name="chevron-down" size={16} color={c.accent} />
        </Tap>
        {t.pending ? (
          <Animated.View entering={APPEAR} exiting={VANISH}>
            <Txt style={styles.pending}>Pending. The bank may still change the amount.</Txt>
          </Animated.View>
        ) : null}
      </View>

      {budget ? (
        <Animated.View entering={APPEAR} exiting={VANISH} layout={REFLOW} style={{ marginBottom: Spacing.md }}>
          <Card style={styles.budget}>
            <View style={styles.between}>
              <SwapText containerStyle={{ flex: 1 }} style={{ fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{`${filed.name} budget`}</SwapText>
              <Amount style={{ fontSize: 15, fontWeight: '600', color: over ? c.warning : c.ink }}>{`${money(spent, { cents: false })} of ${money(budget.limit, { cents: false })}`}</Amount>
            </View>
            <ProgressBar value={spent / budget.limit} color={over ? c.warning : c.accent} />
          </Card>
        </Animated.View>
      ) : null}

      <Card>
        <Row
          left={<IconBadge name="pencil-outline" />}
          title="Rename"
          subtitle={t.merchant !== t.bankMerchant ? `Bank name: ${t.bankMerchant}` : undefined}
          right={<Chevron />}
          onPress={() => setOpen('rename')}
        />
        <Divider />
        <Row
          left={<IconBadge name="repeat-outline" />}
          title="Repeats"
          right={<Toggle label="Repeats" value={t.recurring} onValueChange={(recurring) => updateTransaction(t.id, { recurring })} />}
        />
        <Divider />
        <Row
          left={<IconBadge name="eye-off-outline" />}
          title="Ignore"
          subtitle={t.ignore === 'none' ? 'Counts in every total' : IGNORE_LABELS[t.ignore]}
          right={<Chevron />}
          onPress={() => setOpen('ignore')}
        />
        <Divider />
        <Row
          left={<IconBadge name="checkmark-outline" />}
          title="Reviewed"
          right={<Toggle label="Reviewed" value={t.reviewed} onValueChange={(reviewed) => updateTransaction(t.id, { reviewed })} />}
        />
      </Card>

      <Card style={{ marginTop: Spacing.md }}>
        <Row
          left={<IconBadge name="pricetag-outline" />}
          title={t.tags.length ? 'Tags' : 'Add tags'}
          subtitle={t.tags.length ? t.tags.map((tag) => `#${tag}`).join('  ') : undefined}
          right={<Chevron />}
          onPress={() => setOpen('tags')}
        />
        <Divider />
        <Row
          left={<IconBadge name="document-text-outline" />}
          title={t.note ? 'Note' : 'Add a note'}
          subtitle={t.note || undefined}
          subtitleLines={3}
          right={<Chevron />}
          onPress={() => setOpen('note')}
        />
        <Divider />
        <Row
          left={<IconBadge name="git-branch-outline" />}
          title="Split"
          subtitle={split ? t.splits.map((s) => `${categories[s.category].name} ${money(s.amount)}`).join(', ') : undefined}
          subtitleLines={2}
          right={<Chevron />}
          onPress={() => setOpen('split')}
        />
        <Divider />
        <Row left={<IconBadge name="flash-outline" />} title="Create a rule" right={<Chevron />} onPress={() => setOpen('rule')} />
      </Card>

      <SectionLabel>From the bank</SectionLabel>
      <Card style={styles.bank}>
        <Fact label="Statement text" value={t.description} />
        <Fact label="Account" value={`${t.institution || t.account}${t.accountMask ? ` ${t.accountMask}` : ''}`} />
        <Fact label="Date" value={fullDate(t.date, new Date(0))} />
      </Card>

      {history.length ? (
        <>
          <SectionLabel>{`More from ${t.merchant}`}</SectionLabel>
          <RowList items={history} id={(h) => h.id} render={(h) => <TransactionRow transaction={h} dated />} />
        </>
      ) : null}

      <Sheet visible={open === 'category'} title="Category" onClose={close}>
        <OptionList
          options={categoryIds.map((id) => ({ value: id, label: categories[id].name, left: <IconBadge name={categories[id].icon} size={38} tint={categories[id].color} /> }))}
          value={category.picked ?? (split ? null : t.category)}
          onChange={category.pick}
        />
      </Sheet>

      <Sheet visible={open === 'ignore'} title="Ignore" onClose={close}>
        <Txt style={styles.hint}>From budget keeps it in your spending but out of budgets. From everything leaves it out of every total.</Txt>
        <OptionList options={IGNORES.map((i) => ({ value: i, label: IGNORE_LABELS[i] }))} value={ignore.picked ?? t.ignore} onChange={ignore.pick} />
      </Sheet>

      <TextSheet
        visible={open === 'rename'}
        title="Rename"
        initial={t.merchant}
        placeholder={t.bankMerchant}
        hint={`Leave empty to go back to the bank's name, ${t.bankMerchant}.`}
        onClose={close}
        onSave={(name) => {
          success();
          updateTransaction(t.id, { name: name && name !== t.bankMerchant ? name : null });
          close();
        }}
      />

      <TextSheet
        visible={open === 'tags'}
        title="Tags"
        initial={t.tags.join(', ')}
        placeholder="vacation, reimbursable"
        hint="Separate tags with commas."
        onClose={close}
        onSave={(text) => {
          success();
          const tags = [...new Set(text.split(',').map((tag) => tag.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))];
          updateTransaction(t.id, { tags });
          close();
        }}
      />

      <TextSheet
        visible={open === 'note'}
        title="Note"
        initial={t.note}
        placeholder="Anything you want to remember"
        multiline
        onClose={close}
        onSave={(note) => {
          success();
          updateTransaction(t.id, { note: note || null });
          close();
        }}
      />

      <Sheet visible={open === 'rule'} title="Create a rule" onClose={close}>
        {open === 'rule' ? <RuleForm transaction={t} onDone={close} /> : null}
      </Sheet>

      <Sheet visible={open === 'split'} title="Split" onClose={close}>
        {open === 'split' ? <SplitForm transaction={t} onDone={close} /> : null}
      </Sheet>
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View>
      <Txt style={styles.factLabel}>{label}</Txt>
      <Txt selectable style={{ fontSize: 15 }}>
        {value}
      </Txt>
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    hero: { alignItems: 'center', gap: Spacing.xs, paddingHorizontal: Spacing.xl, paddingTop: Spacing.md, paddingBottom: Spacing.xxl },
    name: { fontSize: 17, color: c.textSecondary, textAlign: 'center' },
    amount: { fontSize: 46, lineHeight: 56, fontWeight: '700', letterSpacing: -1.6 },
    category: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 46, borderRadius: Radius.pill, paddingHorizontal: Spacing.lg, marginTop: Spacing.sm, backgroundColor: c.soft },
    categoryText: { fontSize: 15.5, fontWeight: '600', color: c.accent },
    pending: { fontSize: 14, color: c.textSecondary, textAlign: 'center', marginTop: Spacing.sm },
    budget: { paddingHorizontal: Spacing.xl, paddingVertical: Spacing.lg, gap: 10 },
    between: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
    bank: { paddingHorizontal: Spacing.xl, paddingVertical: Spacing.lg, gap: Spacing.md },
    factLabel: { fontSize: 13.5, color: c.textSecondary, marginBottom: 1 },
    hint: { fontSize: 14.5, lineHeight: 21, color: c.textSecondary, marginVertical: Spacing.sm },
  }),
);
