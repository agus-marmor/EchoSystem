import React, { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button, ControlField, Input, Label, TextField } from "heroui-native";

const LOGO = require("./assets/echosystem-logo.png");

export default function LoginScreen() {
  const [rememberMe, setRememberMe] = useState(false);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.header}>
        <Image
          source={LOGO}
          resizeMode="contain"
          style={[styles.logo, styles.headerLogo]}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.frame}>
          <View style={styles.card}>
            <Image
              source={LOGO}
              resizeMode="contain"
              style={[styles.logo, styles.cardLogo]}
              accessible
              accessibilityLabel="EchoSystem"
            />

            <TextField>
              <Label>
                <Label.Text style={styles.label}>Email</Label.Text>
              </Label>
              <Input
                accessibilityLabel="Email"
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </TextField>

            <TextField>
              <Label>
                <Label.Text style={styles.label}>Password</Label.Text>
              </Label>
              <Input
                accessibilityLabel="Password"
                style={styles.input}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
            </TextField>

            <View style={styles.actions}>
              <ControlField
                accessibilityLabel="Remember me"
                isSelected={rememberMe}
                onSelectedChange={setRememberMe}
                className="gap-2"
              >
                <ControlField.Indicator variant="checkbox" />
                <Label>
                  <Label.Text style={styles.smallText}>
                    Remember me
                  </Label.Text>
                </Label>
              </ControlField>

              <Button size="sm" style={styles.button}>
                <Button.Label style={styles.buttonText}>Sign In</Button.Label>
              </Button>
            </View>

            <View style={styles.links}>
              <Text style={styles.smallText}>I forgot my password</Text>
              <Text style={styles.smallText}>
                Don't have an account?{" "}
                <Text style={styles.signUp}>Sign up</Text>
              </Text>
            </View>

            <View style={styles.divider} />

            <Button size="sm" style={[styles.button, styles.googleButton]}>
              <Button.Label style={styles.buttonText}>
                Sign up with Google
              </Button.Label>
              <Ionicons name="logo-google" size={18} color="#4285F4" />
            </Button>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#404040",
  },
  header: {
    height: 54,
    alignItems: "flex-end",
    justifyContent: "center",
    paddingHorizontal: 12,
    backgroundColor: "#666666",
    borderBottomWidth: 1,
    borderBottomColor: "#353535",
  },
  logo: {
    backgroundColor: "#ffffff",
  },
  headerLogo: {
    width: 34,
    height: 34,
  },
  cardLogo: {
    width: 48,
    height: 48,
    alignSelf: "center",
    marginBottom: 2,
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
    padding: 16,
    borderRadius: 34,
    backgroundColor: "#77759d",
  },
  card: {
    padding: 20,
    gap: 10,
    borderRadius: 26,
    backgroundColor: "#171717",
  },
  label: {
    color: "#f5f5f5",
    fontSize: 14,
  },
  input: {
    minHeight: 44,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#d9d9d9",
    color: "#171717",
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
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: "#d9d9d9",
  },
  buttonText: {
    color: "#171717",
    fontSize: 14,
  },
  links: {
    gap: 4,
  },
  smallText: {
    color: "#e8e8e8",
    fontSize: 12,
  },
  signUp: {
    textDecorationLine: "underline",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#777777",
  },
  googleButton: {
    alignSelf: "center",
    gap: 8,
  },
});