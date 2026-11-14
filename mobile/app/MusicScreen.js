import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getCommunityRatings, searchSongs } from "./api-client";
import { EchoButton, EchoChip, SignalBackdrop, SignalWave } from "./EchoUI";
import { ReviewComposer, SongArtwork } from "./ReviewComponents";
import { colors } from "./theme";

const genres = [
  { label: "Indie", query: "indie" },
  { label: "Electronic", query: "electronic" },
  { label: "R&B", query: "rnb" },
  { label: "Rock", query: "rock" },
  { label: "Hip-hop", query: "hip hop" },
];

function SongRow({ song, rating, ratingStatus, onReview }) {
  const seconds = Math.floor(song.durationMs / 1000);
  const duration = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <View style={styles.song}>
      <View style={styles.songTop}>
        <SongArtwork url={song.artworkUrl} title={song.title} />
        <View style={styles.songInfo}>
          <Text style={styles.songTitle} numberOfLines={2}>{song.title}</Text>
          <Text style={styles.detail} numberOfLines={1}>{song.artist}</Text>
          <Text style={styles.detail} numberOfLines={1}>{song.album}</Text>
        </View>
        <Text style={styles.detail}>{duration}{song.explicit ? " · E" : ""}</Text>
      </View>
      <View style={styles.songActions}>
        {rating && rating.count > 0 ? (
          <Text style={styles.score}>★ {rating.score}% · {rating.count} {rating.count === 1 ? "review" : "reviews"}</Text>
        ) : rating ? (
          <Text style={styles.detail}>No community ratings yet</Text>
        ) : (
          <Text style={styles.detail}>
            {ratingStatus === "error" ? "Rating unavailable" : "Checking community rating…"}
          </Text>
        )}
        <EchoButton size="sm" emphasis="outline" onPress={() => onReview(song)}>Review</EchoButton>
      </View>
    </View>
  );
}

export default function MusicScreen({ onEndSession }) {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState({ query: "indie", page: 1 });
  const [songs, setSongs] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ratings, setRatings] = useState({});
  const [ratingStatus, setRatingStatus] = useState("loading");
  const [ratingVersion, setRatingVersion] = useState(0);
  const [reviewSong, setReviewSong] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    async function loadPage() {
      try {
        const result = await searchSongs(search.query, search.page, controller.signal);
        if (controller.signal.aborted) return;

        setSongs((previous) => {
          if (search.page === 1) return result.tracks;
          const tracks = new Map(previous.map((song) => [song.trackId, song]));
          for (const song of result.tracks) tracks.set(song.trackId, song);
          return [...tracks.values()];
        });
        setHasMore(result.hasMore && search.page < 1000);
      } catch (error) {
        if (controller.signal.aborted) return;
        setError(error.status ? error.message : "Could not load songs. Check your connection.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadPage();
    return () => controller.abort();
  }, [search]);

  useEffect(() => {
    if (!songs.length) return;

    const controller = new AbortController();
    setRatingStatus("loading");
    getCommunityRatings(songs.map((song) => song.trackId), controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRatings(result);
        setRatingStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setRatingStatus("error");
      });

    return () => controller.abort();
  }, [songs, ratingVersion]);

  function submit(query) {
    const term = query.trim();
    if (!term) return;

    Keyboard.dismiss();
    setInput(term);
    setSongs([]);
    setRatings({});
    setReviewSong(null);
    setHasMore(false);
    setLoading(true);
    setSearch({ query: term, page: 1 });
  }

  function loadMore() {
    setLoading(true);
    setSearch({ ...search, page: search.page + 1 });
  }

  return (
    <FlatList
      style={styles.screen}
      data={songs}
      keyExtractor={(song) => song.trackId}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      renderItem={({ item }) => (
        <>
          <SongRow
            song={item}
            rating={ratings[item.trackId]}
            ratingStatus={ratingStatus}
            onReview={setReviewSong}
          />
          {reviewSong?.trackId === item.trackId && (
            <View style={styles.composer}>
              <ReviewComposer
                key={item.trackId}
                initialSong={item}
                onEndSession={onEndSession}
                onClose={() => setReviewSong(null)}
                onCreated={() => {
                  setReviewSong(null);
                  setRatingVersion((value) => value + 1);
                }}
              />
            </View>
          )}
        </>
      )}
      ListHeaderComponent={
        <View style={styles.hero}>
          <SignalBackdrop />
          <Text accessibilityRole="header" style={styles.title}>
            Find your next{"\n"}<Text style={styles.accent}>obsession.</Text>
          </Text>
          <Text style={styles.heroDescription}>
            Explore artists, discover new sounds and find your people.
          </Text>
          <View style={styles.searchField}>
            <Ionicons name="search-outline" size={19} color={colors.lavender} />
            <TextInput
              accessibilityLabel="Song, artist or album"
              placeholder="Search songs or artists..."
              placeholderTextColor={colors.muted}
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => submit(input)}
              returnKeyType="search"
              maxLength={100}
              style={styles.input}
            />
          </View>
          <EchoButton onPress={() => submit(input)} isDisabled={!input.trim()}>Search music</EchoButton>
          <View style={styles.genres}>
            {genres.map(({ label, query }) => (
              <EchoChip
                key={query}
                label={label}
                selected={search.query.toLowerCase() === query}
                onPress={() => submit(query)}
              />
            ))}
          </View>
          <SignalWave />
        </View>
      }
      ListEmptyComponent={!loading && !error ? (
        <Text style={styles.detail}>No matching songs.</Text>
      ) : null}
      ListFooterComponent={
        <View style={styles.footer}>
          {loading && <ActivityIndicator accessibilityLabel="Loading songs" color={colors.lavender} />}
          {!loading && !!error && (
            <>
              <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>
              <EchoButton size="sm" emphasis="outline" onPress={() => setSearch({ ...search })}>Try again</EchoButton>
            </>
          )}
          {!loading && !error && hasMore && (
            <EchoButton size="sm" emphasis="outline" onPress={loadMore}>Load more</EchoButton>
          )}
        </View>
      }
    />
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
  title: {
    color: colors.text,
    fontSize: 38,
    fontWeight: "800",
    letterSpacing: -1.3,
  },
  accent: {
    color: colors.lavender,
  },
  heroDescription: {
    color: colors.muted,
    lineHeight: 21,
    fontSize: 15,
  },
  searchField: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 12,
    borderColor: colors.strongBorder,
    borderWidth: 1,
    backgroundColor: colors.field,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingVertical: 7,
    color: colors.text,
    fontSize: 16,
  },
  genres: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  song: {
    padding: 12,
    gap: 10,
    borderRadius: 14,
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.surface,
  },
  songTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  songInfo: {
    flex: 1,
    gap: 2,
  },
  songTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  songActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  detail: {
    color: colors.muted,
    fontSize: 13,
  },
  score: {
    color: colors.lime,
    fontWeight: "700",
    fontSize: 13,
    flexShrink: 1,
  },
  composer: {
    padding: 14,
    marginTop: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  footer: {
    alignItems: "center",
    gap: 8,
  },
  error: {
    color: colors.error,
  },
});
