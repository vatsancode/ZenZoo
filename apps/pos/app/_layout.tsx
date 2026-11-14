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
import { Stack } from "expo-router";
import { ToastProvider } from "../components/Toast";

export default function RootLayout() {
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
      <ToastProvider>
        <Stack />
      </ToastProvider>
    </ThemeProvider>
  );
}
