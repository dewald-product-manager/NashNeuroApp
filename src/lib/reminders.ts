import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import { backend } from './backend';

export type Reminder = {
  id: string;
  kind: 'appointment' | 'form' | 'payment' | 'document' | 'general';
  title: string;
  body: string | null;
  due_at: string;
  link: string | null;
};

const CHANNEL = 'reminders';
// Lock screens are seen by others: a notification never says what it is about.
const GENERIC = {
  title: 'NashNeuroSpine',
  body: 'You have a reminder from the practice. Open the app to see it.',
};

let configured = false;
async function configure() {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Reminders',
      // The enums are re-exported through a types file the import plugin cannot follow.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.DEFAULT,
      // eslint-disable-next-line import/namespace
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
  }
}

async function allowed(ask: boolean): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!ask || !current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * Turns the patient's reminders into notifications on this phone. They are
 * scheduled on the phone itself (no push service sees them), replaced every
 * time the reminders are loaded, and removed at sign-out.
 */
export async function syncReminderNotifications(userId: string, reminders: Reminder[], askPermission = false) {
  if (Platform.OS === 'web') return;
  // They may sign out while this is going on: then nothing of theirs may be left behind.
  const stillHere = async () => (await backend.auth.getSession())?.user.id === userId;
  try {
    await configure();
    if (!(await allowed(askPermission)) || !(await stillHere())) return;
    await Notifications.cancelAllScheduledNotificationsAsync();
    const now = Date.now();
    const horizon = now + 60 * 24 * 3600 * 1000;
    for (const reminder of reminders) {
      const due = new Date(reminder.due_at).getTime();
      if (due <= now + 60_000 || due > horizon) continue;
      await Notifications.scheduleNotificationAsync({
        content: { ...GENERIC, data: { link: reminder.link ?? '/home' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: due, channelId: CHANNEL },
      });
    }
    if (!(await stillHere())) await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Reminders still show inside the app; notifications are a convenience.
  }
}

export async function clearReminderNotifications() {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Nothing scheduled.
  }
}
