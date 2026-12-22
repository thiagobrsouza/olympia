import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DesignCatalog } from '../src/features/design/DesignCatalog';
import { colors } from '../src/theme';

/** Rota /_design: catálogo de design, disponível só em desenvolvimento (T012). */
export default function DesignRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <DesignCatalog />
    </SafeAreaView>
  );
}
