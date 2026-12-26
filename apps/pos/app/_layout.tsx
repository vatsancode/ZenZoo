import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_600SemiBold,
  JetBrainsMono_700Bold,
} from "@expo-google-fonts/jetbrains-mono";
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  useFonts,
} from "@expo-google-fonts/manrope";
import { ThemeProvider } from "@zenzoo/ui-native";
import { Stack, useRouter } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import { useEffect } from "react";
import { onPairingEnded } from "../services/api/client";
import { startContactWatch } from "../services/connection/contact";
import { startSessionKeeper } from "../services/sync/sessionKeeper";
import { startSalesUpload } from "../services/sync/salesUpload";
import { startKitchenSync } from "../services/kitchen/kitchenSync";
import { prepareHistory } from "../services/local-db/salesHistory";
import { refreshCatalogueState } from "../services/catalogue/catalogueRepo";
import ScreenArea from "../components/ScreenArea";
import { PosToastProvider } from "../components/Toast";
import { loadPrinterSettings } from "../features/printer/printerStore";

export { AppError as ErrorBoundary } from "../components/ErrorScreen";

export default function RootLayout() {
  const router = useRouter();
  // A till's screen never goes dark while the app is open.
  useKeepAwake();
  // The printer chosen on this tablet, ready before the first sale.
  useEffect(() => {
    loadPrinterSettings();
  }, []);
  // The catalogue saved on the tablet loads as soon as the app opens, so the menu is there even
  // with no connection. Signing in later brings it up to date from the server.
  useEffect(() => {
    refreshCatalogueState().catch((error) => console.error("[catalogue] load failed:", error));
  }, []);
  // Sales saved on this tablet go to the server from the moment the app opens, with no PIN needed.
  useEffect(() => {
    startSalesUpload();
    // Kitchen orders too, for the same reason.
    startKitchenSync();
    // Sales saved before the Sales screen read the database get their list columns, and uploaded
    // sales past 90 days leave the tablet (at most once a day).
    prepareHistory().catch((error) => console.error("[sales] history upkeep failed:", error));
  }, []);
  // How long the till has been offline, and the quiet sign-in once the server is back.
  useEffect(() => {
    startContactWatch();
    startSessionKeeper();
  }, []);
  // If admin switches this till off, the next request finds out and the till returns to pairing.
  // Every page goes, or the back button would return to the old store's billing.
  useEffect(
    () =>
      onPairingEnded(() => {
        if (router.canDismiss()) router.dismissAll();
        router.replace("/pair");
      }),
    [router],
  );

  const [fontsLoaded] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
    JetBrainsMono_700Bold,
  });

  // Foundation-stage simplification: a brief blank frame while fonts load,
  // rather than wiring expo-splash-screen's manual hide/show lifecycle.
  if (!fontsLoaded) {
    return null;
  }

  return (
    <ThemeProvider>
      <PosToastProvider>
        <ScreenArea>
          <Stack />
        </ScreenArea>
      </PosToastProvider>
    </ThemeProvider>
  );
}
