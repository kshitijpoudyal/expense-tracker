import { useState } from 'react';
import { View } from 'react-native';

import { LineChart } from '@/components/charts';
import { CountUp, useIntro } from '@/components/count-up';
import { Badge, Column, Columns, Dim, GAP, Head, Named, Panel, Parts, RowLine, TableCell, TableHead, useKit } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { Roll, SwapText, Txt } from '@/components/text';
import { EmptyRow, Segmented } from '@/components/ui';
import { RANGES, useFinance, type Range } from '@/data/finance';
import { KIND_ICON } from '@/data/groups';
import type { Account } from '@/data/types';
import { compactMoney, fullDate, money, monthShort, parseDate } from '@/lib/format';
import { useTheme } from '@/lib/theme';

const whole = (value: number) => money(value, { cents: false });
const RANGE_WORDS: Record<Range, string> = { '1M': 'in a month', '3M': 'in 3 months', '6M': 'in 6 months', '1Y': 'in a year', All: 'since the start' };
const KIND_WORDS: Record<Account['kind'], string> = { checking: 'Checking', savings: 'Savings', investment: 'Investments', credit: 'Credit card', loan: 'Loan' };
/** How many days are named under the chart. */
const LABELS = 7;

export function NetWorth() {
  const { accounts } = useFinance();
  return (
    <Page title="Net worth">
      <Columns>
        <Column span={8}>
          <History />
        </Column>
        <Column span={4}>
          <MadeOf />
        </Column>
      </Columns>
      <Columns style={{ marginTop: GAP }}>
        <Column span={1}>
          <Accounts title="Assets" items={accounts.filter((a) => a.kind !== 'credit' && a.kind !== 'loan')} />
        </Column>
        <Column span={1}>
          <Accounts title="Debt" items={accounts.filter((a) => a.kind === 'credit' || a.kind === 'loan')} />
        </Column>
      </Columns>
    </Page>
  );
}

function History() {
  const kit = useKit();
  const { netWorthDays, netWorthRange, totals } = useFinance();
  const [range, setRange] = useState<Range>('6M');
  const [scrub, setScrub] = useState<number | null>(null);
  const intro = useIntro();
  const values = netWorthRange(range);
  const days = netWorthDays(range);
  const shown = scrub === null ? totals.netWorth : (values[scrub] ?? totals.netWorth);
  const change = shown - values[0];
  const growth = values[0] ? Math.round((Math.abs(change) / Math.abs(values[0])) * 100) : 0;
  const last = days.length - 1;
  const count = Math.min(LABELS, days.length);
  const nameOf = (iso: string) => {
    const d = parseDate(iso);
    return range === 'All' ? `${monthShort(d)} ${d.getFullYear()}` : `${monthShort(d)} ${d.getDate()}`;
  };
  const xLabels = days[0] === days[last] ? [] : Array.from({ length: count }, (_, i) => Math.round((i / (count - 1)) * last)).map((at) => ({ at, text: nameOf(days[at]) }));

  return (
    <Panel fill label="Net worth over time">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16 }}>
        <View>
          <SwapText style={kit.dim}>{scrub === null ? 'Net worth now' : fullDate(days[scrub] ?? days[last])}</SwapText>
          <CountUp intro={intro} values={values} style={kit.huge}>
            {shown}
          </CountUp>
          <SwapText style={kit.dim}>{`${change >= 0 ? 'Up' : 'Down'} ${whole(Math.abs(change))}${growth ? `, or ${growth}%,` : ''} ${scrub === null ? RANGE_WORDS[range] : 'by then'}`}</SwapText>
        </View>
        <View style={{ width: 300 }}>
          <Segmented
            options={RANGES}
            value={range}
            onChange={(r) => {
              setScrub(null);
              setRange(r);
            }}
          />
        </View>
      </View>
      <View style={{ marginTop: 18 }}>
        <LineChart label={`Net worth ${RANGE_WORDS[range]}`} height={300} values={values} yLabel={compactMoney} xLabels={xLabels} intro={intro} onScrub={setScrub} />
      </View>
    </Panel>
  );
}

function MadeOf() {
  const { c } = useTheme();
  const { accounts, totals } = useFinance();
  const loans = accounts.filter((a) => a.kind === 'loan').reduce((t, a) => t + a.balance, 0);
  const part = (label: string, value: number, color: string) => ({ label, value, text: whole(value), color });
  const own = [part('Investments', totals.investments, c.accent), part('Savings', totals.savings, c.second), part('Checking', totals.checking, c.textSecondary)];
  const owe = [part('Cards', totals.credit, c.warning), ...(loans ? [part('Loans', loans, c.textSecondary)] : [])];
  return (
    <Panel fill label="What it is made of">
      <Total title="What you own" value={totals.assets} />
      <Parts parts={own} />
      <View style={{ height: 22 }} />
      <Total title="What you owe" value={totals.debt} />
      <Parts parts={owe} />
    </Panel>
  );
}

function Total({ title, value }: { title: string; value: number }) {
  const kit = useKit();
  return (
    <View style={{ marginBottom: 12 }}>
      <Txt role="heading" aria-level={2} style={kit.h2}>
        {title}
      </Txt>
      <Roll style={kit.big}>{whole(value)}</Roll>
    </View>
  );
}

function Accounts({ title, items }: { title: string; items: Account[] }) {
  const kit = useKit();
  const { household } = useFinance();
  const partner = household.partner?.name.split(' ')[0];
  const sorted = [...items].sort((a, b) => b.balance - a.balance);
  return (
    <Panel list fill label={title}>
      <Head title={title} list>
        <Dim small>{`${items.length} ${items.length === 1 ? 'account' : 'accounts'}`}</Dim>
      </Head>
      {items.length ? (
        <View role="table" style={{ marginTop: 4 }}>
          <TableHead cells={[{ label: 'Account', flex: 6 }, { label: 'Kind', flex: 3 }, ...(partner ? [{ label: 'Whose', flex: 2 }] : []), { label: 'Balance', flex: 3, end: true }]} />
          {sorted.map((a) => (
            <View key={a.id} role="row">
              <RowLine />
              <View style={kit.row}>
                <TableCell flex={6}>
                  <Named left={<Badge icon={KIND_ICON[a.kind]} />} name={a.name} note={`${a.institution}${a.mask ? ` ${a.mask}` : ''}`} />
                </TableCell>
                <TableCell flex={3}>
                  <Dim lines={1}>{KIND_WORDS[a.kind]}</Dim>
                </TableCell>
                {partner ? (
                  <TableCell flex={2}>
                    <Dim lines={1}>{a.owner === 'joint' ? 'Joint' : a.owner === 'me' ? 'Yours' : partner}</Dim>
                  </TableCell>
                ) : null}
                <TableCell flex={3} end>
                  <Roll style={kit.amount}>{money(a.balance, { cents: true })}</Roll>
                </TableCell>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <EmptyRow>No accounts here.</EmptyRow>
      )}
    </Panel>
  );
}
