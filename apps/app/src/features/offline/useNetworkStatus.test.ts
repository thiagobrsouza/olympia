import NetInfo from '@react-native-community/netinfo';
import { renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { createConnectivity } from '../../lib/offline';
import { useNetworkStatus } from './useNetworkStatus';

describe('useNetworkStatus (H18)', () => {
  it('segue o NetInfo no celular', async () => {
    const connectivity = createConnectivity();
    const { unmount } = await renderHook(() => useNetworkStatus(connectivity));
    const listener = (NetInfo.addEventListener as jest.Mock).mock.calls.at(-1)![0];
    listener({ isConnected: false });
    expect(connectivity.isOnline()).toBe(false);
    listener({ isConnected: null });
    expect(connectivity.isOnline()).toBe(true);
    await unmount();
  });

  it('na web, ouve também os eventos online/offline da janela', async () => {
    const original = Platform.OS;
    Platform.OS = 'web';
    const target = new EventTarget();
    const fakeWindow = Object.assign(target, { navigator: { onLine: true } });
    const previous = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = fakeWindow;
    try {
      const connectivity = createConnectivity();
      const { unmount } = await renderHook(() => useNetworkStatus(connectivity));
      fakeWindow.navigator.onLine = false;
      target.dispatchEvent(new Event('offline'));
      expect(connectivity.isOnline()).toBe(false);
      fakeWindow.navigator.onLine = true;
      target.dispatchEvent(new Event('online'));
      expect(connectivity.isOnline()).toBe(true);
      await unmount();
      fakeWindow.navigator.onLine = false;
      target.dispatchEvent(new Event('offline'));
      expect(connectivity.isOnline()).toBe(true);
    } finally {
      Platform.OS = original;
      (globalThis as { window?: unknown }).window = previous;
    }
  });
});
