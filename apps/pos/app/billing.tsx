import { Stack } from "expo-router";
import BillingScreen from "../features/billing/BillingScreen";

export { ScreenError as ErrorBoundary } from "../components/ErrorScreen";

export default function BillingRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <BillingScreen />
    </>
  );
}
