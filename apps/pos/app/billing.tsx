import { Stack } from "expo-router";
import BillingScreen from "../features/billing/BillingScreen";

export default function BillingRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <BillingScreen />
    </>
  );
}
