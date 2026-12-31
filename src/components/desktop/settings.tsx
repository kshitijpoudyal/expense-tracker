import Constants from 'expo-constants';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Badge, Box, Button, Column, Columns, Dim, GAP, Head, Named, Panel, pointOf, Press, RowLine, Select, TableCell, TableHead, useKit } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { Swap, SwapText, Txt, webOutline } from '@/components/text';
import { Avatar, EmptyRow, Link, Message } from '@/components/ui';
import { SCHEMES, type Mode, type Palette, type SchemeId } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { VISIBILITY_LABELS, type Visibility } from '@/data/types';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { timeAgo } from '@/lib/format';
import { success } from '@/lib/haptics';
import { APPEAR, BLEND, REFLOW, ROW_IN, VANISH } from '@/lib/motion';
import { useTheme } from '@/lib/theme';
import { transition } from '@/lib/view-transition';

const MODES: { mode: Mode; label: string }[] = [
  { mode: 'light', label: 'Light' },
  { mode: 'dark', label: 'Dark' },
  { mode: 'auto', label: 'Automatic' },
];
const count = (n: number) => `${n} ${n === 1 ? 'account' : 'accounts'}`;

export function Settings() {
  const { household, status } = useFinance();
  const sample = status === 'sample';
  return (
    <Page title="Settings" scoped={false}>
      <Columns>
        <Column span={7}>
          <Colors />
        </Column>
        <Column span={5}>
          <You sample={sample} />
        </Column>
      </Columns>
      <Columns style={{ marginTop: GAP }}>
        <Column span={7}>
          <Banks sample={sample} />
          {sample || !household.partner || !household.myAccounts.length ? null : <Sharing />}
        </Column>
        {sample ? null : (
          <Column span={5}>
            <HouseholdCard />
          </Column>
        )}
      </Columns>
      <Dim small style={{ marginTop: 20, textAlign: 'center' }}>{`Kay Money ${Constants.expoConfig?.version ?? ''}${sample ? ', with sample data' : ''}`}</Dim>
    </Page>
  );
}

function Colors() {
  const { c, dark, mode, scheme, setMode, setScheme } = useTheme();
  return (
    <Panel fill label="Colors">
      <Head title="Colors" />
      <View role="radiogroup" aria-label="Color scheme" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
        {(Object.keys(SCHEMES) as SchemeId[]).map((id) => {
          const on = id === scheme;
          return (
            <Press
              key={id}
              feel="button"
              accessibilityRole="radio"
              aria-checked={on}
              accessibilityLabel={SCHEMES[id].name}
              hover={c.background}
              // The new colors spread from where you clicked.
              onPress={(e) => {
                if (!on) transition('scheme', () => setScheme(id), { from: pointOf(e) });
              }}
              style={{ flexGrow: 1, flexBasis: 112, borderRadius: 20 }}>
              <Animated.View style={[{ borderWidth: 2.5, borderRadius: 20, padding: 6, borderColor: on ? c.accent : `${c.accent}00` }, BLEND]}>
                <Preview palette={SCHEMES[id][dark ? 'dark' : 'light']} dark={dark} />
                <Txt style={{ textAlign: 'center', fontSize: 14, marginTop: 8, marginBottom: 3, fontWeight: on ? '700' : '500', color: on ? c.ink : c.textSecondary }}>{SCHEMES[id].name}</Txt>
              </Animated.View>
            </Press>
          );
        })}
      </View>
      <View role="radiogroup" aria-label="Light or dark" style={{ flexDirection: 'row', gap: 4, marginTop: 18, padding: 4, borderRadius: 22, backgroundColor: c.background, alignSelf: 'flex-start' }}>
        {MODES.map((m) => {
          const on = m.mode === mode;
          return (
            <Press
              key={m.mode}
              feel="button"
              accessibilityRole="radio"
              aria-checked={on}
              rest={on ? c.card : undefined}
              hover={on ? c.card : c.soft}
              onPress={(e) => {
                if (!on) transition('scheme', () => setMode(m.mode), { from: pointOf(e) });
              }}
              style={{ height: 38, paddingHorizontal: 20, borderRadius: 19, justifyContent: 'center' }}>
              <Txt style={{ fontSize: 14, fontWeight: '600', color: on ? c.ink : c.textSecondary }}>{m.label}</Txt>
            </Press>
          );
        })}
      </View>
    </Panel>
  );
}

/** The desktop layout, small, in some scheme's colors. */
function Preview({ palette: p, dark }: { palette: Palette; dark: boolean }) {
  return (
    <View aria-hidden style={{ height: 74, borderRadius: 13, overflow: 'hidden', flexDirection: 'row', backgroundColor: dark ? p.soft : p.accent }}>
      <View style={{ width: 18, paddingTop: 12, paddingHorizontal: 5, gap: 5 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ height: 4, borderRadius: 2, backgroundColor: dark ? p.ink : p.onAccent, opacity: i ? 0.5 : 1 }} />
        ))}
      </View>
      <View style={{ flex: 1, marginVertical: 3, borderTopLeftRadius: 10, borderBottomLeftRadius: 10, backgroundColor: p.background, padding: 7, gap: 5 }}>
        <View style={{ width: 26, height: 6, borderRadius: 3, backgroundColor: p.ink }} />
        <View style={{ flex: 1, borderRadius: 6, backgroundColor: p.card }}>
          <Svg width="100%" height="100%" viewBox="0 0 80 40" preserveAspectRatio="none">
            <Path d="M7,30 L24,24 L38,26 L55,14 L73,9" stroke={p.accent} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      </View>
    </View>
  );
}

function You({ sample }: { sample: boolean }) {
  const { c } = useTheme();
  const { user } = useFinance();
  const { signOut } = useAuth();
  return (
    <Panel fill label="You">
      <Head title="You" />
      <View style={{ marginTop: 12 }}>
        <Named left={<Avatar label={user.fullName} color={c.accent} size={48} />} name={user.fullName} note={user.email} size={16} />
      </View>
      {sample ? (
        <Dim style={{ marginTop: 16 }}>You are looking at sample data. Changes last until you reload the page.</Dim>
      ) : (
        <View style={{ alignItems: 'flex-start', marginTop: 20 }}>
          <Link label="Sign out" tone="warning" onPress={signOut} />
        </View>
      )}
    </Panel>
  );
}

function Banks({ sample }: { sample: boolean }) {
  const kit = useKit();
  const { c } = useTheme();
  const { accounts, busy, connectBank, error, institutions, lastSynced, reconnect, refresh, removeInstitution } = useFinance();
  // Removing a bank deletes its data, so it takes a second click to confirm.
  const [confirming, setConfirming] = useState<string | null>(null);
  const banks = sample ? [...new Set(accounts.map((a) => a.institution))].map((name) => ({ itemId: name, name, accounts: accounts.filter((a) => a.institution === name).length, loginRequired: false })) : institutions;

  return (
    <Panel list fill={sample} label="Linked banks">
      <Head title="Linked banks" list>
        {sample ? null : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {lastSynced && institutions.length ? <SwapText style={[kit.dim, kit.small]}>{`Synced ${timeAgo(lastSynced)}`}</SwapText> : null}
            {institutions.length ? <Link label={busy ? 'Working…' : 'Refresh'} disabled={busy} onPress={refresh} /> : null}
            <Button quiet icon="add" label="Link a bank" disabled={busy} onPress={connectBank} style={{ minHeight: 40, paddingHorizontal: 16 }} />
          </View>
        )}
      </Head>
      <Message style={{ paddingHorizontal: 14 }}>{sample ? null : error}</Message>
      {banks.length ? null : <EmptyRow>No bank linked yet. Choose Link a bank to connect one.</EmptyRow>}
      {banks.map((bank, i) => (
        <Animated.View key={bank.itemId} entering={ROW_IN} exiting={VANISH} layout={REFLOW}>
          {i ? <RowLine /> : null}
          <View style={kit.row}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Named left={<Badge icon={bank.loginRequired ? 'alert-circle-outline' : 'business-outline'} />} name={bank.name} note={bank.loginRequired ? 'Sign in again to keep syncing' : `${count(bank.accounts)}${sample ? ', sample data' : ''}`} />
            </View>
            {bank.loginRequired ? <Button label="Reconnect" disabled={busy} onPress={() => reconnect(bank.itemId)} style={{ minHeight: 38, paddingHorizontal: 16, backgroundColor: c.accent }} /> : null}
            {sample ? null : (
              <Link
                tone="warning"
                label={confirming === bank.itemId ? 'Click again to remove' : 'Remove'}
                disabled={busy}
                onPress={() => {
                  if (confirming !== bank.itemId) return setConfirming(bank.itemId);
                  setConfirming(null);
                  removeInstitution(bank.itemId);
                }}
              />
            )}
          </View>
        </Animated.View>
      ))}
    </Panel>
  );
}

/** Whose each of your accounts is, and what your partner sees of it. */
function Sharing() {
  const kit = useKit();
  const { household, updateAccount } = useFinance();
  const partner = household.partner!.name.split(' ')[0];
  return (
    <Panel list fill label="Your accounts">
      <Head title="Your accounts" list />
      <View role="table">
        <TableHead cells={[{ label: 'Account', flex: 5 }, { label: 'Whose', flex: 3 }, { label: `What ${partner} sees`, flex: 4 }]} />
        {household.myAccounts.map((a) => (
          <View key={a.id} role="row">
            <RowLine />
            <View style={kit.row}>
              <TableCell flex={5}>
                <Named left={<Badge icon={a.joint ? 'people-outline' : 'person-outline'} />} name={a.name} note={a.duplicateOf ? `Counted once, as ${partner}'s copy` : `${a.institution}${a.mask ? ` ${a.mask}` : ''}`} />
              </TableCell>
              <TableCell flex={3}>
                <Select
                  onCard
                  label={`Whose ${a.name} is`}
                  value={a.joint ? 'joint' : 'mine'}
                  onChange={(value) => updateAccount(a.id, { joint: value === 'joint' })}
                  options={[
                    { value: 'mine', label: 'Mine' },
                    { value: 'joint', label: 'Joint' },
                  ]}
                />
              </TableCell>
              <TableCell flex={4}>
                {a.duplicateOf ? (
                  <Link label="Count separately" onPress={() => updateAccount(a.id, { duplicate_of: null })} />
                ) : (
                  <Select onCard label={`What ${partner} sees of ${a.name}`} value={a.visibility} onChange={(visibility) => updateAccount(a.id, { visibility })} options={(Object.keys(VISIBILITY_LABELS) as Visibility[]).map((v) => ({ value: v, label: VISIBILITY_LABELS[v] }))} />
                )}
              </TableCell>
            </View>
          </View>
        ))}
      </View>
      <Dim small style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 }}>{`Shared shows ${partner} the balance and every transaction. Balance only leaves out the transactions. Private shows nothing.`}</Dim>
    </Panel>
  );
}

function HouseholdCard() {
  const kit = useKit();
  const { c } = useTheme();
  const { acceptInvite, busy, createInvite, household, leaveHousehold, updateAccount } = useFinance();
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const { duplicates, partner } = household;

  const invite = async () => {
    setFailed(null);
    try {
      setCode(await createInvite());
      setCopied(false);
    } catch (e) {
      setFailed(friendlyError(e, 'We could not create an invite. Try again in a few minutes.'));
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code!);
      success();
      setCopied(true);
    } catch {
      setFailed('Your browser did not allow copying. Select the code and copy it yourself.');
    }
  };

  return (
    <Panel fill label="Household">
      <Head title="Household" />
      <Swap id={partner ? 'sharing' : 'alone'} style={{ marginTop: 10 }}>
        {partner ? (
          <>
            <Named left={<Avatar label={partner.name} color={partner.color} size={48} />} name={`Sharing with ${partner.name}`} note="Switch whose money you see at the top" />
            {duplicates.map((d) => (
              <Animated.View key={d.mine} entering={APPEAR} exiting={VANISH} style={{ backgroundColor: c.background, borderRadius: 16, padding: 14, marginTop: 14 }}>
                <Txt style={{ fontSize: 14.5, fontWeight: '600' }}>{d.name}</Txt>
                <Dim small style={{ marginBottom: 8 }}>{`${partner.name} linked this account too, so it counts twice.`}</Dim>
                <Link label="Count once" onPress={() => updateAccount(d.mine, { duplicate_of: d.theirs })} style={{ alignSelf: 'flex-start' }} />
              </Animated.View>
            ))}
            <View style={{ alignItems: 'flex-start', gap: 6, marginTop: 20 }}>
              <Link
                tone="warning"
                disabled={busy}
                label={leaving ? 'Click again to stop sharing' : 'Stop sharing'}
                onPress={() => {
                  if (!leaving) return setLeaving(true);
                  setLeaving(false);
                  leaveHousehold();
                }}
              />
              <Dim small>{"Your data stays yours. You just stop seeing each other's."}</Dim>
            </View>
          </>
        ) : (
          <>
            <Dim>Track your money together. Your partner signs up with their own email, links their own banks, and enters your code.</Dim>
            <Swap id={code ?? 'none'} style={{ marginTop: 16 }}>
              {code ? (
                <View style={{ backgroundColor: c.soft, borderRadius: 20, padding: 18 }}>
                  <Dim small>Your invite code</Dim>
                  <Txt selectable style={[kit.big, { letterSpacing: 4 }]}>
                    {code}
                  </Txt>
                  <Dim small>It works once and expires in 7 days.</Dim>
                  <Button label={copied ? 'Copied' : 'Copy code'} icon={copied ? 'checkmark' : 'copy-outline'} onPress={copy} style={{ marginTop: 14 }} />
                </View>
              ) : (
                <Button label="Invite your partner" disabled={busy} onPress={invite} />
              )}
            </Swap>
            <Message style={{ marginTop: 8 }}>{failed}</Message>
            <Dim style={{ marginTop: 22, marginBottom: 8 }}>Got a code from your partner?</Dim>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Box style={{ flex: 1 }}>
                <TextInput value={joinCode} onChangeText={setJoinCode} placeholder="ABCD1234" placeholderTextColor={c.textSecondary} accessibilityLabel="Invite code" autoCapitalize="characters" autoCorrect={false} style={[kit.input, { letterSpacing: 2 }, webOutline]} />
              </Box>
              <Button quiet label="Join" disabled={busy || joinCode.trim().length < 6} onPress={() => acceptInvite(joinCode)} style={{ minHeight: 44 }} />
            </View>
          </>
        )}
      </Swap>
    </Panel>
  );
}
