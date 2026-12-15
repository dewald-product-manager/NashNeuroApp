import { useContext, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, maxContentWidth, spacing } from '@/theme';

type Props = {
  title?: string;
  children?: ReactNode;
  /** True on screens with a navigation header, which already clears the status bar. */
  underHeader?: boolean;
  onRefresh?: () => void;
};

/** A scrolling page whose content keeps a readable width on tablets. */
export function Screen({ title, children, underHeader = false, onRefresh }: Props) {
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  return (
    <SafeAreaView style={styles.safe} edges={underHeader ? ['left', 'right'] : ['top', 'left', 'right']}>
      {/* Android no longer shrinks the window for the keyboard: without this it covers the field being typed in.
          On iOS the scroll view does it, and also scrolls to the field. Both together would add the space twice. */}
      <KeyboardAvoidingView
        behavior="padding"
        enabled={Platform.OS === 'android'}
        keyboardVerticalOffset={underHeader ? headerHeight : 0}
        style={styles.fill}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          refreshControl={onRefresh ? <RefreshControl refreshing={false} onRefresh={onRefresh} /> : undefined}
        >
          <View style={styles.content}>
            {title ? (
              <Text accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
            ) : null}
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  safe: { flex: 1, backgroundColor: colors.surface },
  scroll: { flexGrow: 1, padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  content: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center', gap: spacing.md },
  title: { fontSize: 28, fontWeight: '700', color: colors.ink },
});
