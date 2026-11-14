import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EchoAvatar, EchoButton, EchoChip, SignalBackdrop } from "./EchoUI";
import { colors } from "./theme";
import { saveProfile } from "./api-client";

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

export default function ProfileScreen({
  account,
  problem,
  onRetry,
  onEndSession,
  onProfileChange,
  onViewReviews,
  onWriteReview,
}) {
  const [draft, setDraft] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const saveRequest = useRef(null);

  useEffect(() => () => saveRequest.current?.abort(), []);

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

      onProfileChange(result.profile);
      setDraft(null);
    } catch (error) {
      if (controller.signal.aborted) return;

      if (error.status === 401) {
        void onEndSession(true);
        return;
      }
      if (error.status === 404) {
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
      style={styles.screen}
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.heading}>My Profile</Text>
        <Text style={styles.muted}>Share your taste and connect through music.</Text>
      </View>

      <View style={styles.profileCard}>
        {profile && (
          <>
            <View style={styles.cover}>
              <SignalBackdrop bright />
            </View>
            <View style={styles.identityRow}>
              <View style={styles.avatarFrame}>
                <EchoAvatar name={displayName} uri={profile.avatarUrl} size={72} />
              </View>
              <View style={styles.identity}>
                <Text style={styles.displayName}>{displayName}</Text>
                <Text style={styles.muted}>@{profile.username}</Text>
              </View>
            </View>
          </>
        )}

        <View style={styles.cardBody}>
          {loading && (
            <View style={styles.row}>
              <ActivityIndicator color={colors.lavender} />
              <Text style={styles.muted}>Loading your profile...</Text>
            </View>
          )}

          {message && (
            <>
              <Text style={styles.error} accessibilityLiveRegion="polite">{message}</Text>
              <EchoButton size="sm" emphasis="outline" onPress={onRetry}>Try again</EchoButton>
            </>
          )}

          {profile && !draft && (
            <>
              <Text style={styles.muted}>
                {profile.bio || "No bio yet. Tell people about your music taste."}
              </Text>
              {genres.length ? (
                <View style={styles.genres}>
                  {genres.map((genre) => (
                    <Text key={genre} style={styles.genreTag}>{genre}</Text>
                  ))}
                </View>
              ) : (
                <Text style={styles.muted}>Add your favorite genres to personalize your profile.</Text>
              )}
              <EchoButton style={styles.editButton} onPress={editProfile}>Edit profile</EchoButton>
            </>
          )}

          {draft && (
            <View style={styles.editor}>
              {fields.map(({ key, label, ...inputProps }) => (
                <View key={key} style={styles.field}>
                  <Text style={styles.label}>{label}</Text>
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

              <Text style={styles.label}>Favorite genres ({selectedGenres.length}/10)</Text>
              <View style={styles.genres}>
                {genreChoices.map((genre) => {
                  const selected = selectedKeys.has(genre.toLowerCase());
                  return (
                    <EchoChip
                      key={genre}
                      label={genre}
                      selected={selected}
                      disabled={saving || (!selected && selectedGenres.length >= 10)}
                      onPress={() => toggleGenre(genre)}
                    />
                  );
                })}
              </View>

              {!!saveError && (
                <Text style={styles.error} accessibilityLiveRegion="polite">{saveError}</Text>
              )}

              <View style={styles.actions}>
                <EchoButton size="sm" onPress={handleSave} isDisabled={saving}>
                  {saving ? "Saving..." : "Save profile"}
                </EchoButton>
                <EchoButton size="sm" emphasis="outline" onPress={() => setDraft(null)} isDisabled={saving}>
                  Cancel
                </EchoButton>
              </View>
            </View>
          )}
        </View>
      </View>

      {profile && !draft && (
        <View style={styles.reviewsCard}>
          <Ionicons name="chatbubbles-outline" size={22} color={colors.lavender} />
          <Text accessibilityRole="header" style={styles.sectionTitle}>My reviews and comments</Text>
          <Text style={styles.muted}>Read your reviews and open their comment threads.</Text>
          <View style={styles.actions}>
            <EchoButton size="sm" emphasis="outline" onPress={onViewReviews}>My reviews</EchoButton>
            <EchoButton size="sm" onPress={onWriteReview}>Review a song</EchoButton>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    padding: 16,
    paddingBottom: 28,
    gap: 16,
  },
  intro: {
    gap: 5,
  },
  heading: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -0.75,
  },
  profileCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 22,
    overflow: "hidden",
  },
  cover: {
    height: 112,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    paddingHorizontal: 14,
  },
  avatarFrame: {
    alignSelf: "flex-start",
    marginTop: -26,
    padding: 3,
    borderRadius: 39,
    backgroundColor: colors.surface,
  },
  identity: {
    flex: 1,
    paddingTop: 10,
    gap: 3,
  },
  cardBody: {
    padding: 16,
    gap: 12,
  },
  displayName: {
    color: colors.text,
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.45,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "700",
  },
  muted: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  label: {
    color: colors.text,
    fontSize: 14,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  editButton: {
    alignSelf: "flex-start",
  },
  genres: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  genreTag: {
    color: colors.lavender,
    backgroundColor: colors.selected,
    fontSize: 13,
    borderRadius: 14,
    overflow: "hidden",
    paddingVertical: 6,
    paddingHorizontal: 11,
  },
  editor: {
    gap: 12,
  },
  field: {
    gap: 5,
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
  bioInput: {
    minHeight: 84,
    textAlignVertical: "top",
  },
  reviewsCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 9,
  },
  error: {
    color: colors.error,
    fontSize: 14,
  },
});
