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
import { ControlField, Input, Label, TextField } from "heroui-native";
import Constants from "expo-constants";
import { EchoButton } from "./EchoUI";
import { signInWithGoogle } from "./google-sign-in.mjs";
import { colors } from "./theme";
import {
  authClient,
  PASSWORD_RESET_URL,
  VERIFICATION_RETURN_URL,
} from "./auth-client";

const signupMessage =
  "If this email needs verification, check your inbox and spam folder. Once verified, sign in to see your username in My Profile and open Profile Settings.";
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

  async function handleGoogleSignIn() {
    if (Constants.executionEnvironment === "storeClient") {
      showError("Google sign-in requires the installed EchoSystem development build. In Expo Go, sign in with email and password.");
      return;
    }
    await runRequest("google", async () => {
      const result = await signInWithGoogle(authClient);
      if (result.error) {
        showError(result.error);
        return;
      }
      setPassword("");
      await onSignedIn();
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

  const submitLabel = isReset ? "Send reset link" : isRegistering ? "Register" : "Log in";
  const workingLabel = isReset ? "Sending..." : isRegistering ? "Registering..." : "Logging in...";
  const canSubmit = Boolean(email.trim()) && (
    isReset || (Boolean(password) && (!isRegistering || Boolean(name.trim() && confirmation)))
  );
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

              <View>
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
              </View>
            </>
          )}

          <EchoButton
            style={styles.button}
            onPress={isReset ? handleResetPassword : handleSubmit}
            isDisabled={isBusy || !canSubmit}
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

          {mode === "login" && (
            <View style={styles.divider}>
              <View style={styles.rule} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.rule} />
            </View>
          )}
          {!isReset && (
            <EchoButton
              emphasis="outline"
              style={styles.button}
              onPress={handleGoogleSignIn}
              isDisabled={isBusy}
            >
              {busyAction === "google" ? "Connecting to Google..." : "Continue with Google"}
            </EchoButton>
          )}
          <View>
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
  feedback: { color: colors.lime, fontSize: 14, lineHeight: 20 },
  errorText: { color: colors.error },
  divider: { flexDirection: "row", alignItems: "center", gap: 12 },
  rule: { flex: 1, height: 1, backgroundColor: colors.strongBorder },
  dividerText: { color: colors.muted, fontSize: 13 },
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
