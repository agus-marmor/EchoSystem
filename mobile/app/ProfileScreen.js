import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { Avatar, Button } from "heroui-native";
import { loadAccount, saveProfile } from "./api-client";

const fields = [
  { key: "displayName", label: "Display name", maxLength: 80 },
  { key: "username", label: "Username", maxLength: 30, autoCapitalize: "none", autoCorrect: false },
  { key: "bio", label: "Bio", maxLength: 500, multiline: true },
  { key: "avatarUrl", label: "Avatar URL", maxLength: 2048, keyboardType: "url", autoCapitalize: "none", autoCorrect: false },
];

const genreOptions = [
  "Pop", "Rock", "Indie", "Alternative", "Electronic", "Hip-Hop",
  "R&B", "Jazz", "Classical", "Metal", "Latin", "Folk",
];

export default function ProfileScreen({ onEndSession, onProfileChange }) {
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const [account, setAccount] = useState(null);
  const [problem, setProblem] = useState(null);
  const [requestVersion, setRequestVersion] = useState(0);
  const [draft, setDraft] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const saveRequest = useRef(null);

  useEffect(() => () => saveRequest.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();

    async function getProfile() {
      try {
        const result = await loadAccount(controller.signal);
        if (!controller.signal.aborted) {
          setAccount(result);
          onProfileChange(result.profile);
        }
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
  }, [onEndSession, onProfileChange, requestVersion]);

  function retry() {
    setAccount(null);
    setProblem(null);
    setRequestVersion((version) => version + 1);
  }

  function editProfile() {
    setSaveError("");
    setDraft({
      displayName: profile.displayName,
      username: profile.username,
      bio: profile.bio ?? "",
      avatarUrl: profile.avatarUrl ?? "",
      favoriteGenres: profile.favoriteGenres ?? [],
    });
  }

  function toggleGenre(genre) {
    const key = genre.toLowerCase();
    setDraft((current) => {
      const selected = current.favoriteGenres;
      const remaining = selected.filter((value) => value.toLowerCase() !== key);

      if (remaining.length !== selected.length) {
        return { ...current, favoriteGenres: remaining };
      }
      if (selected.length >= 10) return current;

      return { ...current, favoriteGenres: [...selected, genre] };
    });
  }

  async function handleSave() {
    if (saveRequest.current) return;

    const changes = {};
    for (const { key } of fields) {
      if (draft[key] !== (profile[key] ?? "")) changes[key] = draft[key];
    }
    if (
      draft.favoriteGenres.length !== genres.length ||
      draft.favoriteGenres.some((genre, index) => genre !== genres[index])
    ) {
      changes.favoriteGenres = draft.favoriteGenres;
    }
    if (Object.keys(changes).length === 0) {
      setDraft(null);
      return;
    }

    const controller = new AbortController();
    saveRequest.current = controller;
    setSaving(true);
    setSaveError("");

    try {
      const result = await saveProfile(changes, controller.signal);
      if (controller.signal.aborted) return;

      setAccount((current) => ({ ...current, profile: result.profile }));
      onProfileChange(result.profile);
      setDraft(null);
    } catch (error) {
      if (controller.signal.aborted) return;

      if (error.status === 401) {
        void onEndSession(true);
        return;
      }
      if (error.status === 404) {
        setAccount((current) => ({ ...current, profile: null }));
        onProfileChange(null);
        setDraft(null);
        return;
      }

      setSaveError(
        error.status >= 400 && error.status < 500
          ? error.message
          : "Could not save your profile. Please try again.",
      );
    } finally {
      saveRequest.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  const user = account?.user;
  const profile = account?.profile;
  const displayName = profile?.displayName || user?.name || "";
  const genres = profile?.favoriteGenres ?? [];
  const selectedGenres = draft?.favoriteGenres ?? [];
  const selectedKeys = new Set(selectedGenres.map((genre) => genre.toLowerCase()));
  const currentGenreKeys = new Set(genres.map((genre) => genre.toLowerCase()));
  const genreChoices = [
    ...genres,
    ...genreOptions.filter((genre) => !currentGenreKeys.has(genre.toLowerCase())),
  ];
  const loading = !account && !problem;
  const message =
    problem || (account && !profile
      ? "Your profile is unavailable. Try again or sign out and sign back in."
      : null);

  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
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

              {profile.bio && !draft ? (
                <View style={styles.bioBubble}>
                  <Text style={styles.bodyText}>{profile.bio}</Text>
                </View>
              ) : null}

              <Text style={styles.bodyText}>{user?.email}</Text>
            </>
          )}

          {draft && (
            <View style={styles.editor}>
              {fields.map(({ key, label, ...inputProps }) => (
                <View key={key} style={styles.field}>
                  <Text style={styles.bodyText}>{label}</Text>
                  <TextInput
                    {...inputProps}
                    accessibilityLabel={label}
                    value={draft[key]}
                    onChangeText={(value) => setDraft((current) => ({ ...current, [key]: value }))}
                    editable={!saving}
                    style={[styles.input, inputProps.multiline && styles.bioInput]}
                  />
                </View>
              ))}

              <Text style={styles.bodyText}>Favorite genres ({selectedGenres.length}/10)</Text>
              <View style={styles.genreChoices}>
                {genreChoices.map((genre) => {
                  const selected = selectedKeys.has(genre.toLowerCase());
                  const disabled = saving || (!selected && selectedGenres.length >= 10);

                  return (
                    <Pressable
                      key={genre}
                      accessibilityRole="button"
                      accessibilityState={{ selected, disabled }}
                      disabled={disabled}
                      onPress={() => toggleGenre(genre)}
                      style={[styles.genreChoice, selected && styles.genreSelected]}
                    >
                      <Text style={styles.bodyText}>{genre}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {!!saveError && (
                <Text style={styles.saveError} accessibilityLiveRegion="polite">
                  {saveError}
                </Text>
              )}
            </View>
          )}

          <View style={styles.actions}>
            {draft ? (
              <>
                <Button size="sm" onPress={handleSave} isDisabled={saving}>
                  <Button.Label>{saving ? "Saving..." : "Save profile"}</Button.Label>
                </Button>
                <Button size="sm" variant="secondary" onPress={() => setDraft(null)} isDisabled={saving}>
                  <Button.Label>Cancel</Button.Label>
                </Button>
              </>
            ) : (
              <>
                {profile && (
                  <Button size="sm" variant="secondary" onPress={editProfile}>
                    <Button.Label>Profile Settings</Button.Label>
                  </Button>
                )}
                <Button size="sm" variant="secondary" onPress={() => onEndSession(false)}>
                  <Button.Label>Sign Out</Button.Label>
                </Button>
              </>
            )}
          </View>
        </View>

        {profile && !draft && (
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
  editor: {
    gap: 12,
  },
  field: {
    gap: 4,
  },
  input: {
    minHeight: 44,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#292637",
    color: "#ffffff",
    fontSize: 16,
  },
  bioInput: {
    minHeight: 84,
    textAlignVertical: "top",
  },
  genreChoices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  genreChoice: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: "#534d69",
  },
  genreSelected: {
    backgroundColor: "#292637",
  },
  saveError: {
    color: "#ffe3e8",
    fontSize: 14,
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
