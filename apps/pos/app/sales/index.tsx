import { Stack } from "expo-router";
import SalesScreen from "../../features/sales/SalesScreen";

export default function SalesRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <SalesScreen />
    </>
  );
}
