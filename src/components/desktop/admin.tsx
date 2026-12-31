import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Box, Button, ClosePanel, Column, Columns, Dim, GAP, Panel, Pill, Press, RowLine, Select, SidePanel, TableCell, TableHead, useKit, useRoom } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { Icon, Txt, webOutline } from '@/components/text';
import { EmptyRow, Link, Message } from '@/components/ui';
import { asText, byDate, clock, factsOf, LEVELS, SOURCES, useLogs, type Level, type Log, type Source } from '@/data/logs';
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

function Panels() {
  const kit = useKit();
  const { c } = useTheme();
  const { roomy } = useRoom();
  const { busy, error, filters, loadMore, logs, more, nameOf, refresh, setFilters, summary } = useLogs();
  const [picked, setPicked] = useState<number | null>(null);
  const chosen = logs?.find((l) => l.id === picked) ?? (roomy ? logs?.[0] : undefined);
  const daily = summary?.daily;

  return (
    <Page
      title="Admin"
      scoped={false}
      side={
        <SidePanel open={picked !== null && chosen !== undefined} onClose={() => setPicked(null)} label="Details">
          {chosen ? <Details key={chosen.id} log={chosen} name={nameOf(chosen)} /> : <Dim>Pick a line to see everything about it.</Dim>}
        </SidePanel>
      }>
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
                  <Press on={chosen?.id === log.id} aria-current={chosen?.id === log.id ? 'true' : undefined} onPress={() => setPicked(log.id)} style={[kit.row, { minHeight: 48, marginVertical: 2 }]}>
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
    </Page>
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
