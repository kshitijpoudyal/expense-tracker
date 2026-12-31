import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { RowList } from '@/components/list';
import { Sheet } from '@/components/sheet';
import { Field, Swap, SwapText, Txt } from '@/components/text';
import { Avatar, Card, Chevron, Chip, Divider, IconBadge, Link, Message, PrimaryButton, Row, SectionLabel } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { VISIBILITY_LABELS, type Visibility } from '@/data/types';
import { friendlyError } from '@/lib/errors';
import { makeStyles, useTheme } from '@/lib/theme';

const VISIBILITY_HELP: Record<Visibility, string> = {
  shared: 'Your partner sees the balance and every transaction.',
  balance_only: 'Your partner sees the balance, not the transactions.',
  private: 'Only you see this account.',
};

/** Household: invite your partner or join theirs, and decide whose each of your accounts is and who sees it. */
export function HouseholdSettings() {
  const styles = useStyles();
  const { c } = useTheme();
  const { household, createInvite, acceptInvite, leaveHousehold, updateAccount, busy } = useFinance();
  const [code, setCode] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const partner = household.partner;
  const account = household.myAccounts.find((a) => a.id === editing);

  const invite = async () => {
    setInviteError(null);
    try {
      const next = await createInvite();
      setCode(next);
      await Share.share({ message: `Join our household in Kay Money with this code: ${next}. It works once and expires in 7 days.` });
    } catch (e) {
      setInviteError(friendlyError(e, 'We could not create an invite. Try again in a few minutes.'));
    }
  };

  return (
    <>
      <SectionLabel>Household</SectionLabel>
      <Card>
        <Swap id={partner ? 'sharing' : 'alone'}>
          {partner ? (
            <>
              <Row left={<Avatar label={partner.name} color={partner.color} />} title={`Sharing with ${partner.name}`} subtitle="Switch between Me, them and Together at the top of each screen" subtitleLines={2} />
              <Divider />
              <Row
                left={<IconBadge name="exit-outline" color={c.warning} />}
                title={confirmLeave ? 'Tap again to stop sharing' : 'Stop sharing'}
                subtitle="Your data stays yours. You just stop seeing each other's."
                subtitleLines={2}
                onPress={() => {
                  if (!confirmLeave) return setConfirmLeave(true);
                  setConfirmLeave(false);
                  leaveHousehold();
                }}
              />
            </>
          ) : (
            <View style={styles.pad}>
              <Txt style={styles.body}>Track your money together. Your partner signs up with their own email, links their own banks, and enters your code.</Txt>
              <PrimaryButton label={code ? `Code ${code}. Share again` : 'Invite your partner'} onPress={invite} disabled={busy} style={{ marginTop: Spacing.lg }} />
              <Message style={{ marginTop: Spacing.sm }}>{inviteError}</Message>
              <Txt style={[styles.body, { marginTop: Spacing.xl, marginBottom: Spacing.sm }]}>Got a code from your partner?</Txt>
              <View style={styles.join}>
                <View style={{ flex: 1 }}>
                  <Field value={joinCode} onChangeText={setJoinCode} placeholder="ABCD1234" accessibilityLabel="Invite code" autoCapitalize="characters" autoCorrect={false} style={{ letterSpacing: 2 }} />
                </View>
                <PrimaryButton label="Join" disabled={busy || joinCode.trim().length < 6} onPress={() => acceptInvite(joinCode)} />
              </View>
            </View>
          )}
        </Swap>
      </Card>

      {partner && household.duplicates.length ? (
        <>
          <SectionLabel>Linked by both of you</SectionLabel>
          <RowList
            items={household.duplicates}
            id={(d) => d.mine}
            render={(d) => (
              <Row
                left={<IconBadge name="copy-outline" color={c.warning} />}
                title={d.name}
                subtitle={`${partner.name} linked this account too. Count it once?`}
                subtitleLines={2}
                right={<Link label="Count once" onPress={() => updateAccount(d.mine, { duplicate_of: d.theirs })} />}
              />
            )}
          />
        </>
      ) : null}

      {partner && household.myAccounts.length ? (
        <>
          <SectionLabel>Your accounts</SectionLabel>
          <RowList
            items={household.myAccounts}
            id={(a) => a.id}
            render={(a) => (
              <Row
                left={<IconBadge name={a.joint ? 'people-outline' : 'person-outline'} />}
                title={`${a.name}${a.mask ? ` ${a.mask}` : ''}`}
                subtitle={a.duplicateOf ? `Counted once, as ${partner.name}'s copy` : `${a.joint ? 'Joint' : 'Yours'}, ${VISIBILITY_LABELS[a.visibility].toLowerCase()}`}
                right={<Chevron />}
                onPress={() => setEditing(a.id)}
              />
            )}
          />
        </>
      ) : null}

      <Sheet visible={!!account} title={account ? account.name : ''} onClose={() => setEditing(null)}>
        {account ? (
          <>
            <Txt style={styles.label}>Whose account</Txt>
            <View style={styles.wrap}>
              {[false, true].map((joint) => (
                <Chip key={String(joint)} label={joint ? 'Joint' : 'Mine'} active={account.joint === joint} onPress={() => updateAccount(account.id, { joint })} />
              ))}
            </View>
            <Txt style={[styles.label, { marginTop: Spacing.lg }]}>What {partner?.name ?? 'your partner'} sees</Txt>
            <View style={styles.wrap}>
              {(Object.keys(VISIBILITY_LABELS) as Visibility[]).map((v) => (
                <Chip key={v} label={VISIBILITY_LABELS[v]} active={account.visibility === v} onPress={() => updateAccount(account.id, { visibility: v })} />
              ))}
            </View>
            <SwapText containerStyle={{ marginTop: Spacing.sm }} style={styles.body}>
              {VISIBILITY_HELP[account.visibility]}
            </SwapText>
            {account.duplicateOf ? <Link label="Count my copy separately again" onPress={() => updateAccount(account.id, { duplicate_of: null })} style={{ marginTop: Spacing.lg }} /> : null}
          </>
        ) : null}
      </Sheet>
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    pad: { padding: Spacing.xl },
    body: { fontSize: 14.5, lineHeight: 21, color: c.textSecondary },
    join: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'center' },
    label: { fontSize: 14.5, color: c.textSecondary, marginBottom: Spacing.sm },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  }),
);
