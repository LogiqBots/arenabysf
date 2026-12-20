import { useCallback, useEffect, useState } from 'react';
import { get } from '../api.js';

/** GET a JSON endpoint; re-runs when `path` changes. */
export function useApi(path, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: !!path });
  const load = useCallback(async () => {
    if (!path) return;
    setState(s => ({ ...s, loading: true }));
    try { setState({ data: await get(path), error: null, loading: false }); }
    catch (error) { setState({ data: null, error, loading: false }); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load, setData: d => setState(s => ({ ...s, data: typeof d === 'function' ? d(s.data) : d })) };
}
