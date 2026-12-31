import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { Txt } from '@/components/text';
import { Card, Message, PrimaryButton } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { APPEAR, REFLOW, VANISH } from '@/lib/motion';
import { makeStyles } from '@/lib/theme';

/** Shown on Home until the signed-in user has linked a bank, and whenever a sync fails. */
export function LinkPrompt() {
  const styles = useStyles();
  const { status, busy, error, connectBank } = useFinance();
  if (status === 'sample' || status === 'loading' || (status === 'ready' && !error)) return null;

  return (
    <Animated.View entering={APPEAR} exiting={VANISH} layout={REFLOW}>
      <Card style={styles.card}>
        {status === 'empty' ? (
          <>
            <Txt style={styles.title}>Connect your bank</Txt>
            <Txt style={styles.body}>Link an account to see your real balances, spending and recurring charges.</Txt>
            <PrimaryButton label={busy ? 'Connecting…' : 'Connect a bank'} onPress={connectBank} disabled={busy} style={styles.button} />
          </>
        ) : null}
        <Message style={status === 'empty' ? { marginTop: Spacing.md } : undefined}>{error}</Message>
      </Card>
    </Animated.View>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    card: { padding: Spacing.xl, marginBottom: Spacing.md },
    title: { fontSize: 19, fontWeight: '700' },
    body: { fontSize: 14.5, lineHeight: 21, color: c.textSecondary, marginTop: Spacing.xs },
    button: { marginTop: Spacing.lg },
  }),
);
