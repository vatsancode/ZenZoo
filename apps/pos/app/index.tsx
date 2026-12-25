import { useTheme } from "@zenzoo/design-tokens";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { getPairedTill } from "../services/api/deviceSession";

export { ScreenError as ErrorBoundary } from "../components/ErrorScreen";

/**
 * The till's front door. An unpaired till goes straight to pairing; a paired one goes straight to
 * staff sign-in, because selling needs a signed-in person.
 */
export default function HomeScreen() {
  const { colors } = useTheme();
  const [paired, setPaired] = useState<boolean | null>(null);

  useEffect(() => {
    getPairedTill()
      .then((till) => setPaired(till !== null))
      .catch((error) => {
        // Can't read the pairing: go to pairing rather than sit on a blank screen.
        console.error("[home] could not read this till's pairing:", error);
        setPaired(false);
      });
  }, []);

  if (paired === null) {
    return <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }} />;
  }
  return <Redirect href={paired ? "/sign-in" : "/pair"} />;
}
