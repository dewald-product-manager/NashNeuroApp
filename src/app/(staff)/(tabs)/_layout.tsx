import { Tabs } from 'expo-router';

import { tabIcon as icon } from '@/components/TabIcon';
import { colors } from '@/theme';

export default function StaffTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.purple,
        tabBarInactiveTintColor: colors.slate,
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: 'Today', tabBarIcon: icon('grid-outline') }} />
      <Tabs.Screen name="patients" options={{ title: 'Patients', tabBarIcon: icon('people-outline') }} />
      <Tabs.Screen name="submissions" options={{ title: 'Forms', tabBarIcon: icon('file-tray-full-outline') }} />
      <Tabs.Screen name="schedule" options={{ title: 'Diary', tabBarIcon: icon('calendar-outline') }} />
      <Tabs.Screen name="inbox" options={{ title: 'Messages', tabBarIcon: icon('chatbubbles-outline') }} />
    </Tabs>
  );
}
