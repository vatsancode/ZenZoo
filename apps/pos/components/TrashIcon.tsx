import { View } from "react-native";

/** A small bin, drawn with plain views (no icon library in the POS app yet). */
export default function TrashIcon({ color, size = 22 }: { color: string; size?: number }) {
  const unit = size / 22;
  return (
    <View style={{ width: size, height: size, alignItems: "center" }}>
      {/* handle */}
      <View
        style={{
          width: 8 * unit,
          height: 3 * unit,
          borderTopLeftRadius: 2 * unit,
          borderTopRightRadius: 2 * unit,
          backgroundColor: color,
          marginTop: 1 * unit,
        }}
      />
      {/* lid */}
      <View
        style={{
          width: 18 * unit,
          height: 2.5 * unit,
          borderRadius: 1 * unit,
          backgroundColor: color,
        }}
      />
      {/* body */}
      <View
        style={{
          width: 14 * unit,
          height: 14 * unit,
          marginTop: 1 * unit,
          borderWidth: 2 * unit,
          borderColor: color,
          borderTopWidth: 0,
          borderBottomLeftRadius: 3 * unit,
          borderBottomRightRadius: 3 * unit,
          flexDirection: "row",
          justifyContent: "space-evenly",
          paddingTop: 2 * unit,
        }}
      >
        <View style={{ width: 2 * unit, height: 7 * unit, backgroundColor: color }} />
        <View style={{ width: 2 * unit, height: 7 * unit, backgroundColor: color }} />
      </View>
    </View>
  );
}
