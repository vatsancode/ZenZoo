import { Stack } from "expo-router";
import CatalogueScreen from "../features/catalogue/CatalogueScreen";

export { ScreenError as ErrorBoundary } from "../components/ErrorScreen";

export default function CatalogueRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <CatalogueScreen />
    </>
  );
}
