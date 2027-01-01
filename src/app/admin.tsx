import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { DesktopScreen } from '@/components/desktop';
import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { Field, Icon, Txt } from '@/components/text';
import { Avatar, Card, Chevron, Chip, IconBadge, Link, Message, Row, SectionLabel } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { ALL_LOGS, byDate, clock, factsOf, lastActive, LEVELS, SOURCES, useActivity, userFacts, useLogs, useUsers, type AdminUser, type Level, type Log, type Source } from '@/data/logs';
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

type Tab = 'Log' | 'Users';
const TABS: Tab[] = ['Log', 'Users'];

function MobileAdmin() {
  const [tab, setTab] = useState<Tab>('Log');
  const log = useLogs();
  const list = useUsers();
  const [open, setOpen] = useState<Log | null>(null);
  const [person, setPerson] = useState<AdminUser | null>(null);
  const { busy, refresh } = tab === 'Log' ? log : list;

  return (
    <Screen title="Admin" back tabs={TABS} activeTab={tab} onTab={setTab} action={{ icon: 'refresh-outline', label: 'Refresh', onPress: refresh, spinning: busy, disabled: busy }}>
      {tab === 'Log' ? <LogList log={log} onOpen={setOpen} /> : <UserList {...list} onOpen={setPerson} />}

      <Sheet visible={open !== null} title={open ? LEVELS[open.level].name : ''} onClose={() => setOpen(null)}>
        {open ? <Details log={open} name={log.nameOf(open)} /> : null}
      </Sheet>
      <Sheet visible={person !== null} title={person?.name ?? ''} onClose={() => setPerson(null)}>
        {person ? (
          <UserDetails
            user={person}
            onShowLog={() => {
              log.setFilters({ ...ALL_LOGS, person: person.id });
              setPerson(null);
              setTab('Log');
            }}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}

const useLevelColor = () => {
  const { c } = useTheme();
  return (level: Level) => (level === 'info' ? c.positive : c.warning);
};

function LogList({ log: { busy, error, filters, loadMore, logs, more, nameOf, people, setFilters, summary }, onOpen }: { log: ReturnType<typeof useLogs>; onOpen: (log: Log) => void }) {
  const styles = useStyles();
  const colorOf = useLevelColor();
  return (
    <>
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
      {filters.person !== 'all' ? (
        <View style={styles.person}>
          <Txt style={styles.label}>{`Only ${people[filters.person] ?? 'this person'}`}</Txt>
          <Link label="Show everyone" onPress={() => setFilters({ person: 'all' })} />
        </View>
      ) : null}
      <Message style={styles.message}>{error}</Message>

      {logs && !logs.length ? <Txt style={styles.empty}>Nothing here yet.</Txt> : null}
      {byDate(logs ?? []).map(({ day, logs: lines }) => (
        <View key={day}>
          <SectionLabel>{day}</SectionLabel>
          <RowList
            items={lines}
            id={(log) => String(log.id)}
            render={(log) => (
              <Row left={<IconBadge name={LEVELS[log.level].icon} color={colorOf(log.level)} />} title={log.message} subtitle={`${clock(log.at)}, ${SOURCES[log.source]}, ${nameOf(log)}`} onPress={() => onOpen(log)} />
            )}
          />
        </View>
      ))}
      {more ? <Link label={busy ? 'Loading…' : 'Show older'} disabled={busy} onPress={loadMore} style={styles.more} /> : null}
    </>
  );
}

function UserList({ users, error, onOpen }: ReturnType<typeof useUsers> & { onOpen: (user: AdminUser) => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <>
      <Message style={styles.message}>{error}</Message>
      {users ? (
        <>
          <SectionLabel>{`${users.length} ${users.length === 1 ? 'user' : 'users'}`}</SectionLabel>
          <RowList
            items={users}
            id={(user) => user.id}
            render={(user) => (
              <Row
                left={<Avatar label={user.name} color={c.accent} />}
                title={user.admin ? `${user.name} (admin)` : user.name}
                subtitle={user.last_active ? `Active ${lastActive(user)}` : lastActive(user)}
                right={user.errors ? <Txt style={{ fontSize: 14, fontWeight: '600', color: c.warning }}>{`${user.errors} ${user.errors === 1 ? 'error' : 'errors'}`}</Txt> : <Chevron />}
                onPress={() => onOpen(user)}
              />
            )}
          />
        </>
      ) : null}
    </>
  );
}

function UserDetails({ user, onShowLog }: { user: AdminUser; onShowLog: () => void }) {
  const styles = useStyles();
  const colorOf = useLevelColor();
  const activity = useActivity(user.id);
  return (
    <>
      {userFacts(user).map(([label, value]) => (
        <Fact key={label} label={label} value={value} />
      ))}
      <Txt style={styles.heading}>Recent activity</Txt>
      {!activity ? <Txt style={styles.label}>Loading…</Txt> : activity.failed ? <Txt style={styles.label}>We could not load it. Try again in a few minutes.</Txt> : activity.logs.length ? null : <Txt style={styles.label}>Nothing recorded yet.</Txt>}
      {byDate(activity?.logs ?? []).flatMap(({ day, logs }) =>
        logs.map((log) => (
          <View key={log.id} style={styles.line}>
            <Icon name={LEVELS[log.level].icon} size={19} color={colorOf(log.level)} />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontSize: 14.5, fontWeight: '600' }}>{log.message}</Txt>
              <Txt style={{ ...styles.label, fontSize: 13.5 }}>{`${day}, ${clock(log.at)}`}</Txt>
            </View>
          </View>
        )),
      )}
      {activity?.logs.length ? <Link label="See all in the log" onPress={onShowLog} style={{ marginTop: Spacing.lg }} /> : null}
    </>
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
    person: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: Spacing.xl, marginTop: Spacing.lg },
    heading: { fontSize: 16, fontWeight: '700', marginTop: Spacing.lg, marginBottom: Spacing.sm },
    line: { flexDirection: 'row', gap: Spacing.md, paddingVertical: Spacing.sm },
    said: { fontSize: 16, lineHeight: 23, fontWeight: '600', marginBottom: Spacing.md },
    stack: { fontSize: 12.5, lineHeight: 18, color: c.textSecondary, marginTop: Spacing.md },
  }),
);
