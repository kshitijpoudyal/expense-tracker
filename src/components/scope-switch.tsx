import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import type { Scope } from '@/data/types';

/** Me / Partner / Together. Shown only once someone shares your household. */
export function ScopeSwitch({ onGradient }: { onGradient: boolean }) {
  const { household, setScope } = useFinance();
  if (!household.partner) return null;
  const options: { scope: Scope; label: string }[] = [
    { scope: 'me', label: 'Me' },
    { scope: 'partner', label: household.partner.name.split(' ')[0] },
    { scope: 'together', label: 'Together' },
  ];
  const fg = onGradient ? Colors.white : Colors.ink;

  return (
    <View style={styles.row} accessibilityRole="tablist">
      {options.map((o) => {
        const active = household.scope === o.scope;
        return (
          <Pressable
            key={o.scope}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => setScope(o.scope)}
            style={[
              styles.pill,
              { borderColor: onGradient ? 'rgba(255,255,255,0.6)' : Colors.border },
              active && { backgroundColor: onGradient ? Colors.white : Colors.ink, borderColor: 'transparent' },
            ]}>
            <Text style={[styles.text, { color: fg }, active && { color: onGradient ? Colors.ink : Colors.white }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.sm, paddingHorizontal: Spacing.xl, marginTop: Spacing.sm, marginBottom: Spacing.xs },
  pill: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: Radius.pill, borderWidth: 1 },
  text: { fontSize: 14, fontWeight: '600' },
});
