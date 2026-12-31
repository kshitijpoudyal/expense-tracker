import { Redirect, type Href, useRouter } from 'expo-router';
import { View } from 'react-native';

import { Screen } from '@/components/screen';
import { Avatar, Card, Chevron, Divider, IconBadge, Row } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFinance } from '@/data/finance';
import type { IconName } from '@/data/types';
import { useAdmin } from '@/lib/admin';
import { useDesktop } from '@/lib/desktop';
import { useTheme } from '@/lib/theme';

const TOOLS: { title: string; subtitle: string; icon: IconName; href: Href }[] = [
  { title: 'Budget', subtitle: 'Plan the month by category', icon: 'wallet-outline', href: '/budget' },
  { title: 'Net worth', subtitle: 'Assets and debt over time', icon: 'stats-chart-outline', href: '/net-worth' },
  { title: 'Categories', subtitle: 'Add, rename or hide', icon: 'pricetags-outline', href: '/categories' },
  { title: 'Rules', subtitle: 'Automatic names and filing', icon: 'flash-outline', href: '/rules' },
];

const ADMIN: (typeof TOOLS)[number] = { title: 'Admin', subtitle: 'What the app and server have been doing', icon: 'pulse-outline', href: '/admin' };

export default function More() {
  // The desktop rail lists everything this screen links to.
  return useDesktop() ? <Redirect href="/" /> : <MobileMore />;
}

function MobileMore() {
  const router = useRouter();
  const { c } = useTheme();
  const { user } = useFinance();
  const tools = useAdmin() ? [...TOOLS, ADMIN] : TOOLS;

  return (
    <Screen title="More" scoped={false}>
      <Card style={{ marginTop: Spacing.xs }}>
        <Row left={<Avatar label={user.fullName} color={c.accent} />} title={user.fullName} subtitle="Settings, colors and banks" right={<Chevron />} onPress={() => router.push('/settings')} />
      </Card>
      <Card style={{ marginTop: Spacing.md }}>
        {tools.map((item, i) => (
          <View key={item.title}>
            {i > 0 ? <Divider /> : null}
            <Row left={<IconBadge name={item.icon} />} title={item.title} subtitle={item.subtitle} right={<Chevron />} onPress={() => router.push(item.href)} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
