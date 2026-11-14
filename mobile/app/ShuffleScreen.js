import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getSurpriseTrack } from "./api-client";
import { EchoButton, EchoChip, SignalBackdrop, SignalWave } from "./EchoUI";
import { ReviewComposer, SongArtwork } from "./ReviewComponents";
import { colors } from "./theme";

const genres = [
  ["indie", "Indie"],
  ["rock", "Rock"],
  ["pop", "Pop"],
  ["electronic", "Electronic"],
  ["hip hop", "Hip-hop"],
  ["rnb", "R&B"],
  ["jazz", "Jazz"],
  ["metal", "Metal"],
  ["latin", "Latin"],
  ["classical", "Classical"],
  ["folk", "Folk"],
];

export default function ShuffleScreen({ onEndSession }) {
  const [genre, setGenre] = useState("indie");
  const [track, setTrack] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [writingReview, setWritingReview] = useState(false);
  const request = useRef(null);

  useEffect(() => () => request.current?.abort(), []);

  async function shuffle() {
    if (request.current) return;

    const controller = new AbortController();
    request.current = controller;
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
      <View style={styles.hero}>
        <SignalBackdrop />
        <View style={styles.icon}>
          <Ionicons name="shuffle" size={30} color={colors.lime} />
        </View>
        <Text accessibilityRole="header" style={styles.title}>Echo Shuffle</Text>
        <Text style={styles.detail}>Pick a genre and find a song nobody has reviewed on EchoSystem yet.</Text>
        <View style={styles.genres}>
          {genres.map(([id, label]) => (
            <EchoChip
              key={id}
              label={label}
              disabled={loading || writingReview}
              selected={id === genre}
              onPress={() => setGenre(id)}
            />
          ))}
        </View>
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
  hero: {
    overflow: "hidden",
    padding: 19,
    gap: 13,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.strongBorder,
    backgroundColor: colors.surface,
  },
  icon: {
    width: 55,
    height: 55,
    backgroundColor: colors.selected,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: colors.lavender,
    fontSize: 36,
    fontWeight: "800",
    letterSpacing: -1.2,
  },
  detail: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  genres: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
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
