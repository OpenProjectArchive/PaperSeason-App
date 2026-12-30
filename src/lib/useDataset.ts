import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { bundled, stages } from '../data';
import { buildDataset, download, isDataset, isNewer, type RawDataset } from './dataset';

const prefix = 'paperseason.native.data.v1.';
const parts = ['conferences', 'catalog', 'changes', 'lastRun'] as const;
const HOUR = 3600000;
export type RefreshState = 'idle' | 'checking' | 'current' | 'updated' | 'offline';

// Android reads at most 2 MB per stored value, so the parts are kept apart.
async function readCache(): Promise<RawDataset | null> {
  const values = await Promise.all(parts.map(part => AsyncStorage.getItem(prefix + part)));
  if (values.some(value => value === null)) return null;
  const raw = Object.fromEntries(parts.map((part, i) => [part, JSON.parse(values[i]!)]));
  return isDataset(raw) ? raw : null;
}
async function writeCache(raw: RawDataset) {
  // lastRun is written last: an interrupted write leaves the old date, and is downloaded again.
  for (const part of parts) await AsyncStorage.setItem(prefix + part, JSON.stringify(raw[part]));
}

export function useDataset() {
  const [raw, setRaw] = useState<RawDataset>(bundled), [state, setState] = useState<RefreshState>('idle');
  const current = useRef(raw), busy = useRef(false), checked = useRef(0), mounted = useRef(true);
  const use = useCallback((next: RawDataset) => { current.current = next; if (mounted.current) setRaw(next); }, []);
  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true; if (mounted.current) setState('checking');
    try {
      const next = await download(fetch, current.current);
      checked.current = Date.now();
      if (next) { use(next); await writeCache(next).catch(() => undefined); }
      if (mounted.current) setState(next ? 'updated' : 'current');
    } catch { if (mounted.current) setState('offline'); }
    finally { busy.current = false; }
  }, [use]);
  useEffect(() => {
    mounted.current = true;
    void (async () => {
      const cached = await readCache().catch(() => null);
      if (cached && isNewer(cached, current.current)) use(cached);
      await refresh();
    })();
    const subscription = AppState.addEventListener('change', value => { if (value === 'active' && Date.now() - checked.current > HOUR) void refresh(); });
    return () => { mounted.current = false; subscription.remove(); };
  }, [refresh, use]);
  const data = useMemo(() => buildDataset(raw, stages), [raw]);
  return { data, state, refresh };
}
