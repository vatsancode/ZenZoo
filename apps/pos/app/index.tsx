import { useTheme } from "@zenzoo/design-tokens";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { getPairedTill, isKitchen } from "../services/api/deviceSession";

export { ScreenError as ErrorBoundary } from "../components/ErrorScreen";

/**
 * The app's front door. An unpaired tablet goes straight to pairing. A till goes straight to staff
 * sign-in, because selling needs a signed-in person; a kitchen screen has no sign-in.
 */
export default function HomeScreen() {
  const { colors } = useTheme();
  const [first, setFirst] = useState<"/pair" | "/sign-in" | "/kitchen" | null>(null);

  useEffect(() => {
    getPairedTill()
      .then((till) => setFirst(till === null ? "/pair" : isKitchen(till) ? "/kitchen" : "/sign-in"))
      .catch((error) => {
        // Can't read the pairing: go to pairing rather than sit on a blank screen.
        console.error("[home] could not read this till's pairing:", error);
        setFirst("/pair");
      });
  }, []);

  if (first === null) {
    return <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }} />;
  }
  return <Redirect href={first} />;
}
