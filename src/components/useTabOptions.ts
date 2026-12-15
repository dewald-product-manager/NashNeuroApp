import type { ComponentProps } from 'react';
import type { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTablet } from '@/lib/useTablet';
import { colors } from '@/theme';

type Options = Exclude<ComponentProps<typeof Tabs>['screenOptions'], undefined | ((...args: never[]) => unknown)>;

/** Tabs along the bottom on phones, and a rail down the left side on tablets, near the thumb that holds them. */
export function useTabOptions(tint: string): Options {
  const tablet = useTablet();
  const { bottom } = useSafeAreaInsets();
  const shared: Options = {
    tabBarLabelStyle: { fontSize: 12 },
    headerShown: false,
    tabBarActiveTintColor: tint,
    tabBarInactiveTintColor: colors.slate,
    // Otherwise the bar rides up on the keyboard and covers the field being typed in.
    tabBarHideOnKeyboard: !tablet,
  };
  // The standard 49 cuts the labels off at the bottom. A height set here must include the gesture area.
  if (!tablet) return { ...shared, tabBarStyle: { height: 60 + bottom } };
  return {
    ...shared,
    tabBarPosition: 'left',
    tabBarVariant: 'material',
    tabBarLabelPosition: 'below-icon',
    tabBarStyle: { backgroundColor: colors.white, borderColor: colors.surface2 },
  };
}
