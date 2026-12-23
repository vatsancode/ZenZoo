"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Card, IconButton, Input, textStyle } from "@zenzoo/ui-web";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { safeNextPath, signIn } from "../lib/auth";
import { useSingleFlight } from "../lib/useSingleFlight";

export default function SignInForm() {
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const { busy: loading, run: runSignIn } = useSingleFlight();
  const [error, setError] = useState<string | null>(null);

  const canSubmit = email.trim().length > 0 && password.length > 0 && !loading;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;

    return runSignIn(async () => {
      setError(null);
      const result = await signIn(email, password);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.kind === "platform_admin") {
        router.push("/platform/tenants");
        return "leaving";
      }
      // Someone sent here from the "Allow Claude" page goes back to it after signing in.
      const next = safeNextPath(new URLSearchParams(window.location.search).get("next"));
      router.push(next ?? "/");
      // Stay locked until the next page opens.
      return "leaving";
    });
  }

  return (
    <Card style={{ maxWidth: 360, width: "100%" }}>
      <div style={{ ...textStyle("title2"), color: colors.ink, marginBottom: spacing[1] }}>
        Sign in
      </div>
      <p style={{ ...textStyle("callout"), color: colors.inkMuted, marginBottom: spacing[6] }}>
        Use your ZenZoo account email and password.
      </p>

      <form onSubmit={handleSubmit}>
        <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
          <div style={{ display: "flex", flexDirection: "column", gap: spacing[2] }}>
            <label
              htmlFor="sign-in-email"
              style={{ ...textStyle("caption"), color: colors.inkMuted }}
            >
              EMAIL
            </label>
            <Input
              id="sign-in-email"
              type="email"
              autoComplete="email"
              placeholder="you@yourstore.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={loading}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: spacing[2] }}>
            <label
              htmlFor="sign-in-password"
              style={{ ...textStyle("caption"), color: colors.inkMuted }}
            >
              PASSWORD
            </label>
            <div style={{ position: "relative" }}>
              <Input
                id="sign-in-password"
                type={passwordVisible ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={loading}
                aria-invalid={error ? true : undefined}
                style={{ paddingRight: spacing[10] }}
              />
              <div
                style={{
                  position: "absolute",
                  right: spacing[2],
                  top: "50%",
                  transform: "translateY(-50%)",
                }}
              >
                <IconButton
                  icon={passwordVisible ? "eyeOff" : "eye"}
                  label={passwordVisible ? "Hide password" : "Show password"}
                  onClick={() => setPasswordVisible((visible) => !visible)}
                  disabled={loading}
                />
              </div>
            </div>
          </div>

          {error ? (
            <div style={{ ...textStyle("callout"), color: colors.danger }} role="alert">
              {error}
            </div>
          ) : null}

          <Button
            type="submit"
            variant="primary"
            disabled={!canSubmit}
            style={{ marginTop: spacing[2] }}
          >
            {loading ? "Signing in..." : "Sign in"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
