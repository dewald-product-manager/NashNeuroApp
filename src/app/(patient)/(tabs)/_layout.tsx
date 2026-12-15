import { Tabs } from 'expo-router';

import { tabIcon as icon } from '@/components/TabIcon';
import { colors } from '@/theme';

// The tab to start on when the area opens without a path, after signing in.
export const unstable_settings = { anchor: 'home' };

export default function PatientTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.slate,
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="forms" options={{ title: 'Forms', tabBarIcon: icon('document-text-outline') }} />
      <Tabs.Screen name="records" options={{ title: 'My file', tabBarIcon: icon('folder-open-outline') }} />
      <Tabs.Screen name="messages" options={{ title: 'Messages', tabBarIcon: icon('chatbubbles-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-circle-outline') }} />
    </Tabs>
  );
}
