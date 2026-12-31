import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { RowList } from '@/components/list';
import { Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { Tap } from '@/components/tap';
import { Field, Icon, Txt } from '@/components/text';
import { Check, Chevron, Chip, IconBadge, PrimaryButton, Row, SectionLabel } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { CATEGORY_KINDS, categories, categoryIds, isBuiltIn, isHidden, type Category, type CategoryKind, type IconName } from '@/data/types';
import { success, tick } from '@/lib/haptics';
import { DURATION } from '@/lib/motion';
import { makeStyles, useTheme } from '@/lib/theme';

const COLORS = ['#5742D6', '#D97A12', '#C93A78', '#3D8FE8', '#12998A', '#A347BA', '#4C9A3A', '#C2503A', '#A38600', '#4A6FA5', '#8A5A44', '#A3A0B5'];
const ICONS: IconName[] = [
  'pricetag-outline',
  'home-outline',
  'flash-outline',
  'shield-checkmark-outline',
  'phone-portrait-outline',
  'people-outline',
  'heart-outline',
  'gift-outline',
  'school-outline',
  'medkit-outline',
  'paw-outline',
  'game-controller-outline',
  'laptop-outline',
  'trending-up-outline',
  'globe-outline',
  'briefcase-outline',
  'card-outline',
  'construct-outline',
];

/** Lists every category, including hidden ones, grouped by what kind of money it is. */
export default function Categories() {
  const styles = useStyles();
  const { transactions } = useFinance();
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const all = [...categoryIds, ...Object.keys(categories).filter((id) => !categoryIds.includes(id))].map((id) => categories[id]);
  const counts = new Map<string, number>();
  for (const t of transactions) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);

  return (
    <Screen title="Categories" back action={{ icon: 'add', label: 'New category', onPress: () => setEditing('new') }}>
      <Txt style={styles.intro}>
        Only Spending categories count toward spending and budgets. Savings and investing is money you kept. Tap a category to rename, recolor or
        hide it.
      </Txt>
      {CATEGORY_KINDS.map(({ kind, label }) => {
        const list = all.filter((c) => c.kind === kind);
        if (!list.length) return null;
        return (
          <View key={kind}>
            <SectionLabel>{label}</SectionLabel>
            <RowList
              items={list}
              id={(c) => c.id}
              render={(c) => {
                const count = counts.get(c.id) ?? 0;
                return (
                  <Row
                    left={<IconBadge name={c.icon} tint={c.color} />}
                    title={c.name}
                    subtitle={`${count} ${count === 1 ? 'transaction' : 'transactions'}${isHidden(c.id) ? ', hidden' : ''}`}
                    right={<Chevron />}
                    onPress={() => setEditing(c)}
                  />
                );
              }}
            />
          </View>
        );
      })}

      <Sheet visible={editing !== null} title={editing === 'new' ? 'New category' : 'Edit category'} onClose={() => setEditing(null)}>
        {editing !== null ? <CategoryEditor category={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      </Sheet>
    </Screen>
  );
}

/** A readable id for a new category, unique among the ones that exist. */
function newId(name: string) {
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';
  let id = base;
  for (let i = 2; id in categories; i++) id = `${base}-${i}`;
  return id;
}

function CategoryEditor({ category, onDone }: { category: Category | null; onDone: () => void }) {
  const styles = useStyles();
  const { c, tone } = useTheme();
  const { saveCategory } = useFinance();
  const [name, setName] = useState(category?.name ?? '');
  const [kind, setKind] = useState<CategoryKind>(category?.kind ?? 'spending');
  const [color, setColor] = useState(category?.color ?? COLORS[0]);
  const [icon, setIcon] = useState<IconName>(category?.icon ?? ICONS[0]);
  const [hidden, setHidden] = useState(category ? isHidden(category.id) : false);
  // Income and Transfers decide how money moves through every total, so their kind stays fixed.
  const fixedKind = category?.id === 'income' || category?.id === 'transfer';

  // An older color or icon stays available, even when it isn't one of the choices any more.
  const colors = category && !COLORS.includes(category.color) ? [category.color, ...COLORS] : COLORS;
  const icons = category && !ICONS.includes(category.icon) ? [category.icon, ...ICONS] : ICONS;

  return (
    <>
      <Txt style={styles.label}>Name</Txt>
      <Field value={name} onChangeText={setName} placeholder="Family support" accessibilityLabel="Name" />

      {fixedKind ? null : (
        <>
          <Txt style={styles.label}>Counts as</Txt>
          <View style={styles.wrap}>
            {CATEGORY_KINDS.map((k) => (
              <Chip key={k.kind} label={k.label} active={kind === k.kind} onPress={() => setKind(k.kind)} />
            ))}
          </View>
        </>
      )}

      <Txt style={styles.label}>Color</Txt>
      <View style={styles.wrap}>
        {colors.map((value, i) => {
          const active = value === color;
          return (
            <Tap
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={`Color ${i + 1}`}
              accessibilityState={{ checked: active }}
              onPress={() => {
                tick();
                setColor(value);
              }}
              style={[styles.swatch, { borderColor: active ? c.ink : `${c.ink}00` }]}>
              <View style={[styles.swatchFill, { backgroundColor: tone(value) }]} />
            </Tap>
          );
        })}
      </View>

      <Txt style={styles.label}>Icon</Txt>
      <View style={styles.wrap}>
        {icons.map((value) => {
          const active = value === icon;
          return (
            <Tap
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={value.replace('-outline', '').replace(/-/g, ' ')}
              accessibilityState={{ checked: active }}
              onPress={() => {
                tick();
                setIcon(value);
              }}
              style={[styles.icon, { backgroundColor: active ? `${tone(color)}2E` : c.background, borderColor: active ? tone(color) : `${c.ink}00` }]}>
              <Animated.View style={{ transform: [{ scale: active ? 1.1 : 1 }], transitionProperty: 'transform', transitionDuration: DURATION.small }}>
                <Icon name={value} size={21} />
              </Animated.View>
            </Tap>
          );
        })}
      </View>

      {category && !fixedKind ? (
        <View style={{ marginTop: Spacing.lg }}>
          <Check label={`Hide from category lists${isBuiltIn(category.id) ? '' : ' (past transactions keep it)'}`} on={hidden} onChange={setHidden} />
        </View>
      ) : null}

      <PrimaryButton
        label="Save"
        disabled={!name.trim()}
        style={{ marginTop: Spacing.lg }}
        onPress={() => {
          success();
          const id = category?.id ?? newId(name);
          saveCategory({ id, name: name.trim(), kind: fixedKind ? category!.kind : kind, color, icon, hidden, sort: category ? Math.max(categoryIds.indexOf(category.id), 0) : categoryIds.length });
          onDone();
        }}
      />
    </>
  );
}

const useStyles = makeStyles((c) =>
  StyleSheet.create({
    intro: { fontSize: 14.5, lineHeight: 21, color: c.textSecondary, marginHorizontal: Spacing.xl },
    label: { fontSize: 14.5, color: c.textSecondary, marginTop: Spacing.lg, marginBottom: Spacing.sm },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
    swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 2.5, padding: 3.5 },
    swatchFill: { flex: 1, borderRadius: 16 },
    icon: { width: 46, height: 46, borderRadius: 23, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  }),
);
