import { Tabs } from 'expo-router';

import { tabIcon as icon } from '@/components/TabIcon';
import { colors } from '@/theme';

/** The practice's side of the app: reception, nurses and the doctor. */
export default function StaffLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.purple,
        tabBarInactiveTintColor: colors.slate,
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: 'Dashboard', tabBarIcon: icon('grid-outline') }} />
      <Tabs.Screen name="patients" options={{ title: 'Patients', tabBarIcon: icon('people-outline') }} />
      <Tabs.Screen name="submissions" options={{ title: 'Submissions', tabBarIcon: icon('file-tray-full-outline') }} />
    </Tabs>
  );
}
