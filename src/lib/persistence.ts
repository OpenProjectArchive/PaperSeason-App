export type UserPreferences = { saved: string[]; lang: 'ko' | 'en'; reminders: boolean; reminderDays: 1 | 3 | 7 };
export const defaults: UserPreferences = { saved: [], lang: 'ko', reminders: false, reminderDays: 1 };
// Saved ids are kept even when this copy of the schedules does not list them: the workshop
// may only be in a newer download, and dropping the id here would erase the reader's star.
export function parsePreferences(value: string | null): UserPreferences {
  if (!value) return { ...defaults, saved: [] };
  const data = JSON.parse(value);
  if (!data || data.version !== 1 || !Array.isArray(data.saved)) throw new Error('Invalid saved preferences');
  return { saved: [...new Set<string>(data.saved.filter((id: unknown) => typeof id === 'string'))],
    lang: data.lang === 'en' ? 'en' : 'ko', reminders: data.reminders === true,
    reminderDays: [1,3,7].includes(data.reminderDays) ? data.reminderDays : 1 };
}
export function serializePreferences(value: UserPreferences): string { return JSON.stringify({ version: 1, ...value }); }
