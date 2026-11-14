import React, { useRef, useState } from "react";
import {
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
import { EchoBrand } from "./EchoUI";
import { colors } from "./theme";
import {
  authClient,
  GOOGLE_RETURN_URL,
  PASSWORD_RESET_URL,
  VERIFICATION_RETURN_URL,
} from "./auth-client";

const canUseGoogle = (Platform.OS === "ios" || Platform.OS === "android") && !isRunningInExpoGo();

const signupMessage =
  "If this email needs verification, check your inbox and spam folder. Once verified, sign in to see your username in My Profile and open Profile Settings.";
const duplicateEmailCodes = new Set([
  "USER_ALREADY_EXISTS",
  "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
]);

export default function LoginScreen({ onSignedIn, initialNotice }) {
  const [isRegistering, setIsRegistering] = useState(false);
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

  function toggleMode() {
    setIsRegistering(!isRegistering);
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

        setPassword("");
        setConfirmation("");
        setIsRegistering(false);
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

  const submitLabel = isRegistering ? "Sign Up" : "Sign In";
  const workingLabel = isRegistering ? "Signing up..." : "Signing in...";

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.frame}>
          <View style={styles.card}>
            <View style={styles.intro}>
              <EchoBrand />
              <Text accessibilityRole="header" style={styles.title}>
                {isRegistering ? "Create your account" : "Log in"}
              </Text>
            </View>

            {isRegistering && (
              <TextField isDisabled={isBusy}>
                <Label>
                  <Label.Text style={styles.label}>Name</Label.Text>
                </Label>
                <Input
                  accessibilityLabel="Name"
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  autoComplete="name"
                  autoCapitalize="words"
                  maxLength={80}
                />
              </TextField>
            )}

            <TextField isDisabled={isBusy}>
              <Label>
                <Label.Text style={styles.label}>Email</Label.Text>
              </Label>
              <Input
                accessibilityLabel="Email"
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </TextField>

            <TextField isDisabled={isBusy}>
              <Label>
                <Label.Text style={styles.label}>Password</Label.Text>
              </Label>
              <Input
                accessibilityLabel="Password"
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                autoComplete={isRegistering ? "new-password" : "current-password"}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
            </TextField>

            {isRegistering && (
              <TextField isDisabled={isBusy}>
                <Label>
                  <Label.Text style={styles.label}>Confirm password</Label.Text>
                </Label>
                <Input
                  accessibilityLabel="Confirm password"
                  style={styles.input}
                  value={confirmation}
                  onChangeText={setConfirmation}
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                />
              </TextField>
            )}

            <View style={styles.actions}>
              {!isRegistering && (
                <ControlField
                  accessibilityLabel="Remember me"
                  isSelected={rememberMe}
                  onSelectedChange={setRememberMe}
                  isDisabled={isBusy}
                  className="gap-2"
                >
                  <ControlField.Indicator variant="checkbox" />
                  <Label>
                    <Label.Text style={styles.smallText}>Remember me</Label.Text>
                  </Label>
                </ControlField>
              )}

              <Button
                size="sm"
                style={styles.button}
                onPress={handleSubmit}
                isDisabled={isBusy}
              >
                <Button.Label style={styles.buttonText}>
                  {busyAction === "submit" ? workingLabel : submitLabel}
                </Button.Label>
              </Button>
            </View>

            {feedback && (
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  styles.feedback,
                  feedback.type === "error" && styles.errorText,
                ]}
              >
                {feedback.message}
              </Text>
            )}

            <View style={styles.links}>
              <Pressable
                accessibilityRole="button"
                onPress={toggleMode}
                disabled={isBusy}
                hitSlop={4}
              >
                <Text style={styles.linkText}>
                  {isRegistering
                    ? "Already have an account? Sign in"
                    : "Don't have an account? Sign up"}
                </Text>
              </Pressable>

              {!isRegistering && (
                <>
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleResend}
                    disabled={isBusy}
                    hitSlop={4}
                  >
                    <Text style={styles.linkText}>
                      {busyAction === "resend"
                        ? "Sending..."
                        : "Resend verification email"}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleResetPassword}
                    disabled={isBusy}
                    hitSlop={4}
                  >
                    <Text style={styles.linkText}>
                      {busyAction === "reset" ? "Sending..." : "Forgot your password?"}
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
            {canUseGoogle && (
              <Button size="sm" variant="secondary" style={styles.outlineButton} onPress={handleGoogle} isDisabled={isBusy}>
                <Button.Label style={styles.linkText}>
                  {busyAction === "google" ? "Opening Google..." : "Continue with Google"}
                </Button.Label>
              </Button>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  intro: {
    gap: 17,
    paddingBottom: 4,
  },
  title: {
    color: colors.text,
    fontSize: 31,
    fontWeight: "800",
    letterSpacing: -0.9,
  },
  content: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  frame: {
    width: "100%",
    maxWidth: 420,
  },
  card: {
    padding: 19,
    gap: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  label: {
    color: colors.text,
    fontSize: 14,
  },
  input: {
    minHeight: 44,
    borderRadius: 10,
    borderColor: colors.strongBorder,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.field,
    color: colors.text,
    fontSize: 16,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  button: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.lavender,
    marginLeft: "auto",
  },
  buttonText: {
    color: colors.background,
    fontSize: 14,
    fontWeight: "700",
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: colors.strongBorder,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  feedback: {
    color: colors.lime,
    fontSize: 13,
    lineHeight: 18,
  },
  errorText: {
    color: colors.error,
  },
  links: {
    gap: 13,
    paddingTop: 6,
  },
  smallText: {
    color: colors.muted,
    fontSize: 12,
  },
  linkText: {
    color: colors.lavender,
    fontSize: 13,
  },
});
