import { View } from "react-native";

/** The hamburger icon, drawn with three bars (no icon library in the POS app yet). */
export default function MenuIcon({ color, size = 24 }: { color: string; size?: number }) {
  const bar = { width: size, height: Math.max(2, Math.round(size / 10)), borderRadius: 2, backgroundColor: color };
  return (
    <View style={{ width: size, height: size, justifyContent: "space-between", paddingVertical: size / 5 }}>
      <View style={bar} />
      <View style={bar} />
      <View style={bar} />
    </View>
  );
}
