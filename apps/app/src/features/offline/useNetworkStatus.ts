import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import type { Connectivity } from '../../lib/offline';

/**
 * Liga a conectividade do app ao aparelho (H18): NetInfo no celular e, na web, também os
 * eventos online/offline da janela (no Chrome o NetInfo só ouve `navigator.connection`,
 * que nem sempre avisa quando a internet cai).
 */
export function useNetworkStatus(connectivity: Connectivity) {
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) =>
      connectivity.set(state.isConnected !== false),
    );
    if (Platform.OS !== 'web' || typeof window === 'undefined') return unsubscribe;
    const update = () => connectivity.set(window.navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      unsubscribe();
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, [connectivity]);
}
