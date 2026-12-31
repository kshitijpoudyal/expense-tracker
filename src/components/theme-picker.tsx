import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Tap } from '@/components/tap';
import { Txt } from '@/components/text';
import { Card, Segmented } from '@/components/ui';
import { SCHEMES, Spacing, type Mode, type Palette, type SchemeId } from '@/constants/theme';
import { tick } from '@/lib/haptics';
import { BLEND, DURATION } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

const MODES: Mode[] = ['light', 'dark', 'auto'];

/** Picks the app's colors. Each choice is a small drawing of the app in those colors. */
export function ThemePicker() {
  const styles = useStyles();
  const { c, dark, scheme, mode, setScheme, setMode } = useTheme();
  return (
    <Card style={styles.card}>
      <View accessibilityRole="radiogroup" style={styles.row}>
        {(Object.keys(SCHEMES) as SchemeId[]).map((id) => {
          const active = id === scheme;
          return (
            <Tap
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={SCHEMES[id].name}
              style={styles.choice}
              onPress={() => {
                if (active) return;
                tick();
                setScheme(id);
              }}>
              <Animated.View style={[styles.ring, { borderColor: active ? c.accent : `${c.accent}00` }, BLEND]}>
                <Preview palette={SCHEMES[id][dark ? 'dark' : 'light']} />
              </Animated.View>
              <Txt style={{ fontSize: 14, fontWeight: active ? '700' : '500', color: active ? c.ink : c.textSecondary }}>{SCHEMES[id].name}</Txt>
            </Tap>
          );
        })}
      </View>
      <Segmented options={MODES} value={mode} onChange={setMode} labels={{ light: 'Light', dark: 'Dark', auto: 'Automatic' }} />
    </Card>
  );
}

function Preview({ palette: p }: { palette: Palette }) {
  const styles = useStyles();
  const blend = [BLEND, { transitionDuration: DURATION.blend }];
  return (
    <Animated.View style={[styles.preview, { backgroundColor: p.background, borderColor: p.border }, ...blend]}>
      <Animated.View style={[{ width: 26, height: 7, borderRadius: 4, backgroundColor: p.ink }, ...blend]} />
      <Animated.View style={[styles.previewCard, { backgroundColor: p.card }, ...blend]}>
        <Svg width="100%" height="100%" viewBox="0 0 44 30" preserveAspectRatio="none">
          <Path d="M5,22 L14,18 L21,19 L30,11 L39,8" stroke={p.accent} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ height: 12, borderRadius: 6, backgroundColor: p.accent }, ...blend]} />
    </Animated.View>
  );
}

const useStyles = makeStyles(() =>
  StyleSheet.create({
    card: { padding: Spacing.lg, gap: Spacing.lg },
    row: { flexDirection: 'row', justifyContent: 'space-between' },
    choice: { flex: 1, alignItems: 'center', gap: Spacing.sm },
    ring: { borderWidth: 2.5, borderRadius: 19, padding: 3 },
    preview: { width: 62, height: 84, borderRadius: 14, borderWidth: 1, padding: 7, gap: 6 },
    previewCard: { flex: 1, borderRadius: 7, overflow: 'hidden' },
  }),
);
