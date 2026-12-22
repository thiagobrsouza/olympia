import type { ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { space } from '../theme';
import { EmptyState, ErrorState, Loading, type EmptyStateProps } from './Feedback';

export interface DataListProps<T> {
  data: T[] | undefined;
  renderItem: (item: T, index: number) => ReactElement;
  keyExtractor: (item: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: EmptyStateProps;
  testID?: string;
}

/**
 * Lista de dados (a "tabela" do mobile) com os estados obrigatórios:
 * carregando, erro com "tentar de novo", vazio com orientação e conteúdo.
 */
export function DataList<T>({
  data,
  renderItem,
  keyExtractor,
  loading = false,
  error,
  onRetry,
  empty,
  testID,
}: DataListProps<T>) {
  if (loading && !data) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (!data || data.length === 0) return <EmptyState {...empty} />;
  return (
    <FlatList
      testID={testID}
      data={data}
      keyExtractor={keyExtractor}
      renderItem={({ item, index }) => renderItem(item, index)}
      ItemSeparatorComponent={Separator}
      scrollEnabled={false}
    />
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  separator: { height: space.xs },
});
