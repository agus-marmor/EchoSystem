import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getSurpriseTrack } from "./api-client";
import { EchoButton, SignalWave } from "./EchoUI";
import GenreChips from "./GenreChips";
import { DEFAULT_GENRE, GENRES } from "./genres";
import { ReviewComposer, SongArtwork } from "./ReviewComponents";
import { colors } from "./theme";

export default function ShuffleScreen({ onEndSession }) {
  const [genre, setGenre] = useState(DEFAULT_GENRE);
  const [choosingGenre, setChoosingGenre] = useState(false);
  const [track, setTrack] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [writingReview, setWritingReview] = useState(false);
  const request = useRef(null);
  const genreLabel = GENRES.find(({ value }) => value === genre).label;

  useEffect(() => () => request.current?.abort(), []);

  async function shuffle() {
    if (request.current || writingReview) return;

    const controller = new AbortController();
    request.current = controller;
    setChoosingGenre(false);
    setLoading(true);
    setTrack(null);
    setMessage("");
    setError("");

    try {
      const song = await getSurpriseTrack(genre, controller.signal);
      if (controller.signal.aborted) return;

      if (song) {
        setTrack(song);
      } else {
        setError("The selected track could not be verified. Try again.");
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(error.status ? error.message : "Could not find a song. Try again.");
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>THE DISCOVERY GAME</Text>
        <Text accessibilityRole="header" style={styles.title}>
          Find a hidden <Text style={styles.accent}>frequency.</Text>
        </Text>
        <Text style={styles.detail}>Pick a genre and find a song nobody has reviewed on EchoSystem yet.</Text>
      </View>
      <View style={styles.radio}>
        <View style={styles.radioHeading}>
          <Text style={styles.eyebrow}>ECHOSYSTEM STEREO</Text>
          <Text style={styles.eyebrow}>● ON AIR</Text>
        </View>
        <View style={styles.stereo}>
          <View style={styles.speaker} />
          <View style={styles.display} accessibilityLiveRegion="polite">
            <Ionicons name="musical-notes" size={25} color={colors.lime} accessible={false} />
            <Text style={styles.displayLabel}>{loading ? "Searching…" : track ? "Track found" : "Ready to shuffle"}</Text>
            <Text style={styles.nowPlaying}>{track?.title || "A surprise is waiting"}</Text>
            {track && <Text style={styles.detail}>{track.artist}</Text>}
          </View>
          <View style={styles.speaker} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Choose genre, ${genreLabel}`}
          accessibilityState={{ expanded: choosingGenre, disabled: loading || writingReview }}
          disabled={loading || writingReview}
          onPress={() => setChoosingGenre((open) => !open)}
          style={styles.genreButton}
        >
          <Text style={styles.detail}>Choose your genre</Text>
          <Text style={styles.genreLabel}>{genreLabel}</Text>
          <Ionicons name={choosingGenre ? "chevron-up" : "chevron-down"} size={16} color={colors.lavender} />
        </Pressable>
        {choosingGenre && (
          <GenreChips selected={genre} onChoose={(value) => {
            if (value !== genre) {
              setTrack(null);
              setError("");
              setMessage("");
            }
            setGenre(value);
            setChoosingGenre(false);
          }} />
        )}
        <EchoButton emphasis="lime" onPress={() => void shuffle()} isDisabled={loading || writingReview}>
          {loading ? "Shuffling..." : "Surprise me"}
        </EchoButton>
        <SignalWave />
      </View>

      {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
      {!!message && <Text style={styles.success} accessibilityLiveRegion="polite">{message}</Text>}

      {track && (
        <View style={styles.result}>
          {writingReview ? (
            <ReviewComposer
              key={track.trackId}
              initialSong={track}
              onClose={() => setWritingReview(false)}
              onEndSession={onEndSession}
              onCreated={() => {
                setWritingReview(false);
                setTrack(null);
                setMessage("Review posted.");
              }}
            />
          ) : (
            <>
              <View style={styles.track}>
                <SongArtwork key={track.trackId} url={track.artworkUrl} title={track.title} />
                <View style={styles.trackInfo}>
                  <Text style={styles.trackTitle}>{track.title}</Text>
                  <Text style={styles.detail}>{track.artist}</Text>
                </View>
              </View>
              <EchoButton onPress={() => setWritingReview(true)}>Be the first to review</EchoButton>
            </>
          )}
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
    gap: 12,
  },
  intro: { gap: 8, paddingVertical: 8 },
  eyebrow: { color: colors.lime, fontSize: 11, letterSpacing: 1.2, fontWeight: "700" },
  title: {
    color: colors.text,
    fontSize: 36,
    fontWeight: "800",
    letterSpacing: -1.2,
  },
  detail: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  accent: { color: colors.lavender },
  radio: {
    padding: 16, gap: 14, borderRadius: 26, borderWidth: 3,
    borderColor: colors.strongBorder, backgroundColor: colors.selected,
  },
  radioHeading: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 6 },
  stereo: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  speaker: {
    width: "12%", maxWidth: 64, aspectRatio: 1, borderRadius: 80, borderWidth: 5,
    borderColor: colors.strongBorder, backgroundColor: colors.background,
  },
  display: {
    flex: 1, minWidth: 0, minHeight: 110, alignItems: "center", justifyContent: "center",
    gap: 4, padding: 8, borderWidth: 1, borderColor: colors.strongBorder,
    backgroundColor: colors.background, borderRadius: 12,
  },
  displayLabel: { color: colors.lavender, textAlign: "center", fontSize: 12, fontWeight: "700" },
  nowPlaying: { color: colors.text, textAlign: "center", fontSize: 16, fontWeight: "700" },
  genreButton: {
    minHeight: 48, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7, padding: 10,
    borderRadius: 12, borderWidth: 1, borderColor: colors.strongBorder, backgroundColor: colors.field,
  },
  genreLabel: { flexGrow: 1, color: colors.text, textAlign: "right", fontWeight: "600" },
  result: {
    padding: 15,
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
  },
  track: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  trackInfo: {
    flex: 1,
  },
  trackTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  error: {
    color: colors.error,
  },
  success: {
    color: colors.lime,
  },
});
