import { Ionicons } from '@expo/vector-icons';
import type { ColorValue } from 'react-native';

type IconName = keyof typeof Ionicons.glyphMap;

/** A tab-bar icon renderer for expo-router's Tabs. The tab tint colours are plain hex strings. */
export const tabIcon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={typeof color === 'string' ? color : undefined} size={size} />;
  };
