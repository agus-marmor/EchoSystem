import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { EchoButton, EchoChip } from "./EchoUI";
import { saveProfile } from "./api-client";
import { colors } from "./theme";

const usernameRules = "Use 3–30 lowercase letters, numbers, or underscores.";
const fields = [
  { key: "username", label: "Username", hint: usernameRules, autoCapitalize: "none", autoCorrect: false },
  { key: "displayName", label: "Display name", hint: "Use 1–80 characters after trimming spaces." },
  { key: "bio", label: "Bio", maxLength: 500, multiline: true },
  { key: "avatarUrl", label: "Avatar URL", maxLength: 2048, keyboardType: "url", autoCapitalize: "none", autoCorrect: false },
];

const genreOptions = [
  "Pop", "Rock", "Indie", "Alternative", "Electronic", "Hip-Hop",
  "R&B", "Jazz", "Classical", "Metal", "Latin", "Folk",
];

export default function ProfileSettingsScreen({
  profile,
  loading,
  problem,
  onReload,
  onBack,
  onEndSession,
  onProfileChange,
  saveRequest,
  saving,
  onSavingChange,
}) {
  const [edits, setEdits] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const scroll = useRef(null);

  useEffect(() => () => {
    saveRequest.current?.abort();
    saveRequest.current = null;
  }, [saveRequest]);

  const canEdit = !!profile && !loading;
  const genres = profile?.favoriteGenres ?? [];
  const selectedGenres = edits.favoriteGenres ?? genres;
  const selectedKeys = new Set(selectedGenres.map((genre) => genre.toLowerCase()));
  const currentGenreKeys = new Set(genres.map((genre) => genre.toLowerCase()));
  const genreChoices = [
    ...genres,
    ...genreOptions.filter((genre) => !currentGenreKeys.has(genre.toLowerCase())),
  ];

  const changes = {};
  for (const { key } of fields) {
    const value = edits[key]?.trim();
    if (value !== undefined && value !== (profile?.[key] ?? "")) changes[key] = value;
  }
  if (
    selectedGenres.length !== genres.length ||
    selectedGenres.some((genre, index) => genre !== genres[index])
  ) {
    changes.favoriteGenres = selectedGenres;
  }

  const hasChanges = Object.keys(changes).length > 0;

  function changeField(key, value) {
    setEdits((current) => ({
      ...current,
      [key]: value === (profile[key] ?? "") ? undefined : value,
    }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
    setFeedback(null);
  }

  function toggleGenre(genre) {
    const key = genre.toLowerCase();
    setEdits((current) => {
      const selected = current.favoriteGenres ?? genres;
      const remaining = selected.filter((value) => value.toLowerCase() !== key);

      if (remaining.length !== selected.length) {
        return { ...current, favoriteGenres: remaining };
      }
      if (selected.length >= 10) return current;

      return { ...current, favoriteGenres: [...selected, genre] };
    });
    setFeedback(null);
  }

  function reload() {
    if (saveRequest.current) return;

    setFeedback(null);
    setFieldErrors({});
    void onReload();
  }

  async function handleSave() {
    if (saveRequest.current || !canEdit || !hasChanges) return;

    const errors = {};
    if (changes.username !== undefined && !/^[a-z0-9_]{3,30}$/.test(changes.username)) {
      errors.username = usernameRules;
    }
    if (changes.displayName !== undefined && (changes.displayName.length < 1 || changes.displayName.length > 80)) {
      errors.displayName = "Display name must contain 1–80 characters after trimming.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setFeedback({ type: "error", message: "Check the highlighted fields." });
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }

    const controller = new AbortController();
    saveRequest.current = controller;
    onSavingChange(true);
    setFeedback(null);

    try {
      const { profile: updated } = await saveProfile(changes, controller.signal);
      if (controller.signal.aborted) return;

      onProfileChange(updated);
      setEdits({});
      setFeedback({ type: "success", message: "Profile saved." });
      Keyboard.dismiss();
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.status === 401) {
        void onEndSession(true);
        return;
      }

      if (error.status === 409) {
        setFieldErrors({ username: "That username is already taken. Choose a different one." });
        scroll.current?.scrollTo({ y: 0, animated: true });
        return;
      }

      let message = "Could not save your profile. Check your connection and try again.";
      if (error.status === 404) {
        message = "Your profile is unavailable. Reload it and try saving again.";
      } else if (error.status >= 400 && error.status < 500) {
        message = error.message;
      }
      setFeedback({ type: "error", message });
    } finally {
      if (saveRequest.current === controller) {
        saveRequest.current = null;
        onSavingChange(false);
      }
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        ref={scroll}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.navigation}>
          <EchoButton size="sm" emphasis="outline" style={styles.navigationButton} onPress={onBack} isDisabled={saving}>
            Back to profile
          </EchoButton>
          <EchoButton size="sm" emphasis="outline" style={styles.navigationButton} onPress={reload} isDisabled={loading || saving}>
            Reload profile
          </EchoButton>
        </View>
        <Text accessibilityRole="header" style={styles.heading}>Profile Settings</Text>

        {loading && (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.lavender} />
            <Text accessibilityLiveRegion="polite" style={styles.muted}>Loading your profile...</Text>
          </View>
        )}
        {!!problem && (
          <Text accessibilityLiveRegion="polite" style={styles.error}>{problem}</Text>
        )}
        {canEdit && (
          <View style={styles.form}>
            {fields.map(({ key, label, hint, ...inputProps }) => {
              const fieldError = fieldErrors[key];
              return (
                <View key={key} style={styles.field}>
                  <Text style={styles.label}>{label}</Text>
                  <TextInput
                    {...inputProps}
                    accessibilityLabel={label}
                    accessibilityHint={fieldError || hint}
                    value={edits[key] ?? profile[key] ?? ""}
                    onChangeText={(value) => changeField(key, value)}
                    editable={!saving}
                    style={[styles.input, inputProps.multiline && styles.bioInput, fieldError && styles.invalidInput]}
                  />
                  {(fieldError || hint) && (
                    <Text accessibilityLiveRegion={fieldError ? "polite" : "none"} style={fieldError ? styles.error : styles.muted}>
                      {fieldError || hint}
                    </Text>
                  )}
                </View>
              );
            })}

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
          </View>
        )}
      </ScrollView>

      {canEdit && (
        <View style={styles.footer}>
          <View style={styles.footerContent}>
            {!!feedback && (
              <Text accessibilityLiveRegion="polite" style={feedback.type === "error" ? styles.error : styles.success}>
                {feedback.message}
              </Text>
            )}
            <EchoButton style={styles.saveButton} onPress={handleSave} isDisabled={!hasChanges || saving}>
              {saving ? "Saving..." : "Save profile"}
            </EchoButton>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    padding: 16,
    gap: 14,
  },
  navigation: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  navigationButton: { minHeight: 44 },
  heading: { color: colors.text, fontSize: 30, fontWeight: "800" },
  form: {
    padding: 16,
    gap: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  field: { gap: 5 },
  label: { color: colors.text, fontSize: 14, fontWeight: "600" },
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
  invalidInput: { borderColor: colors.error },
  bioInput: { minHeight: 84, textAlignVertical: "top" },
  genres: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  loading: { flexDirection: "row", alignItems: "center", gap: 9 },
  footer: { backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: 1 },
  footerContent: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  saveButton: { minHeight: 44 },
  muted: { color: colors.muted, fontSize: 14 },
  error: { color: colors.error, fontSize: 14 },
  success: { color: colors.lime, fontSize: 14 },
});
