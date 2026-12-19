import type { Reminder } from './model';
export const supportsReminders = false;
export async function requestReminderPermission(): Promise<boolean> { return false; }
export async function syncReminders(_planned: Reminder[]): Promise<number> { return 0; }
export async function shareCalendar(text: string, filename: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = `${filename}.ics`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
