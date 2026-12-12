import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { Card, Divider, IconBadge, PrimaryButton, Row, SectionLabel } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import { CATEGORY_KINDS, categories, categoryIds, isBuiltIn, isHidden, type Category, type CategoryKind, type IconName } from '@/data/types';

const COLORS = ['#7FA3D1', '#E8A0B4', '#8FC6A4', '#F0C987', '#7BC4CF', '#B49AE0', '#F29E7A', '#6C8CE8', '#A9ABB3', '#D98C5F', '#5FAF8F', '#C47AB0'];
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
  const { transactions } = useFinance();
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const all = [...categoryIds, ...Object.keys(categories).filter((id) => !categoryIds.includes(id))].map((id) => categories[id]);
  const counts = new Map<string, number>();
  for (const t of transactions) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);

  return (
    <Screen title="Categories" variant="plain" back rightIcon="add" onRight={() => setEditing('new')}>
      <Text style={styles.intro}>
        Only Spending categories count toward spending and budgets. Savings & investing is money you kept. Tap a category to rename, recolor or
        hide it.
      </Text>
      {CATEGORY_KINDS.map(({ kind, label }) => {
        const list = all.filter((c) => c.kind === kind);
        if (!list.length) return null;
        return (
          <View key={kind}>
            <SectionLabel>{label}</SectionLabel>
            <Card>
              {list.map((c, i) => (
                <View key={c.id}>
                  {i > 0 ? <Divider /> : null}
                  <Row
                    left={<IconBadge name={c.icon} bg={`${c.color}40`} />}
                    title={c.name}
                    subtitle={`${counts.get(c.id) ?? 0} transactions${isHidden(c.id) ? ' · Hidden' : ''}`}
                    onPress={() => setEditing(c)}
                  />
                </View>
              ))}
            </Card>
          </View>
        );
      })}

      <Sheet visible={editing !== null} title={editing === 'new' ? 'New Category' : 'Edit Category'} onClose={() => setEditing(null)}>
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
  const { saveCategory } = useFinance();
  const [name, setName] = useState(category?.name ?? '');
  const [kind, setKind] = useState<CategoryKind>(category?.kind ?? 'spending');
  const [color, setColor] = useState(category?.color ?? COLORS[0]);
  const [icon, setIcon] = useState<IconName>(category?.icon ?? ICONS[0]);
  const [hidden, setHidden] = useState(category ? isHidden(category.id) : false);
  // Income and Transfers decide how money moves through every total, so their kind stays fixed.
  const fixedKind = category?.id === 'income' || category?.id === 'transfer';

  return (
    <>
      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} style={styles.input} placeholder="e.g. Family support" placeholderTextColor={Colors.textMuted} />

      {fixedKind ? null : (
        <>
          <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Counts as</Text>
          <View style={styles.wrap}>
            {CATEGORY_KINDS.map((k) => (
              <Pressable key={k.kind} onPress={() => setKind(k.kind)} style={[styles.chip, kind === k.kind && styles.chipActive]}>
                <Text style={[styles.chipText, kind === k.kind && styles.chipTextActive]}>{k.label}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Color</Text>
      <View style={styles.wrap}>
        {COLORS.map((c) => (
          <Pressable key={c} onPress={() => setColor(c)} style={[styles.swatch, { backgroundColor: c }, color === c && styles.swatchActive]} accessibilityLabel={`Color ${c}`} />
        ))}
      </View>

      <Text style={[styles.fieldLabel, { marginTop: Spacing.lg }]}>Icon</Text>
      <View style={styles.wrap}>
        {(category && !ICONS.includes(category.icon) ? [category.icon, ...ICONS] : ICONS).map((i) => (
          <Pressable key={i} onPress={() => setIcon(i)} style={[styles.iconPick, icon === i && { backgroundColor: `${color}60` }]}>
            <Ionicons name={i} size={20} color={Colors.ink} />
          </Pressable>
        ))}
      </View>

      {category && !fixedKind ? (
        <Pressable onPress={() => setHidden(!hidden)} style={styles.check}>
          <Ionicons name={hidden ? 'checkbox' : 'square-outline'} size={22} color={hidden ? Colors.ink : Colors.textMuted} />
          <Text style={styles.checkText}>Hide from category lists{isBuiltIn(category.id) ? '' : ' (past transactions keep it)'}</Text>
        </Pressable>
      ) : null}

      <PrimaryButton
        label="Save"
        disabled={!name.trim()}
        style={{ marginTop: Spacing.lg }}
        onPress={() => {
          const id = category?.id ?? newId(name);
          saveCategory({ id, name: name.trim(), kind: fixedKind ? category!.kind : kind, color, icon, hidden, sort: category ? Math.max(categoryIds.indexOf(category.id), 0) : categoryIds.length });
          onDone();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: 14, lineHeight: 20, color: Colors.textSecondary, marginHorizontal: Spacing.xl + 4, marginVertical: Spacing.lg },
  fieldLabel: { fontSize: 14, color: Colors.textSecondary, marginBottom: Spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    fontSize: 16,
    color: Colors.text,
    backgroundColor: Colors.background,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: { paddingHorizontal: Spacing.md, paddingVertical: 7, borderRadius: Radius.pill, backgroundColor: Colors.chip },
  chipActive: { backgroundColor: Colors.ink },
  chipText: { fontSize: 13, color: Colors.text },
  chipTextActive: { color: Colors.white },
  swatch: { width: 32, height: 32, borderRadius: 16 },
  swatchActive: { borderWidth: 3, borderColor: Colors.ink },
  iconPick: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.chip },
  check: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm, marginTop: Spacing.lg },
  checkText: { flex: 1, fontSize: 15, color: Colors.text },
});
