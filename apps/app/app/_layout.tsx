import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { Poppins_600SemiBold, Poppins_700Bold } from '@expo-google-fonts/poppins';
import { useFonts } from 'expo-font';
import NetInfo from '@react-native-community/netinfo';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { View } from 'react-native';
import { apiClient } from '../src/lib/api';
import { OfflineBanner } from '../src/features/offline/OfflineBanner';
import { colors } from '../src/theme';
import { SessionProvider } from '../src/features/session/session';
import { ToastProvider } from '../src/ui';

// Web: fecha a janela de login do Google e devolve o resultado ao app (H04).
WebBrowser.maybeCompleteAuthSession();

export default function RootLayout() {
  // Fontes empacotadas no app (funcionam offline, ADR-014).
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  // Online/offline vem do aparelho; ao reconectar, a fila de registros é enviada (H18).
  useEffect(
    () =>
      NetInfo.addEventListener((state) => apiClient.connectivity.set(state.isConnected !== false)),
    [],
  );

  if (!fontsLoaded && !fontError) return null;

  return (
    <SessionProvider>
      <ToastProvider>
        <StatusBar style="dark" />
        <View style={{ flex: 1 }}>
          <OfflineBanner />
          <Stack
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
          />
        </View>
      </ToastProvider>
    </SessionProvider>
  );
}
