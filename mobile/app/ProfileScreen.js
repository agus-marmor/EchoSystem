import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Avatar, Button } from "heroui-native";
import { loadAccount, PROFILE_SETTINGS_URL } from "./auth-client";

export default function ProfileScreen({ onEndSession }) {
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const [account, setAccount] = useState(null);
  const [problem, setProblem] = useState(null);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function getProfile() {
      try {
        const result = await loadAccount(controller.signal);
        if (!controller.signal.aborted) setAccount(result);
      } catch (error) {
        if (controller.signal.aborted) return;

        if (error.status === 401) {
          void onEndSession(true);
          return;
        }

        setProblem("Could not load your profile. Check your connection and try again.");
      }
    }

    void getProfile();
    return () => controller.abort();
  }, [onEndSession, requestVersion]);

  function retry() {
    setAccount(null);
    setProblem(null);
    setRequestVersion((version) => version + 1);
  }

  async function openProfileSettings() {
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(PROFILE_SETTINGS_URL)) {
      Alert.alert("Profile Settings", `Open ${PROFILE_SETTINGS_URL} on your computer.`);
      return;
    }

    try {
      await Linking.openURL(PROFILE_SETTINGS_URL);
    } catch {
      Alert.alert("Could not open Profile Settings", "Try again later.");
    }
  }

  const user = account?.user;
  const profile = account?.profile;
  const displayName = profile?.displayName || user?.name || "";
  const genres = profile?.favoriteGenres ?? [];
  const loading = !account && !problem;
  const message =
    problem || (account && !profile
      ? "Your profile is unavailable. Try again or sign out and sign back in."
      : null);

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={[styles.layout, wide && styles.layoutWide]}>
        <View style={[styles.profileCard, wide && styles.profileWide]}>
          {loading && (
            <View style={styles.row}>
              <ActivityIndicator color="#ffffff" />
              <Text style={styles.bodyText}>Loading your profile...</Text>
            </View>
          )}

          {message && (
            <>
              <Text style={styles.bodyText} accessibilityLiveRegion="polite">
                {message}
              </Text>
              <Button size="sm" variant="secondary" onPress={retry}>
                <Button.Label>Try again</Button.Label>
              </Button>
            </>
          )}

          {profile && (
            <>
              <View style={styles.row}>
                <Avatar size="sm" alt={`Profile picture of ${displayName}`}>
                  {profile.avatarUrl && (
                    <Avatar.Image source={{ uri: profile.avatarUrl }} />
                  )}
                  <Avatar.Fallback>
                    {displayName.charAt(0).toUpperCase() || "?"}
                  </Avatar.Fallback>
                </Avatar>

                <View style={styles.identity}>
                  <Text style={styles.displayName}>{displayName}</Text>
                  <Text style={styles.bodyText}>@{profile.username}</Text>
                </View>
              </View>

              {profile.bio ? (
                <View style={styles.bioBubble}>
                  <Text style={styles.bodyText}>{profile.bio}</Text>
                </View>
              ) : null}

              <Text style={styles.bodyText}>{user?.email}</Text>
            </>
          )}

          <View style={styles.actions}>
            {profile && (
              <Button size="sm" variant="secondary" onPress={openProfileSettings}>
                <Button.Label>Profile Settings</Button.Label>
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onPress={() => onEndSession(false)}
            >
              <Button.Label>Sign Out</Button.Label>
            </Button>
          </View>
        </View>

        {profile && (
          <View style={[styles.genresCard, wide && styles.genresWide]}>
            <Text style={styles.title}>Favorite genres</Text>
            {genres.length ? (
              genres.map((genre) => (
                <Text key={genre} style={styles.bodyText}>
                  • {genre}
                </Text>
              ))
            ) : (
              <Text style={styles.bodyText}>No favorite genres yet.</Text>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
  },
  layout: {
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
    gap: 16,
  },
  layoutWide: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  profileCard: {
    backgroundColor: "#807c9f",
    borderRadius: 30,
    padding: 18,
    gap: 14,
  },
  profileWide: {
    flex: 1,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  identity: {
    flex: 1,
    gap: 4,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  displayName: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "600",
  },
  title: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
  bodyText: {
    color: "#ffffff",
    fontSize: 14,
    lineHeight: 20,
  },
  bioBubble: {
    backgroundColor: "#55536a",
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  genresCard: {
    backgroundColor: "#807c9f",
    borderRadius: 18,
    padding: 14,
    gap: 4,
  },
  genresWide: {
    width: 180,
  },
});
