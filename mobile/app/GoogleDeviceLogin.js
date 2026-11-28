import React, { useRef, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { EchoButton } from "./EchoUI";
import { authClient } from "./auth-client";
import { colors } from "./theme";

export const MOBILE_CLIENT_ID = "echosystem-mobile";

export default function GoogleDeviceLogin({ grant, onCancel, onSignedIn }) {
  const [notice, setNotice] = useState("");
  const [checking, setChecking] = useState(false);
  const [ended, setEnded] = useState(false);
  const inFlight = useRef(false);
  const expiresAt = useRef(Date.now() + grant.expires_in * 1000);
  const canOpen = grant.verification_uri.startsWith("https://");

  async function finish() {
    if (inFlight.current || ended) return;
    if (Date.now() >= expiresAt.current) {
      setNotice("Your code expired. Go back and start again.");
      setEnded(true);
      return;
    }
    inFlight.current = true;
    setChecking(true);
    setNotice("");
    try {
      const { error } = await authClient.device.token({
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        device_code: grant.device_code,
        client_id: MOBILE_CLIENT_ID,
      }, { headers: { "x-echosystem-client": "mobile" } });
      if (!error) {
        await onSignedIn();
        return;
      }
      switch (error.error) {
        case "authorization_pending":
          setNotice("Approve the code on the website, then tap Finish sign-in.");
          break;
        case "slow_down":
          setNotice("Wait a few seconds, then tap Finish sign-in again.");
          break;
        case "access_denied":
          setNotice("Sign-in was declined. Go back to start again.");
          setEnded(true);
          break;
        case "invalid_grant":
        case "expired_token":
          setNotice("This code is no longer valid. Go back to get a new one.");
          setEnded(true);
          break;
        default:
          setNotice("Could not finish sign-in. Check your connection and try again.");
      }
    } catch {
      setNotice("Could not reach EchoSystem. Check your connection and try again.");
    } finally {
      inFlight.current = false;
      setChecking(false);
    }
  }

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>Connect this phone</Text>
      <Text style={styles.body}>
        {canOpen
          ? "Open EchoSystem in your browser. Sign in with Google and enter this code."
          : "Open this address on your computer. Sign in with Google and enter this code."}
      </Text>
      <Text selectable style={styles.code}>{grant.user_code}</Text>
      {canOpen ? (
        <EchoButton emphasis="outline" isDisabled={ended || checking} onPress={() =>
          Linking.openURL(grant.verification_uri).catch(() => setNotice("Open the address below in your browser."))}>
          Open EchoSystem website
        </EchoButton>
      ) : null}
      <Text selectable style={styles.url}>{grant.verification_uri}</Text>
      <Text style={styles.body}>After approving, return here and finish signing in.</Text>
      <EchoButton onPress={finish} isDisabled={ended || checking}>
        {checking ? "Checking approval..." : "Finish sign-in"}
      </EchoButton>
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text> : null}
      <EchoButton emphasis="outline" isDisabled={checking} onPress={onCancel}>Back to login</EchoButton>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 14 },
  title: { color: colors.text, fontSize: 26, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15, lineHeight: 22 },
  code: { paddingVertical: 12, color: colors.lime, fontSize: 28, fontWeight: "700", letterSpacing: 3, textAlign: "center" },
  url: { color: colors.muted, fontSize: 14, textAlign: "center" },
});
