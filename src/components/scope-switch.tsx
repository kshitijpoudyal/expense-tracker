import Animated from 'react-native-reanimated';

import { Segmented } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import type { Scope } from '@/data/types';
import { APPEAR, VANISH } from '@/lib/motion';

const SCOPES: Scope[] = ['me', 'partner', 'together'];

/** Me / Partner / Together. Shown only once someone shares your household. */
export function ScopeSwitch() {
  const { household, setScope } = useFinance();
  if (!household.partner) return null;
  return (
    <Animated.View entering={APPEAR} exiting={VANISH} style={{ marginHorizontal: Spacing.lg, marginTop: Spacing.sm, marginBottom: Spacing.md }}>
      <Segmented
        options={SCOPES}
        value={household.scope}
        onChange={setScope}
        labels={{ me: 'Me', partner: household.partner.name.split(' ')[0], together: 'Together' }}
      />
    </Animated.View>
  );
}
