import React, { useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Button, ControlField, Input, Label, TextField } from "heroui-native";
import { isRunningInExpoGo } from "expo";
import Svg, { Path } from "react-native-svg";
import { EchoButton } from "./EchoUI";
import { colors } from "./theme";
import {
  authClient,
  GOOGLE_RETURN_URL,
  PASSWORD_RESET_URL,
  VERIFICATION_RETURN_URL,
} from "./auth-client";

const canUseGoogle = (Platform.OS === "ios" || Platform.OS === "android") && !isRunningInExpoGo();

const signupMessage =
  "If this email needs verification, check your inbox and spam folder. Once verified, sign in here.";
const duplicateEmailCodes = new Set([
  "USER_ALREADY_EXISTS",
  "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
]);

export default function LoginScreen({ onSignedIn, initialNotice }) {
  const [mode, setMode] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const isRegistering = mode === "register";
  const isReset = mode === "reset";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [busyAction, setBusyAction] = useState(null);
  const [feedback, setFeedback] = useState(
    initialNotice ? { type: "error", message: initialNotice } : null,
  );
  const requestInProgress = useRef(false);
  const isBusy = busyAction !== null;

  function showError(message) {
    setFeedback({ type: "error", message });
  }

  function changeMode(nextMode) {
    Keyboard.dismiss();
    setMode(nextMode);
    setShowPassword(false);
    setPassword("");
    setConfirmation("");
    setFeedback(null);
  }

  async function runRequest(action, request) {
    if (requestInProgress.current) return;

    requestInProgress.current = true;
    setBusyAction(action);
    setFeedback(null);

    try {
      await request();
    } catch {
      showError("Could not reach EchoSystem. Check your connection and try again.");
    } finally {
      requestInProgress.current = false;
      setBusyAction(null);
    }
  }

  async function handleSubmit() {
    const address = email.trim();

    if (!address || !password || (isRegistering && !name.trim())) {
      showError(
        isRegistering
          ? "Enter your name, email and password."
          : "Enter your email and password.",
      );
      return;
    }

    if (isRegistering && password !== confirmation) {
      showError("The passwords do not match.");
      return;
    }

    await runRequest("submit", async () => {
      if (isRegistering) {
        const { error } = await authClient.signUp.email({
          name: name.trim(),
          email: address,
          password,
          callbackURL: VERIFICATION_RETURN_URL,
        });

        if (error && !duplicateEmailCodes.has(error.code)) {
          showError(error.message || "Could not complete signup. Try again.");
          return;
        }

        changeMode("login");
        setFeedback({ type: "success", message: signupMessage });
        return;
      }

      const { data, error } = await authClient.signIn.email({
        email: address,
        password,
        rememberMe,
      });

      if (error?.code === "EMAIL_NOT_VERIFIED") {
        showError(
          "Verify your email before signing in. Use the link in your inbox or resend it below.",
        );
        return;
      }

      if (error || !data?.user) {
        showError(error?.message || "Could not sign in. Please try again.");
        return;
      }

      setPassword("");
      await onSignedIn();
    });
  }

  async function handleResend() {
    const address = email.trim();
    if (!address) {
      showError("Enter your email to request a verification link.");
      return;
    }

    await runRequest("resend", async () => {
      const { error } = await authClient.sendVerificationEmail({
        email: address,
        callbackURL: VERIFICATION_RETURN_URL,
      });

      if (error && error.code !== "EMAIL_ALREADY_VERIFIED") {
        showError(error.message || "Could not resend the verification email.");
        return;
      }

      setFeedback({
        type: "success",
        message: "If this email needs verification, a new link will be sent.",
      });
    });
  }

  async function handleResetPassword() {
    const address = email.trim();
    if (!address) {
      showError("Enter your email to request a password reset link.");
      return;
    }

    await runRequest("reset", async () => {
      const { error } = await authClient.requestPasswordReset({
        email: address,
        redirectTo: PASSWORD_RESET_URL,
      });

      if (error) {
        showError("Could not request a password reset. Please try again.");
        return;
      }

      setFeedback({
        type: "success",
        message: "If this email has an account, check your inbox for a password reset link.",
      });
    });
  }

  async function handleGoogle() {
    if (!canUseGoogle) return;
    await runRequest("google", async () => {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: GOOGLE_RETURN_URL,
      });

      if (error) {
        showError(error.message || "Could not sign in with Google.");
        return;
      }

      await onSignedIn();
    });
  }

  const submitLabel = isReset ? "Send reset link" : isRegistering ? "Register" : "Log in";
  const workingLabel = isReset ? "Sending..." : isRegistering ? "Registering..." : "Logging in...";
  const passwordProps = {
    autoCapitalize: "none",
    autoCorrect: false,
    secureTextEntry: !showPassword,
    autoComplete: isRegistering ? "new-password" : "current-password",
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.brand}>EchoSystem</Text>
          <View style={styles.intro}>
            <Text accessibilityRole="header" style={styles.title}>
              {isReset ? "Forgot your password?" : isRegistering ? "Join the frequency" : "Welcome back"}
            </Text>
            <Text style={styles.muted}>
              {isReset
                ? "Enter your email and we'll send you a link to get back into your account."
                : isRegistering
                  ? "Create your account and discover new music."
                  : "Log in to find your frequency."}
            </Text>
          </View>

          {isRegistering && (
            <AuthField
              label="Display name"
              placeholder="Your name"
              value={name}
              onChangeText={setName}
              isDisabled={isBusy}
              autoComplete="name"
              autoCapitalize="words"
              maxLength={80}
            />
          )}

          <AuthField
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            isDisabled={isBusy}
            keyboardType="email-address"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
          />

          {!isReset && (
            <>
              <AuthField
                {...passwordProps}
                label="Password"
                placeholder={isRegistering ? "Create a password" : "Enter your password"}
                value={password}
                onChangeText={setPassword}
                isDisabled={isBusy}
              />
              {isRegistering && (
                <AuthField
                  {...passwordProps}
                  label="Confirm password"
                  placeholder="Repeat your password"
                  value={confirmation}
                  onChangeText={setConfirmation}
                  isDisabled={isBusy}
                />
              )}

              <View style={styles.options}>
                <AuthCheckbox
                  label={isRegistering ? "Show passwords" : "Show password"}
                  checked={showPassword}
                  onChange={setShowPassword}
                  disabled={isBusy}
                />
                {!isRegistering && (
                  <AuthLink disabled={isBusy} onPress={() => changeMode("reset")}>
                    Forgot password?
                  </AuthLink>
                )}
              </View>
              {!isRegistering && (
                <AuthCheckbox
                  label="Remember me"
                  checked={rememberMe}
                  onChange={setRememberMe}
                  disabled={isBusy}
                />
              )}
            </>
          )}

          <EchoButton
            style={styles.button}
            onPress={isReset ? handleResetPassword : handleSubmit}
            isDisabled={isBusy}
          >
            {busyAction === (isReset ? "reset" : "submit") ? workingLabel : submitLabel}
          </EchoButton>

          {feedback && (
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.feedback, feedback.type === "error" && styles.errorText]}
            >
              {feedback.message}
            </Text>
          )}

          {!isReset && (
            <>
              <View style={styles.divider}>
                <View style={styles.line} />
                <Text style={styles.muted}>or</Text>
                <View style={styles.line} />
              </View>
              <View style={styles.google}>
                <Button
                  variant="secondary"
                  style={styles.googleButton}
                  onPress={handleGoogle}
                  isDisabled={isBusy || !canUseGoogle}
                >
                  <Svg width={20} height={20} viewBox="0 0 48 48" importantForAccessibility="no">
                    <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.29 5.48-4.84 7.18l7.73 6C44.34 38.03 46.98 31.88 46.98 24.55z" />
                    <Path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19z" />
                    <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6C30.03 37.64 27.28 38.5 24 38.5c-6.26 0-11.57-4.22-13.47-9.91l-7.97 6.19C6.51 42.62 14.62 48 24 48z" />
                  </Svg>
                  <Button.Label style={styles.googleLabel}>
                    {busyAction === "google" ? "Opening Google..." : "Continue with Google"}
                  </Button.Label>
                </Button>
                {!canUseGoogle && (
                  <Text style={[styles.muted, styles.center]}>Google sign-in requires a native app build.</Text>
                )}
              </View>
            </>
          )}

          <View style={styles.footer}>
            <Text style={styles.muted}>
              {isReset ? "Remember your password?" : isRegistering ? "Already have an account?" : "New to EchoSystem?"}
            </Text>
            <AuthLink
              disabled={isBusy}
              onPress={() => changeMode(mode === "login" ? "register" : "login")}
            >
              {isReset ? "Back to login" : isRegistering ? "Log in" : "Create an account"}
            </AuthLink>
          </View>
          {mode === "login" && (
            <View style={styles.footer}>
              <AuthLink disabled={isBusy} onPress={handleResend}>
                {busyAction === "resend" ? "Sending..." : "Resend verification email"}
              </AuthLink>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function AuthField({ label, isDisabled, ...inputProps }) {
  return (
    <TextField isDisabled={isDisabled}>
      <Label>
        <Label.Text style={styles.label}>{label}</Label.Text>
      </Label>
      <Input
        {...inputProps}
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={styles.input}
      />
    </TextField>
  );
}

function AuthCheckbox({ label, checked, onChange, disabled }) {
  return (
    <ControlField
      accessibilityLabel={label}
      isSelected={checked}
      onSelectedChange={onChange}
      isDisabled={disabled}
      style={styles.checkbox}
    >
      <ControlField.Indicator variant="checkbox" />
      <Label>
        <Label.Text style={styles.muted}>{label}</Label.Text>
      </Label>
    </ControlField>
  );
}

function AuthLink({ children, disabled, onPress }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={styles.link}>
      <Text style={styles.linkText}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  card: {
    width: "100%",
    maxWidth: 448,
    borderRadius: 24,
    padding: 22,
    gap: 15,
    backgroundColor: colors.surface,
  },
  brand: { color: colors.lavender, fontSize: 30, fontWeight: "800" },
  intro: { gap: 7, marginTop: 12, marginBottom: 10 },
  title: { color: colors.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.55 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  label: { color: colors.text, fontSize: 14, marginBottom: 3 },
  input: {
    minHeight: 48,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.field,
    color: colors.text,
    fontSize: 16,
  },
  options: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    columnGap: 12,
  },
  checkbox: { minHeight: 44, gap: 8 },
  button: { width: "100%", minHeight: 48, borderRadius: 12 },
  divider: { flexDirection: "row", alignItems: "center", gap: 12 },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.strongBorder },
  google: { gap: 8 },
  googleButton: {
    minHeight: 48,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.strongBorder,
    borderRadius: 12,
    backgroundColor: colors.field,
  },
  googleLabel: { color: colors.text, fontSize: 15 },
  center: { textAlign: "center" },
  feedback: { color: colors.lime, fontSize: 14, lineHeight: 20 },
  errorText: { color: colors.error },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: 5,
  },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { color: colors.lavender, fontSize: 14 },
});
