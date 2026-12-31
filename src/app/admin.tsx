import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { DesktopScreen } from '@/components/desktop';
import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { Field, Txt } from '@/components/text';
import { Card, Chip, IconBadge, Link, Message, Row, SectionLabel } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { byDate, clock, factsOf, LEVELS, SOURCES, useLogs, type Level, type Log, type Source } from '@/data/logs';
import { useAdmin } from '@/lib/admin';
import { useDesktop } from '@/lib/desktop';
import { timeAgo } from '@/lib/format';
import { makeStyles, useTheme } from '@/lib/theme';

export default function Admin() {
  const desktop = useDesktop();
  const admin = useAdmin();
  if (desktop) return <DesktopScreen page="admin" />;
  if (admin) return <MobileAdmin />;
  return (
    <Screen title="Admin" back>
      {admin === false ? <Txt style={{ textAlign: 'center', marginTop: Spacing.xxl }}>This page is for admins only.</Txt> : null}
    </Screen>
  );
}

function MobileAdmin() {
  const styles = useStyles();
  const { c } = useTheme();
  const { busy, error, filters, loadMore, logs, more, nameOf, refresh, setFilters, summary } = useLogs();
  const [open, setOpen] = useState<Log | null>(null);
  const colorOf = (level: Level) => (level === 'info' ? c.positive : c.warning);

  return (
    <Screen title="Admin" back action={{ icon: 'refresh-outline', label: 'Refresh the log', onPress: refresh, spinning: busy, disabled: busy }}>
      <Card style={styles.summary}>
        <Fact label="Errors, last 24 hours" value={summary ? String(summary.errors) : ' '} />
        <Fact label="Failed sign-ins, last 24 hours" value={summary ? String(summary.signIns) : ' '} />
        <Fact label="Last daily sync" value={!summary ? ' ' : summary.daily ? `${timeAgo(summary.daily.at)}${summary.daily.level === 'error' ? ', with problems' : ''}` : 'None yet'} />
      </Card>
      <View style={styles.search}>
        <Field value={filters.text} onChangeText={(text) => setFilters({ text })} placeholder="Search the log" accessibilityLabel="Search the log" autoCapitalize="none" autoCorrect={false} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.chips}>
        <Chip onCard={false} label="All" active={filters.level === 'all'} onPress={() => setFilters({ level: 'all' })} />
        {(Object.keys(LEVELS) as Level[]).map((level) => (
          <Chip key={level} onCard={false} label={LEVELS[level].plural} active={filters.level === level} onPress={() => setFilters({ level })} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.chips}>
        <Chip onCard={false} label="Everywhere" active={filters.source === 'all'} onPress={() => setFilters({ source: 'all' })} />
        {(Object.keys(SOURCES) as Source[]).map((source) => (
          <Chip key={source} onCard={false} label={SOURCES[source]} active={filters.source === source} onPress={() => setFilters({ source })} />
        ))}
      </ScrollView>
      <Message style={styles.message}>{error}</Message>

      {logs && !logs.length ? <Txt style={styles.empty}>Nothing here yet.</Txt> : null}
      {byDate(logs ?? []).map(({ day, logs: lines }) => (
        <View key={day}>
          <SectionLabel>{day}</SectionLabel>
          <RowList
            items={lines}
            id={(log) => String(log.id)}
            render={(log) => (
              <Row left={<IconBadge name={LEVELS[log.level].icon} color={colorOf(log.level)} />} title={log.message} subtitle={`${clock(log.at)}, ${SOURCES[log.source]}, ${nameOf(log)}`} onPress={() => setOpen(log)} />
            )}
          />
        </View>
      ))}
      {more ? <Link label={busy ? 'Loading…' : 'Show older'} disabled={busy} onPress={loadMore} style={styles.more} /> : null}

      <Sheet visible={open !== null} title={open ? LEVELS[open.level].name : ''} onClose={() => setOpen(null)}>
        {open ? <Details log={open} name={nameOf(open)} /> : null}
      </Sheet>
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.fact}>
      <Txt style={styles.label}>{label}</Txt>
      <Txt selectable style={styles.value}>
        {value}
      </Txt>
    </View>
  );
}

function Details({ log, name }: { log: Log; name: string }) {
  const styles = useStyles();
  const { facts, stack } = factsOf(log, name);
  return (
    <>
      <Txt selectable style={styles.said}>
        {log.message}
      </Txt>
      {facts.map(([label, value]) => (
        <Fact key={label} label={label} value={value} />
      ))}
      {stack ? (
        <Txt selectable style={styles.stack}>
          {stack}
        </Txt>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    summary: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
    search: { marginHorizontal: Spacing.lg, marginTop: Spacing.lg },
    strip: { marginTop: Spacing.md },
    chips: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
    message: { marginHorizontal: Spacing.xl, marginTop: Spacing.md },
    empty: { textAlign: 'center', color: c.textSecondary, marginTop: Spacing.xxl },
    more: { marginTop: Spacing.xl, alignSelf: 'center' },
    fact: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.lg, paddingVertical: Spacing.sm },
    label: { fontSize: 14.5, color: c.textSecondary },
    value: { flexShrink: 1, fontSize: 14.5, fontWeight: '600', textAlign: 'right' },
    said: { fontSize: 16, lineHeight: 23, fontWeight: '600', marginBottom: Spacing.md },
    stack: { fontSize: 12.5, lineHeight: 18, color: c.textSecondary, marginTop: Spacing.md },
  }),
);
