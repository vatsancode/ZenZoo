import { useTheme } from "@zenzoo/design-tokens";
import { Button, textStyle } from "@zenzoo/ui-native";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import PinPad from "./PinPad";
import {
  MAX_PIN_ATTEMPTS,
  PIN_LENGTH,
  listStaff,
  verifyPin,
  type StaffMember,
} from "./staffService";

export default function StaffSignInScreen() {
  const { colors, spacing, radius } = useTheme();
  const router = useRouter();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [selected, setSelected] = useState<StaffMember | null>(null);
  const [pin, setPin] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);

  const locked = attempts >= MAX_PIN_ATTEMPTS;

  useEffect(() => {
    listStaff().then(setStaff);
  }, []);

  function choose(member: StaffMember | null) {
    setSelected(member);
    setPin("");
    setError(null);
    setAttempts(0);
  }

  async function handleChange(next: string) {
    setPin(next);
    setError(null);
    if (!selected || next.length < PIN_LENGTH) return;

    setChecking(true);
    const result = await verifyPin(selected.id, next);
    setChecking(false);

    if (result.ok) {
      router.replace("/billing");
      return;
    }
    setAttempts((count) => count + 1);
    setPin("");
    setError(result.error);
  }

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: spacing[6],
        backgroundColor: colors.surfaceCanvas,
      }}
    >
      <View style={{ width: "100%", maxWidth: 720, flex: 1, justifyContent: "center" }}>
        {selected ? (
          <View style={{ gap: spacing[6], alignItems: "center" }}>
            <View style={{ gap: spacing[1], alignItems: "center" }}>
              <Text style={[textStyle("title1"), { color: colors.ink }]}>
                Hi, {selected.name}
              </Text>
              <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                Enter your {PIN_LENGTH}-digit PIN.
              </Text>
            </View>

            <PinPad
              length={PIN_LENGTH}
              value={pin}
              invalid={!!error || locked}
              disabled={checking || locked}
              onChange={handleChange}
            />

            {locked ? (
              <Text
                style={[textStyle("callout"), { color: colors.danger, textAlign: "center" }]}
                accessibilityRole="alert"
              >
                Too many wrong tries. Ask a manager to unlock this till.
              </Text>
            ) : error ? (
              <Text
                style={[textStyle("callout"), { color: colors.danger }]}
                accessibilityRole="alert"
              >
                {error} {MAX_PIN_ATTEMPTS - attempts} left.
              </Text>
            ) : null}

            <Button label="Not you?" variant="secondary" onPress={() => choose(null)} />
          </View>
        ) : (
          <View style={{ gap: spacing[4] }}>
            <View style={{ gap: spacing[1] }}>
              <Text style={[textStyle("title1"), { color: colors.ink }]}>Who's billing?</Text>
              <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                Pick your name to sign in to this till.
              </Text>
            </View>

            <View style={{ gap: spacing[3] }}>
              {staff.map((member) => (
                <Pressable
                  key={member.id}
                  onPress={() => choose(member)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    padding: spacing[6],
                    borderRadius: radius.lg,
                    backgroundColor: colors.surfaceSunken,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text style={[textStyle("title2"), { color: colors.ink }]}>{member.name}</Text>
                  <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                    {member.role}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}
