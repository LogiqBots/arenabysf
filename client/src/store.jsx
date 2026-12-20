import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { get, post, setCsrf } from './api.js';
import { setCurrency, setSmallImages } from './lib/format.js';
import { configureAnalytics } from './lib/analytics.js';

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }) {
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');
  const [toastState, setToast] = useState({ msg: '', error: false, n: 0 });
  const [flash, setFlash] = useState([]);
  const [quickId, setQuickId] = useState(null);
  const badgeRef = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const s = await get('/session');
      setCsrf(s.csrf);
      setCurrency(s.currency);
      setSmallImages(s.smallImages);
      setSession(s);
      if (s.flash?.length) setFlash(f => [...f, ...s.flash]);
      configureAnalytics(s.settings);
      setError('');
      return s;
    } catch (e) {
      setError(e.message || 'Could not reach the shop. Please refresh the page.');
      return null;
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const toast = useCallback((msg, isError = false) => setToast(t => ({ msg, error: isError, n: t.n + 1 })), []);

  const setCartCount = useCallback(count => {
    badgeRef.current += 1;
    setSession(s => (s ? { ...s, cartCount: count, badgeBump: badgeRef.current } : s));
  }, []);
  const setWishlist = useCallback(ids => setSession(s => (s ? { ...s, wishlist: ids.map(String) } : s)), []);
  const setUser = useCallback(user => setSession(s => (s ? { ...s, user } : s)), []);

  const switchCurrency = useCallback(async code => {
    try {
      const r = await post('/currency', { code });
      setCurrency(r.currency);
      setSession(s => ({ ...s, currency: r.currency }));
    } catch (e) { toast(e.message, true); }
  }, [toast]);

  const toggleWish = useCallback(async productId => {
    try {
      const d = await post('/wishlist/toggle', { product_id: productId });
      setWishlist(d.wishlist);
      toast(d.in_wishlist ? '♥ Saved to wishlist' : 'Removed from wishlist');
    } catch { toast('Please try again', true); }
  }, [setWishlist, toast]);

  const addFlash = useCallback((type, msg) => setFlash(f => [...f, { type, msg }]), []);
  const clearFlash = useCallback(() => setFlash([]), []);

  const value = useMemo(() => ({
    session, error, refresh, toast, toastState, setCartCount, setWishlist, setUser, switchCurrency, toggleWish,
    flash, addFlash, clearFlash, quickId, openQuick: setQuickId,
    settings: session?.settings || {}, user: session?.user || null, currency: session?.currency, currencies: session?.currencies || [],
  }), [session, error, refresh, toast, toastState, setCartCount, setWishlist, setUser, switchCurrency, toggleWish, flash, addFlash, clearFlash, quickId]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
