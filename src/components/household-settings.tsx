import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { Avatar, Card, Divider, IconBadge, PrimaryButton, Row, SectionLabel } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { VISIBILITY_LABELS, type Visibility } from '@/data/types';

const VISIBILITY_HELP: Record<Visibility, string> = {
  shared: 'Your partner sees the balance and every transaction.',
  balance_only: 'Your partner sees the balance, not the transactions.',
  private: 'Only you see this account.',
};

/** Household: invite your partner or join theirs, and decide whose each of your accounts is and who sees it. */
export function HouseholdSettings() {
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
      setInviteError(e instanceof Error ? e.message : 'Could not create an invite.');
    }
  };

  return (
    <>
      <SectionLabel>Household</SectionLabel>
      <Card>
        {partner ? (
          <>
            <Row left={<Avatar label={partner.name} color={partner.color} size={40} />} title={`Sharing with ${partner.name}`} subtitle="Switch between Me, them and Together at the top of each screen" />
            <Divider />
            <Row
              title={confirmLeave ? 'Tap again to stop sharing' : 'Stop sharing'}
              subtitle="Your data stays yours. You just stop seeing each other's."
              onPress={() => {
                if (!confirmLeave) return setConfirmLeave(true);
                setConfirmLeave(false);
                leaveHousehold();
              }}
            />
          </>
        ) : (
          <View style={styles.pad}>
            <Text style={styles.body}>Track your money together. Your partner signs up with their own email, links their own banks, and enters your code.</Text>
            <PrimaryButton label={code ? `Code: ${code} · Share again` : 'Invite your partner'} onPress={invite} disabled={busy} style={{ marginTop: Spacing.md }} />
            {inviteError ? <Text style={styles.error}>{inviteError}</Text> : null}
            <Text style={[styles.body, { marginTop: Spacing.lg }]}>Got a code from your partner?</Text>
            <View style={styles.joinRow}>
              <TextInput
                value={joinCode}
                onChangeText={setJoinCode}
                placeholder="ABCD1234"
                autoCapitalize="characters"
                autoCorrect={false}
                placeholderTextColor={Colors.textMuted}
                style={[styles.input, { flex: 1 }]}
              />
              <Pressable disabled={busy || joinCode.trim().length < 6} onPress={() => acceptInvite(joinCode)} style={styles.join}>
                <Text style={styles.joinText}>Join</Text>
              </Pressable>
            </View>
          </View>
        )}
      </Card>

      {partner && household.duplicates.length ? (
        <>
          <SectionLabel>Linked by both of you</SectionLabel>
          <Card>
            {household.duplicates.map((d, i) => (
              <View key={d.mine}>
                {i > 0 ? <Divider /> : null}
                <Row
                  left={<IconBadge name="copy-outline" color={Colors.warning} />}
                  title={d.name}
                  subtitle={`${partner.name} linked this account too. Count it once?`}
                  right={
                    <Pressable hitSlop={8} onPress={() => updateAccount(d.mine, { duplicate_of: d.theirs })}>
                      <Text style={styles.action}>Count once</Text>
                    </Pressable>
                  }
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {partner && household.myAccounts.length ? (
        <>
          <SectionLabel>Your accounts</SectionLabel>
          <Card>
            {household.myAccounts.map((a, i) => (
              <View key={a.id}>
                {i > 0 ? <Divider /> : null}
                <Row
                  title={`${a.name}${a.mask ? ` ··${a.mask}` : ''}`}
                  subtitle={a.duplicateOf ? `Counted once, as ${partner.name}'s copy` : `${a.joint ? 'Joint' : 'Yours'} · ${VISIBILITY_LABELS[a.visibility]}`}
                  onPress={() => setEditing(a.id)}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <Sheet visible={!!account} title={account ? account.name : ''} onClose={() => setEditing(null)}>
        {account ? (
          <>
            <Text style={styles.fieldLabel}>Whose account</Text>
            <View style={styles.wrap}>
              {[false, true].map((joint) => (
                <Pressable key={String(joint)} onPress={() => updateAccount(account.id, { joint })} style={[styles.chip, account.joint === joint && styles.chipActive]}>
                  <Text style={[styles.chipText, account.joint === joint && styles.chipTextActive]}>{joint ? 'Joint' : 'Mine'}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>What {partner?.name ?? 'your partner'} sees</Text>
            <View style={styles.wrap}>
              {(Object.keys(VISIBILITY_LABELS) as Visibility[]).map((v) => (
                <Pressable key={v} onPress={() => updateAccount(account.id, { visibility: v })} style={[styles.chip, account.visibility === v && styles.chipActive]}>
                  <Text style={[styles.chipText, account.visibility === v && styles.chipTextActive]}>{VISIBILITY_LABELS[v]}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.hint}>{VISIBILITY_HELP[account.visibility]}</Text>
            {account.duplicateOf ? (
              <Pressable onPress={() => updateAccount(account.id, { duplicate_of: null })} style={{ marginTop: Spacing.lg }}>
                <Text style={styles.action}>Count my copy separately again</Text>
              </Pressable>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  pad: { padding: Spacing.lg },
  body: { fontSize: 14, lineHeight: 20, color: Colors.textSecondary },
  error: { fontSize: 14, color: Colors.accent, marginTop: Spacing.sm },
  joinRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm, alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    fontSize: 16,
    color: Colors.text,
    backgroundColor: Colors.background,
    letterSpacing: 2,
  },
  join: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md, borderRadius: Radius.sm, backgroundColor: Colors.ink },
  joinText: { color: Colors.white, fontWeight: '600', fontSize: 15 },
  action: { fontSize: 14, fontWeight: '600', color: Colors.ink, textDecorationLine: 'underline' },
  fieldLabel: { fontSize: 14, color: Colors.textSecondary, marginBottom: Spacing.sm },
  hint: { fontSize: 13, color: Colors.textMuted, marginTop: Spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: { paddingHorizontal: Spacing.md, paddingVertical: 7, borderRadius: Radius.pill, backgroundColor: Colors.chip },
  chipActive: { backgroundColor: Colors.ink },
  chipText: { fontSize: 13, color: Colors.text },
  chipTextActive: { color: Colors.white },
});
