import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Box, Button, ClosePanel, Column, Columns, Dim, GAP, Head, Named, Panel, Pill, Press, RowLine, Select, SidePanel, TableCell, TableHead, useKit, useRoom } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { Icon, Txt, webOutline } from '@/components/text';
import { Avatar, EmptyRow, Link, Message, Segmented } from '@/components/ui';
import { ALL_LOGS, asText, banksOf, byDate, clock, factsOf, lastActive, LEVELS, SOURCES, useActivity, userFacts, useLogs, useUsers, type AdminUser, type Level, type Log, type Source } from '@/data/logs';
import { useAdmin } from '@/lib/admin';
import { timeAgo } from '@/lib/format';
import { success } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';

export function Admin() {
  const admin = useAdmin();
  if (admin) return <Panels />;
  return (
    <Page title="Admin" scoped={false}>
      {admin === false ? (
        <Panel>
          <Dim>This page is for admins only.</Dim>
        </Panel>
      ) : null}
    </Page>
  );
}

type Tab = 'log' | 'users';
const TABS: Tab[] = ['log', 'users'];

function Panels() {
  const { roomy } = useRoom();
  const [tab, setTab] = useState<Tab>('log');
  const log = useLogs();
  const { logs } = log;
  const { users, ...list } = useUsers();
  const [picked, setPicked] = useState<number | null>(null);
  const [person, setPerson] = useState<string | null>(null);
  const chosen = logs?.find((l) => l.id === picked) ?? (roomy ? logs?.[0] : undefined);
  const user = users?.find((u) => u.id === person) ?? (roomy ? users?.[0] : undefined);

  const showLog = (id: string) => {
    log.setFilters({ ...ALL_LOGS, person: id });
    setPicked(null);
    setPerson(null);
    setTab('log');
  };

  return (
    <Page
      title="Admin"
      scoped={false}
      side={
        tab === 'log' ? (
          <SidePanel key="log" open={picked !== null && chosen !== undefined} onClose={() => setPicked(null)} label="Details">
            {chosen ? <Details key={chosen.id} log={chosen} name={log.nameOf(chosen)} /> : <Dim>Pick a line to see everything about it.</Dim>}
          </SidePanel>
        ) : (
          <SidePanel key="users" open={person !== null && user !== undefined} onClose={() => setPerson(null)} label="User">
            {user ? <UserDetails key={user.id} user={user} onShowLog={() => showLog(user.id)} /> : <Dim>Pick someone to see what they have been doing.</Dim>}
          </SidePanel>
        )
      }>
      <View style={{ width: 240, marginBottom: GAP }}>
        <Segmented options={TABS} value={tab} onChange={setTab} labels={{ log: 'Log', users: 'Users' }} />
      </View>
      {tab === 'log' ? <LogList log={log} chosen={chosen} onPick={setPicked} /> : <UserList users={users} {...list} chosen={user} onPick={setPerson} />}
    </Page>
  );
}

function LogList({ log: { busy, error, filters, loadMore, logs, more, nameOf, people, refresh, setFilters, summary }, chosen, onPick }: { log: ReturnType<typeof useLogs>; chosen?: Log; onPick: (id: number) => void }) {
  const kit = useKit();
  const { c } = useTheme();
  const daily = summary?.daily;
  return (
    <>
      <Columns style={{ marginBottom: GAP }}>
        <Stat label="Errors, last 24 hours" value={summary ? String(summary.errors) : ' '} alert={Boolean(summary?.errors)} />
        <Stat label="Failed sign-ins, last 24 hours" value={summary ? String(summary.signIns) : ' '} />
        <Stat label={daily?.level === 'error' ? 'Last daily sync, with problems' : 'Last daily sync'} value={!summary ? ' ' : daily ? timeAgo(daily.at) : 'None yet'} alert={daily?.level === 'error'} />
      </Columns>
      <View style={[kit.tools, { marginBottom: 10 }]}>
        <Box onCard={false} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 240 }}>
          <Icon name="search" size={19} color={c.textSecondary} />
          <TextInput value={filters.text} onChangeText={(text) => setFilters({ text })} autoCapitalize="none" placeholder="Search the log" placeholderTextColor={c.textSecondary} accessibilityLabel="Search the log" style={[kit.input, webOutline]} />
        </Box>
        <Select
          label="Where it happened"
          onCard={false}
          style={{ width: 170 }}
          value={filters.source}
          onChange={(source) => setFilters({ source })}
          options={[{ value: 'all' as Source | 'all', label: 'Everywhere' }, ...(Object.keys(SOURCES) as Source[]).map((s) => ({ value: s, label: SOURCES[s] }))]}
        />
        <Select
          label="Whose activity"
          onCard={false}
          style={{ width: 170 }}
          value={filters.person}
          onChange={(person) => setFilters({ person })}
          options={[{ value: 'all', label: 'Everyone' }, ...Object.entries(people).map(([value, label]) => ({ value, label }))]}
        />
        <Button quiet icon="refresh-outline" label={busy ? 'Loading…' : 'Refresh'} disabled={busy} onPress={refresh} style={{ minHeight: 44, paddingHorizontal: 18 }} />
      </View>
      <View style={kit.tools}>
        <Pill label="All" on={filters.level === 'all'} onPress={() => setFilters({ level: 'all' })} />
        {(Object.keys(LEVELS) as Level[]).map((level) => (
          <Pill key={level} label={LEVELS[level].plural} on={filters.level === level} onPress={() => setFilters({ level })} />
        ))}
      </View>
      <Panel list label="Log">
        <Message style={{ paddingHorizontal: 14, paddingBottom: 10 }}>{error}</Message>
        <View role="table">
          <TableHead cells={[{ label: 'Time', flex: 3 }, { label: 'What happened', flex: 9 }, { label: 'Where', flex: 2 }, { label: 'Who', flex: 3 }]} />
          {logs && !logs.length ? <EmptyRow>Nothing here yet.</EmptyRow> : null}
          {byDate(logs ?? []).map(({ day, logs: lines }) => (
            <View key={day}>
              <Txt style={[kit.h3, { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6 }]}>{day}</Txt>
              {lines.map((log) => (
                <View key={log.id} role="row">
                  <RowLine />
                  <Press on={chosen?.id === log.id} aria-current={chosen?.id === log.id ? 'true' : undefined} onPress={() => onPick(log.id)} style={[kit.row, { minHeight: 48, marginVertical: 2 }]}>
                    <TableCell flex={3}>
                      <Dim small lines={1}>
                        {clock(log.at)}
                      </Dim>
                    </TableCell>
                    <TableCell flex={9}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Icon name={LEVELS[log.level].icon} size={19} color={log.level === 'info' ? c.positive : c.warning} />
                        <Txt numberOfLines={2} style={{ flexShrink: 1, fontSize: 14.5, fontWeight: '600' }}>
                          {log.message}
                        </Txt>
                      </View>
                    </TableCell>
                    <TableCell flex={2}>
                      <Dim small lines={1}>
                        {SOURCES[log.source]}
                      </Dim>
                    </TableCell>
                    <TableCell flex={3}>
                      <Dim small lines={1}>
                        {nameOf(log)}
                      </Dim>
                    </TableCell>
                  </Press>
                </View>
              ))}
            </View>
          ))}
        </View>
        {more ? <Link label={busy ? 'Loading…' : 'Show older'} disabled={busy} onPress={loadMore} style={{ alignSelf: 'center', marginVertical: 16 }} /> : null}
      </Panel>
    </>
  );
}

function UserList({ users, error, busy, refresh, chosen, onPick }: Omit<ReturnType<typeof useUsers>, 'users'> & { users: AdminUser[] | null; chosen?: AdminUser; onPick: (id: string) => void }) {
  const kit = useKit();
  const { c } = useTheme();
  return (
    <Panel list label="Users">
      <Head title={users ? `${users.length} ${users.length === 1 ? 'user' : 'users'}` : 'Users'} list>
        <Link label={busy ? 'Loading…' : 'Refresh'} disabled={busy} onPress={refresh} />
      </Head>
      <Message style={{ paddingHorizontal: 14, paddingBottom: 10 }}>{error}</Message>
      {users ? (
        <View role="table">
          <TableHead cells={[{ label: 'Name', flex: 7 }, { label: 'Last active', flex: 4 }, { label: 'Banks', flex: 4 }, { label: 'Errors, 7 days', flex: 3, end: true }]} />
          {users.map((user) => (
            <View key={user.id} role="row">
              <RowLine />
              <Press on={chosen?.id === user.id} aria-current={chosen?.id === user.id ? 'true' : undefined} onPress={() => onPick(user.id)} style={[kit.row, { marginVertical: 2 }]}>
                <TableCell flex={7}>
                  <Named left={<Avatar label={user.name} color={c.accent} size={40} />} name={user.admin ? `${user.name} (admin)` : user.name} note={user.email} />
                </TableCell>
                <TableCell flex={4}>
                  <Dim small>{lastActive(user)}</Dim>
                </TableCell>
                <TableCell flex={4}>
                  <Dim small style={user.banks_waiting ? { color: c.warning } : undefined}>
                    {banksOf(user)}
                  </Dim>
                </TableCell>
                <TableCell flex={3} end>
                  <Txt style={[kit.amount, user.errors ? { color: c.warning } : null]}>{String(user.errors)}</Txt>
                </TableCell>
              </Press>
            </View>
          ))}
        </View>
      ) : null}
    </Panel>
  );
}

function UserDetails({ user, onShowLog }: { user: AdminUser; onShowLog: () => void }) {
  const kit = useKit();
  const { c } = useTheme();
  const activity = useActivity(user.id);
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <Txt role="heading" aria-level={2} numberOfLines={1} style={[kit.h2, { flexShrink: 1 }]}>
          {user.name}
        </Txt>
        <ClosePanel />
      </View>
      {userFacts(user).map(([label, value]) => (
        <View key={label} style={{ paddingVertical: 6 }}>
          <Dim small>{label}</Dim>
          <Txt selectable style={{ fontSize: 14.5, fontWeight: '600' }}>
            {value}
          </Txt>
        </View>
      ))}
      <Txt role="heading" aria-level={3} style={[kit.h3, { marginTop: 18, marginBottom: 4 }]}>
        Recent activity
      </Txt>
      {!activity ? <Dim small>Loading…</Dim> : activity.failed ? <Dim small>We could not load it. Try again in a few minutes.</Dim> : activity.logs.length ? null : <Dim small>Nothing recorded yet.</Dim>}
      {byDate(activity?.logs ?? []).map(({ day, logs }) => (
        <View key={day}>
          {logs.map((log) => (
            <View key={log.id} style={{ flexDirection: 'row', gap: 10, paddingVertical: 7 }}>
              <Icon name={LEVELS[log.level].icon} size={18} color={log.level === 'info' ? c.positive : c.warning} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt style={{ fontSize: 14, fontWeight: '600' }}>{log.message}</Txt>
                <Dim small>{`${day}, ${clock(log.at)}`}</Dim>
              </View>
            </View>
          ))}
        </View>
      ))}
      {activity?.logs.length ? <Button quiet label="See all in the log" onPress={onShowLog} style={{ marginTop: 14 }} /> : null}
    </View>
  );
}

function Stat({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  const kit = useKit();
  const { c } = useTheme();
  return (
    <Column span={1}>
      <Panel fill>
        <Dim small>{label}</Dim>
        <Txt style={[kit.mid, { marginTop: 4 }, alert ? { color: c.warning } : null]}>{value}</Txt>
      </Panel>
    </Column>
  );
}

function Details({ log, name }: { log: Log; name: string }) {
  const kit = useKit();
  const [copied, setCopied] = useState<string | null>(null);
  const { facts, stack } = factsOf(log, name);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asText(log, name));
      success();
      setCopied('Copied');
    } catch {
      setCopied('Your browser did not allow copying');
    }
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <Txt role="heading" aria-level={2} style={kit.h2}>
          {LEVELS[log.level].name}
        </Txt>
        <ClosePanel />
      </View>
      <Txt selectable style={{ fontSize: 15.5, lineHeight: 22, fontWeight: '600', marginVertical: 8 }}>
        {log.message}
      </Txt>
      {facts.map(([label, value]) => (
        <View key={label} style={{ paddingVertical: 8 }}>
          <Dim small>{label}</Dim>
          <Txt selectable style={{ fontSize: 14.5, fontWeight: '600' }}>
            {value}
          </Txt>
        </View>
      ))}
      {stack ? (
        <Txt selectable style={[kit.dim, { fontSize: 12.5, lineHeight: 18, marginTop: 8 }]}>
          {stack}
        </Txt>
      ) : null}
      <Button quiet icon="copy-outline" label={copied ?? 'Copy details'} onPress={copy} style={{ marginTop: 18 }} />
    </View>
  );
}
