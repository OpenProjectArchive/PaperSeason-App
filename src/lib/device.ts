import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { Reminder } from './model';

export const supportsReminders = true;
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false })
});
export async function requestReminderPermission(): Promise<boolean> {
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('deadlines', {
    name: 'Paper Season', importance: Notifications.AndroidImportance.DEFAULT
  });
  const result = await Notifications.requestPermissionsAsync();
  return result.granted || result.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}
export async function syncReminders(planned: Reminder[]): Promise<number> {
  if (planned.length) {
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.ios?.status !== Notifications.IosAuthorizationStatus.PROVISIONAL) throw new Error('notification-permission');
  }
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of pending) if (item.identifier.startsWith('paperseason:')) await Notifications.cancelScheduledNotificationAsync(item.identifier);
  const created: string[] = [];
  try {
    for (const reminder of planned) {
      const id = await Notifications.scheduleNotificationAsync({
        identifier: reminder.id,
        content: { title: reminder.title, body: reminder.body, data: { venueId: reminder.venueId }, sound: false },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.date, channelId: 'deadlines' }
      });
      created.push(id);
    }
  } catch (error) {
    await Promise.allSettled(created.map(id => Notifications.cancelScheduledNotificationAsync(id)));
    throw error;
  }
  return created.length;
}
export async function shareCalendar(text: string, filename: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('sharing-unavailable');
  const file = new File(Paths.cache, `${filename.replace(/[^a-z0-9_-]/gi, '_')}.ics`);
  file.create({ overwrite: true });
  await file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/calendar', UTI: 'com.apple.ical.ics', dialogTitle: 'Paper Season' });
}
