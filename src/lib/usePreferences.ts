import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { venues } from '../data';
import { defaults, parsePreferences, serializePreferences, type UserPreferences } from './persistence';

const key = 'paperseason.native.preferences.v1';
const known = new Set(venues.map(v => v.id));
export function usePreferences() {
  const [preferences, setPreferences] = useState<UserPreferences>({ ...defaults, saved: [] });
  const [ready, setReady] = useState(false), [loadError, setLoadError] = useState(false), [saveError, setSaveError] = useState(false);
  const current = useRef(preferences), queue = useRef(Promise.resolve()), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const value = parsePreferences(await AsyncStorage.getItem(key), known);
      if (mounted.current) { current.current = value; setPreferences(value); setReady(true); }
    } catch { if (mounted.current) setLoadError(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const persist = useCallback((value: UserPreferences) => {
    queue.current = queue.current.then(() => AsyncStorage.setItem(key, serializePreferences(value)))
      .then(() => { if (mounted.current) setSaveError(false); })
      .catch(() => { if (mounted.current) setSaveError(true); });
  }, []);
  const update = useCallback((patch: Partial<UserPreferences>) => {
    if (!ready) return;
    const next = { ...current.current, ...patch };
    current.current = next; setPreferences(next); persist(next);
  }, [persist, ready]);
  const toggleSaved = useCallback((id: string) => {
    const saved = current.current.saved;
    update({ saved: saved.includes(id) ? saved.filter(value => value !== id) : [...saved, id] });
  }, [update]);
  return { preferences, ready, loadError, saveError, load, update, toggleSaved, retrySave: () => persist(current.current) };
}
