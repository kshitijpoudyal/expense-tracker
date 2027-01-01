import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LineChart } from '@/components/charts';
import { CountUp, useIntro } from '@/components/count-up';
import { DesktopScreen } from '@/components/desktop';
import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { Roll, Swap, SwapText, Txt } from '@/components/text';
import { Amount, Card, Divider, IconBadge, Row, SectionLabel, Segmented, Trailing, TrendPill } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { RANGES, useFinance, type Range } from '@/data/finance';
import { KIND_ICON } from '@/data/groups';
import type { Account } from '@/data/types';
import { useDesktop } from '@/lib/desktop';
import { compactMoney, money } from '@/lib/format';
import { makeStyles } from '@/lib/theme';

const TABS = ['Summary', 'Assets', 'Debt'] as const;

const RANGE_WORDS: Record<Range, string> = { '1M': 'in a month', '3M': 'in 3 months', '6M': 'in 6 months', '1Y': 'in a year', All: 'since the start' };

export default function NetWorth() {
  return useDesktop() ? <DesktopScreen page="net-worth" /> : <MobileNetWorth />;
}

function MobileNetWorth() {
  const styles = useStyles();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Summary');
  const [range, setRange] = useState<Range>('6M');
  const [scrub, setScrub] = useState<number | null>(null);
  const intro = useIntro();
  const { accounts, netWorthRange, totals } = useFinance();
  const values = netWorthRange(range);
  const shown = scrub === null ? totals.netWorth : (values[scrub] ?? totals.netWorth);
  const change = shown - values[0];
  const growth = values[0] ? (change / Math.abs(values[0])) * 100 : 0;

  const assetAccounts = accounts.filter((a) => ['checking', 'savings', 'investment'].includes(a.kind));
  const debtAccounts = accounts.filter((a) => ['credit', 'loan'].includes(a.kind));

  return (
    <Screen title="Net worth" back scoped tabs={TABS} activeTab={tab} onTab={setTab}>
      <Swap id={tab}>
        {tab === 'Summary' ? (
          <>
            <Card style={styles.pad}>
              <SwapText style={styles.caption}>{scrub === null ? 'Net worth now' : 'Net worth then'}</SwapText>
              <CountUp intro={intro} values={values} style={styles.hero}>
                {shown}
              </CountUp>
              <SwapText style={styles.caption}>{`${change >= 0 ? 'Up' : 'Down'} ${money(Math.abs(change), { cents: false })} ${scrub === null ? RANGE_WORDS[range] : 'by then'}`}</SwapText>
              <View style={{ marginVertical: Spacing.md }}>
                <LineChart label={`Net worth ${RANGE_WORDS[range]}`} height={160} values={values} yLabel={compactMoney} intro={intro} onScrub={setScrub} />
              </View>
              <Segmented
                options={RANGES}
                value={range}
                onChange={(r) => {
                  setScrub(null);
                  setRange(r);
                }}
              />
            </Card>

            <SectionLabel>What it is made of</SectionLabel>
            <Card>
              <Row left={<IconBadge name="cash-outline" />} title="Assets" right={<Amount>{money(totals.assets, { cents: false })}</Amount>} />
              <Divider />
              <Row left={<IconBadge name="card-outline" />} title="Debt" right={<Amount>{money(-totals.debt || 0, { cents: false })}</Amount>} />
              <Divider />
              <Row
                left={<IconBadge name="wallet-outline" />}
                title="Net worth"
                right={
                  <Trailing>
                    <TrendPill value={`${Math.abs(Math.round(growth))}%`} down={growth < 0} tone={growth < 0 ? 'warning' : 'positive'} />
                    <Amount>{money(totals.netWorth, { cents: false })}</Amount>
                  </Trailing>
                }
              />
            </Card>
          </>
        ) : (
          <AccountList
            heading={tab === 'Assets' ? 'Total assets' : 'Total debt'}
            total={tab === 'Assets' ? totals.assets : totals.debt}
            items={tab === 'Assets' ? assetAccounts : debtAccounts}
          />
        )}
      </Swap>
    </Screen>
  );
}

function AccountList({ heading, total, items }: { heading: string; total: number; items: Account[] }) {
  const styles = useStyles();
  return (
    <>
      <Card style={styles.pad}>
        <Txt style={styles.caption}>{heading}</Txt>
        <Roll style={styles.hero}>{money(total, { cents: false })}</Roll>
        <Txt style={styles.caption}>
          {items.length} linked {items.length === 1 ? 'account' : 'accounts'}
        </Txt>
      </Card>
      <SectionLabel>Accounts</SectionLabel>
      <RowList
        items={items}
        id={(a) => a.id}
        empty="No accounts here."
        render={(a) => (
          <Row
            left={<IconBadge name={KIND_ICON[a.kind]} />}
            title={a.name}
            subtitle={`${a.institution}${a.mask ? ` ${a.mask}` : ''}`}
            right={<Amount>{money(a.balance, { cents: true })}</Amount>}
          />
        )}
      />
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    pad: { paddingHorizontal: Spacing.xl, paddingVertical: 18 },
    caption: { fontSize: 14.5, color: c.textSecondary },
    hero: { fontSize: 40, lineHeight: 48, fontWeight: '700', letterSpacing: -1.4 },
  }),
);
