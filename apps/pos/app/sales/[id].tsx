import { Stack, useLocalSearchParams } from "expo-router";
import SaleDetailScreen from "../../features/sales/SaleDetailScreen";

export { ScreenError as ErrorBoundary } from "../../components/ErrorScreen";

export default function SaleDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <SaleDetailScreen saleId={String(id)} />
    </>
  );
}
