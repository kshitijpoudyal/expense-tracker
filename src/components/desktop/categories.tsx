'use no memo';
// `categories` is filled in again whenever the data changes, which the React compiler can't see, so it would
// keep showing the old ones.

import { useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Badge, Box, Button, ClosePanel, Dim, Head, Named, Panel, Press, SidePanel, useKit, useRoom } from '@/components/desktop/kit';
import { Page } from '@/components/desktop/page';
import { InlineText } from '@/components/desktop/transaction-panel';
import { Icon, SwapText, Txt, webOutline } from '@/components/text';
import { Toggle } from '@/components/ui';
import { COLORS, ICONS, newId } from '@/data/category-choices';
import { useFinance } from '@/data/finance';
import { CATEGORY_KINDS, categories, categoryIds, isBuiltIn, isHidden, type Category, type CategoryId, type CategoryKind, type IconName } from '@/data/types';
import { success, tick } from '@/lib/haptics';
import { BLEND, DURATION, REFLOW, ROW_IN, VANISH } from '@/lib/motion';
import { useTheme } from '@/lib/theme';
import { transition } from '@/lib/view-transition';

const NEW = ' new';
const KIND_HELP: Record<CategoryKind, string> = {
  spending: 'Counts toward spending and budgets.',
  savings: 'Money you kept. It is left out of spending.',
  income: 'Money coming in.',
  transfer: 'Moves between your own accounts. It is left out of every total.',
};

/** Every category as a tile, hidden ones included, with an editor beside them that changes the real thing as you go. */
export function Categories() {
  const kit = useKit();
  const { c } = useTheme();
  const { roomy, spacious } = useRoom();
  const { transactions } = useFinance();
  const [picked, setPicked] = useState<CategoryId | null>(null);
  const all = [...categoryIds, ...Object.keys(categories).filter((id) => !categoryIds.includes(id))].map((id) => categories[id]);
  const counts = new Map<string, number>();
  for (const t of transactions) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
  const chosen = picked ?? (roomy ? all[0].id : null);

  const pick = (id: string) => {
    if (id === picked) return;
    if (!roomy) return setPicked(id);
    transition('pick', () => setPicked(id), { carry: [[`category-${id}`, 'picked-category']] });
  };

  return (
    <Page title="Categories" scoped={false} side={<Side id={chosen} open={picked !== null} onClose={() => setPicked(null)} onAdded={setPicked} />}>
      <Panel list label="Categories">
        <Head title="All categories" list>
          <Button label="New category" icon="add" quiet onPress={() => pick(NEW)} style={{ minHeight: 40, paddingHorizontal: 16 }} />
        </Head>
        {CATEGORY_KINDS.map(({ kind, label }) => {
          const list = all.filter((x) => x.kind === kind);
          if (!list.length) return null;
          return (
            <Animated.View key={kind} layout={REFLOW} style={{ paddingBottom: 14 }}>
              <View style={{ paddingHorizontal: 14, paddingTop: 6, paddingBottom: 6 }}>
                <Txt role="heading" aria-level={3} style={kit.h3}>
                  {label}
                </Txt>
                <Dim small>{KIND_HELP[kind]}</Dim>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {list.map((x) => {
                  const count = counts.get(x.id) ?? 0;
                  const hidden = isHidden(x.id);
                  return (
                    <Animated.View key={x.id} entering={ROW_IN} exiting={VANISH} layout={REFLOW} style={{ width: spacious ? '33.33%' : '50%', padding: 2 }}>
                      <Press on={chosen === x.id} aria-current={chosen === x.id ? 'true' : undefined} onPress={() => pick(x.id)} style={[kit.row, { minHeight: 62 }]}>
                        <Animated.View style={{ flex: 1, minWidth: 0, opacity: hidden ? 0.55 : 1, transitionProperty: 'opacity', transitionDuration: DURATION.small }}>
                          <Named
                            left={
                              <View nativeID={`category-${x.id}`}>
                                <Badge icon={x.icon} tint={x.color} size={42} />
                              </View>
                            }
                            name={x.name}
                            note={`${count.toLocaleString('en-US')} ${count === 1 ? 'transaction' : 'transactions'}${hidden ? ', hidden' : ''}`}
                          />
                        </Animated.View>
                        {hidden ? <Icon name="eye-off-outline" size={18} color={c.textSecondary} /> : null}
                      </Press>
                    </Animated.View>
                  );
                })}
              </View>
            </Animated.View>
          );
        })}
      </Panel>
    </Page>
  );
}

function Side({ id, open, onClose, onAdded }: { id: string | null; open: boolean; onClose: () => void; onAdded: (id: string) => void }) {
  // Keeps the last one on the panel while it slides away.
  const [kept, setKept] = useState(id);
  if (id && kept !== id) setKept(id);
  const shown = id ?? kept;
  return (
    <SidePanel open={open && id !== null} onClose={onClose} label="Edit category">
      {shown === NEW ? <NewCategory key={NEW} onAdded={onAdded} /> : shown ? <Editor key={shown} category={categories[shown]} /> : <Dim>Pick a category to change it.</Dim>}
    </SidePanel>
  );
}

/** Changes to an existing category are saved as you make them, so every tile and chart follows at once. */
function Editor({ category }: { category: Category }) {
  const { saveCategory } = useFinance();
  const kit = useKit();
  const hidden = isHidden(category.id);
  // Income and Transfers decide how money moves through every total, so their kind stays fixed.
  const fixed = category.id === 'income' || category.id === 'transfer';
  const change = (next: Partial<Category & { hidden: boolean }>) => {
    const { id, name, color, icon, kind } = { ...category, ...next };
    saveCategory({ id, name, color, icon, kind, hidden: next.hidden ?? hidden, sort: Math.max(categoryIds.indexOf(id), 0) });
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View nativeID="picked-category">
          <Badge icon={category.icon} tint={category.color} size={56} />
        </View>
        <Txt role="heading" aria-level={2} style={[kit.h2, { flex: 1 }]}>
          Edit category
        </Txt>
        <ClosePanel />
      </View>
      <Dim style={{ marginTop: 18, marginBottom: 6 }}>Name</Dim>
      <Box>
        <InlineText
          label="Name"
          value={category.name}
          style={kit.input}
          onSave={(name) => {
            if (name) change({ name });
          }}
        />
      </Box>
      <Looks category={category} color={category.color} icon={category.icon} onColor={(color) => change({ color })} onIcon={(icon) => change({ icon })} />
      {fixed ? null : <Kinds value={category.kind} onChange={(kind) => change({ kind })} />}
      {fixed ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 20 }}>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontSize: 15, fontWeight: '600' }}>Hide from lists</Txt>
            <Dim small>{isBuiltIn(category.id) ? 'You can bring it back any time.' : 'Past transactions keep it.'}</Dim>
          </View>
          <Toggle label="Hide from lists" value={hidden} onValueChange={(next) => change({ hidden: next })} />
        </View>
      )}
    </View>
  );
}

function NewCategory({ onAdded }: { onAdded: (id: string) => void }) {
  const kit = useKit();
  const { c } = useTheme();
  const { saveCategory } = useFinance();
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [icon, setIcon] = useState<IconName>(ICONS[0]);
  const [kind, setKind] = useState<CategoryKind>('spending');
  const add = () => {
    if (!name.trim()) return;
    success();
    const id = newId(name);
    saveCategory({ id, name: name.trim(), color, icon, kind, hidden: false, sort: categoryIds.length });
    onAdded(id);
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Badge icon={icon} tint={color} size={56} />
        <Txt role="heading" aria-level={2} style={[kit.h2, { flex: 1 }]}>
          New category
        </Txt>
        <ClosePanel />
      </View>
      <Dim style={{ marginTop: 18, marginBottom: 6 }}>Name</Dim>
      <Box>
        <TextInput autoFocus value={name} onChangeText={setName} onSubmitEditing={add} placeholder="Family support" placeholderTextColor={c.textSecondary} accessibilityLabel="Name" style={[kit.input, webOutline]} />
      </Box>
      <Looks color={color} icon={icon} onColor={setColor} onIcon={setIcon} />
      <Kinds value={kind} onChange={setKind} />
      <Button label="Add category" disabled={!name.trim()} onPress={add} style={{ marginTop: 22 }} />
    </View>
  );
}

function Kinds({ value, onChange }: { value: CategoryKind; onChange: (kind: CategoryKind) => void }) {
  const kit = useKit();
  const { c } = useTheme();
  return (
    <>
      <Dim style={{ marginTop: 18, marginBottom: 8 }}>Counts as</Dim>
      <View role="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {CATEGORY_KINDS.map((k) => {
          const on = k.kind === value;
          return (
            <Press
              key={k.kind}
              feel="button"
              accessibilityRole="radio"
              aria-checked={on}
              rest={on ? c.accent : c.background}
              hover={on ? c.accent : c.soft}
              onPress={() => {
                if (on) return;
                tick();
                onChange(k.kind);
              }}
              style={{ height: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center' }}>
              <Txt style={{ fontSize: 14, fontWeight: '600', color: on ? c.onAccent : c.ink }}>{k.label}</Txt>
            </Press>
          );
        })}
      </View>
      <SwapText containerStyle={{ marginTop: 8 }} style={[kit.dim, kit.small]}>
        {KIND_HELP[value]}
      </SwapText>
    </>
  );
}

function Looks({ category, color, icon, onColor, onIcon }: { category?: Category; color: string; icon: IconName; onColor: (color: string) => void; onIcon: (icon: IconName) => void }) {
  const { c, tone } = useTheme();
  // An older color or icon stays available, even when it isn't one of the choices any more.
  const [first] = useState(category);
  const colors = first && !COLORS.includes(first.color) ? [first.color, ...COLORS] : COLORS;
  const icons = first && !ICONS.includes(first.icon) ? [first.icon, ...ICONS] : ICONS;
  return (
    <>
      <Dim style={{ marginTop: 18, marginBottom: 8 }}>Color</Dim>
      <View role="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {colors.map((value, i) => {
          const on = value === color;
          return (
            <Press
              key={value}
              feel="button"
              accessibilityRole="radio"
              accessibilityLabel={`Color ${i + 1}`}
              aria-checked={on}
              hover={c.soft}
              onPress={() => {
                if (on) return;
                tick();
                onColor(value);
              }}
              style={{ width: 40, height: 40, borderRadius: 20 }}>
              <Animated.View style={[{ width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, borderColor: on ? c.ink : `${c.ink}00`, padding: 3.5 }, BLEND, { transitionDuration: DURATION.small }]}>
                <View style={{ flex: 1, borderRadius: 15, backgroundColor: tone(value) }} />
              </Animated.View>
            </Press>
          );
        })}
      </View>
      <Dim style={{ marginTop: 18, marginBottom: 8 }}>Icon</Dim>
      <View role="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {icons.map((value) => {
          const on = value === icon;
          return (
            <Press
              key={value}
              feel="button"
              accessibilityRole="radio"
              accessibilityLabel={value.replace('-outline', '').replace(/-/g, ' ')}
              aria-checked={on}
              rest={on ? `${tone(color)}2E` : c.background}
              hover={on ? `${tone(color)}2E` : c.soft}
              onPress={() => {
                if (on) return;
                tick();
                onIcon(value);
              }}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View style={{ transform: [{ scale: on ? 1.12 : 1 }], transitionProperty: 'transform', transitionDuration: DURATION.small }}>
                <Icon name={value} size={20} />
              </Animated.View>
            </Press>
          );
        })}
      </View>
    </>
  );
}
