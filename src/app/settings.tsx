import Constants from 'expo-constants';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DesktopScreen } from '@/components/desktop';
import { HouseholdSettings } from '@/components/household-settings';
import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { Icon, SwapText, Txt } from '@/components/text';
import { ThemePicker } from '@/components/theme-picker';
import { Avatar, Card, IconBadge, Link, Message, PrimaryButton, Row, SectionLabel } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { useAuth } from '@/lib/auth';
import { useDesktop } from '@/lib/desktop';
import { timeAgo } from '@/lib/format';
import { makeStyles, useTheme } from '@/lib/theme';

export default function Settings() {
  return useDesktop() ? <DesktopScreen page="settings" /> : <MobileSettings />;
}

function MobileSettings() {
  const styles = useStyles();
  const { c } = useTheme();
  const { accounts, busy, connectBank, error, institutions, lastSynced, reconnect, refresh, removeInstitution, status, user } = useFinance();
  const { signOut } = useAuth();
  // Removing an institution deletes its data, so it takes a second tap to confirm.
  const [confirming, setConfirming] = useState<string | null>(null);
  const sample = status === 'sample';
  const sampleInstitutions = [...new Set(accounts.map((a) => a.institution))];
  const count = (n: number) => `${n} ${n === 1 ? 'account' : 'accounts'}`;

  return (
    <Screen title="Settings" back>
      <SectionLabel>Color scheme</SectionLabel>
      <ThemePicker />

      <SectionLabel>You</SectionLabel>
      <Card>
        <Row left={<Avatar label={user.fullName} color={c.accent} />} title={user.fullName} subtitle={user.email} />
      </Card>

      {sample ? null : <HouseholdSettings />}

      {sample ? (
        <>
          <SectionLabel>Linked banks</SectionLabel>
          <RowList
            items={sampleInstitutions}
            id={(name) => name}
            render={(name) => (
              <Row
                left={<IconBadge name="business-outline" />}
                title={name}
                subtitle={`${count(accounts.filter((a) => a.institution === name).length)}, sample data`}
                right={<Icon name="checkmark-circle" size={20} color={c.positive} />}
              />
            )}
          />
        </>
      ) : (
        <>
          <SectionLabel action={busy ? 'Working…' : 'Link a bank'} onAction={busy ? undefined : connectBank}>
            Linked banks
          </SectionLabel>
          <RowList
            items={institutions}
            id={(item) => item.itemId}
            empty="No bank linked yet. Choose Link a bank to connect one."
            render={(item) => (
              <Row
                left={<IconBadge name={item.loginRequired ? 'alert-circle-outline' : 'business-outline'} color={item.loginRequired ? c.warning : undefined} />}
                title={item.name}
                subtitle={item.loginRequired ? 'Sign in again to keep syncing' : count(item.accounts)}
                right={
                  <View style={styles.actions}>
                    {item.loginRequired ? <Link label="Reconnect" disabled={busy} onPress={() => reconnect(item.itemId)} /> : null}
                    <Link
                      tone="warning"
                      label={confirming === item.itemId ? 'Tap again' : 'Remove'}
                      disabled={busy}
                      onPress={() => {
                        if (confirming !== item.itemId) return setConfirming(item.itemId);
                        setConfirming(null);
                        removeInstitution(item.itemId);
                      }}
                    />
                  </View>
                }
              />
            )}
          />
          <Message style={styles.error}>{error}</Message>
          {institutions.length > 0 ? (
            <PrimaryButton label={busy ? 'Refreshing…' : 'Refresh balances and transactions'} onPress={refresh} disabled={busy} style={styles.refresh} />
          ) : null}
          {lastSynced && institutions.length > 0 ? <SwapText containerStyle={{ marginTop: Spacing.md }} style={styles.small}>{`Synced ${timeAgo(lastSynced)}`}</SwapText> : null}
        </>
      )}

      {sample ? null : (
        <View style={styles.signOut}>
          <Link label="Sign out" tone="warning" onPress={signOut} />
        </View>
      )}
      <Txt style={[styles.small, { marginTop: Spacing.xl }]}>
        Kay Money {Constants.expoConfig?.version}
        {sample ? ', with sample data' : ''}
      </Txt>
    </Screen>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    actions: { alignItems: 'flex-end', gap: Spacing.sm },
    error: { marginHorizontal: Spacing.xl, marginTop: Spacing.md },
    refresh: { marginHorizontal: Spacing.lg, marginTop: Spacing.lg },
    small: { textAlign: 'center', fontSize: 13.5, color: c.textSecondary },
    signOut: { alignItems: 'center', marginTop: Spacing.xxl },
  }),
);
