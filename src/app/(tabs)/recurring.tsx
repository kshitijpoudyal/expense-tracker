import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DesktopScreen } from '@/components/desktop';
import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { Roll, Swap, SwapText, Txt } from '@/components/text';
import { Amount, Avatar, Card, Row, SectionLabel } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import type { Recurring } from '@/data/types';
import { useDesktop } from '@/lib/desktop';
import { addDays, DAYS, money, relativeDue } from '@/lib/format';
import { BLEND } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

const TABS = ['Upcoming', 'All'] as const;

export default function RecurringScreen() {
  return useDesktop() ? <DesktopScreen page="recurring" /> : <MobileRecurring />;
}

function MobileRecurring() {
  const styles = useStyles();
  const { recurring } = useFinance();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Upcoming');
  const soon = recurring.filter((r) => r.dueIn <= 7);
  const later = recurring.filter((r) => r.dueIn > 7);
  const subscriptions = recurring.filter((r) => r.kind === 'subscription');
  const bills = recurring.filter((r) => r.kind === 'bill');
  const sum = (list: Recurring[]) => money(list.reduce((t, r) => t + r.amount, 0), { cents: false });

  return (
    <Screen title="Recurring" tabs={TABS} activeTab={tab} onTab={setTab}>
      <Swap id={tab}>
        {tab === 'Upcoming' ? (
          <>
            <Card style={styles.pad}>
              <Txt style={styles.caption}>Due in the next 7 days</Txt>
              <Roll style={styles.hero}>{sum(soon)}</Roll>
              <SwapText style={styles.caption}>{`${soon.length} ${soon.length === 1 ? 'charge' : 'charges'}`}</SwapText>
              <Calendar dueDays={recurring.map((r) => r.dueIn)} />
            </Card>
            <SectionLabel>Coming up</SectionLabel>
            <List items={soon} />
            <SectionLabel>Later</SectionLabel>
            <List items={later} />
          </>
        ) : (
          <>
            <View style={styles.pair}>
              <Total label="Subscriptions" value={sum(subscriptions)} count={subscriptions.length} />
              <Total label="Bills" value={sum(bills)} count={bills.length} />
            </View>
            <SectionLabel>Subscriptions</SectionLabel>
            <List items={subscriptions} />
            <SectionLabel>Bills and utilities</SectionLabel>
            <List items={bills} />
          </>
        )}
      </Swap>
    </Screen>
  );
}

function List({ items }: { items: Recurring[] }) {
  return (
    <RowList
      items={items}
      id={(r) => r.id}
      empty="Nothing here yet."
      render={(r) => (
        <Row
          left={<Avatar label={r.name} color={r.color} />}
          title={r.name}
          subtitle={relativeDue(r.dueIn)}
          right={<Amount>{`${r.approximate ? '~' : ''}${money(r.amount)}`}</Amount>}
        />
      )}
    />
  );
}

function Total({ label, value, count }: { label: string; value: string; count: number }) {
  const styles = useStyles();
  return (
    <Card style={[styles.pad, { flex: 1, marginHorizontal: 0 }]}>
      <Txt style={styles.caption}>{label}</Txt>
      <Roll style={styles.total}>{value}</Roll>
      <SwapText style={styles.caption}>{`a month, ${count} active`}</SwapText>
    </Card>
  );
}

/** Two weeks starting from the Sunday of the current week. */
function Calendar({ dueDays }: { dueDays: number[] }) {
  const styles = useStyles();
  const { c } = useTheme();
  const today = new Date();
  const start = addDays(today, -today.getDay());
  const days = Array.from({ length: 14 }, (_, i) => {
    const offset = i - today.getDay();
    return { date: addDays(start, i).getDate(), offset, due: offset > 0 && dueDays.includes(offset) };
  });

  return (
    <View style={styles.calendar}>
      <View style={styles.week}>
        {DAYS.map((d) => (
          <Txt key={d} allowFontScaling={false} style={styles.dayName}>
            {d}
          </Txt>
        ))}
      </View>
      {[days.slice(0, 7), days.slice(7)].map((week, w) => (
        <View key={w} style={styles.week}>
          {week.map((d) => {
            const now = d.offset === 0;
            return (
              <View
                key={d.offset}
                accessible
                accessibilityLabel={`${d.date}${now ? ', today' : ''}${d.due ? ', a charge is due' : ''}`}
                style={styles.cell}>
                <Animated.View style={[styles.day, { backgroundColor: now ? c.accent : d.due ? c.soft : `${c.soft}00` }, BLEND]}>
                  <Txt allowFontScaling={false} style={{ fontSize: 15, fontWeight: now || d.due ? '700' : '500', color: now ? c.onAccent : d.due ? c.accent : d.offset < 0 ? c.textSecondary : c.ink }}>
                    {d.date}
                  </Txt>
                </Animated.View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    pad: { paddingHorizontal: Spacing.xl, paddingVertical: 18 },
    caption: { fontSize: 14.5, color: c.textSecondary },
    hero: { fontSize: 40, lineHeight: 48, fontWeight: '700', letterSpacing: -1.4 },
    pair: { flexDirection: 'row', gap: Spacing.md, marginHorizontal: Spacing.lg },
    total: { fontSize: 28, lineHeight: 36, fontWeight: '700', letterSpacing: -0.8 },
    calendar: { marginTop: Spacing.lg, marginHorizontal: -Spacing.sm },
    week: { flexDirection: 'row' },
    dayName: { flex: 1, textAlign: 'center', fontSize: 12, color: c.textSecondary, marginBottom: Spacing.xs },
    cell: { flex: 1, alignItems: 'center', paddingVertical: 3 },
    day: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  }),
);
