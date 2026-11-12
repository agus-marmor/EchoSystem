import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Button } from "heroui-native";
import { searchSongs } from "./api-client";

const genres = [
  { label: "Indie", query: "indie" },
  { label: "Electronic", query: "electronic" },
  { label: "R&B", query: "rnb" },
  { label: "Rock", query: "rock" },
  { label: "Hip-hop", query: "hip hop" },
];

function SongRow({ song }) {
  const [artworkUnavailable, setArtworkUnavailable] = useState(false);
  const seconds = Math.floor(song.durationMs / 1000);
  const duration = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <View style={styles.song}>
      <View style={styles.artwork}>
        {song.artworkUrl && !artworkUnavailable ? (
          <Image
            accessibilityLabel={`Cover of ${song.album}`}
            source={{ uri: song.artworkUrl }}
            onError={() => setArtworkUnavailable(true)}
            style={styles.artworkImage}
          />
        ) : (
          <Text style={styles.placeholder}>♪</Text>
        )}
      </View>
      <View style={styles.songInfo}>
        <Text style={styles.songTitle} numberOfLines={2}>{song.title}</Text>
        <Text style={styles.detail} numberOfLines={1}>{song.artist}</Text>
        <Text style={styles.detail} numberOfLines={1}>{song.album}</Text>
        {song.explicit && <Text style={styles.detail}>Explicit</Text>}
      </View>
      <Text style={styles.detail}>{duration}</Text>
    </View>
  );
}

export default function MusicScreen() {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState({ query: "indie", page: 1 });
  const [songs, setSongs] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  function submit(query) {
    const term = query.trim();
    if (!term) return;

    Keyboard.dismiss();
    setInput(term);
    setSongs([]);
    setHasMore(false);
    setLoading(true);
    setSearch({ query: term, page: 1 });
  }

  function loadMore() {
    setLoading(true);
    setSearch({ ...search, page: search.page + 1 });
  }

  return (
    <View style={styles.screen}>
      <View style={styles.controls}>
        <Text style={styles.title}>Search songs</Text>
        <View style={styles.searchRow}>
          <TextInput
            accessibilityLabel="Song, artist or album"
            placeholder="Song, artist or album"
            placeholderTextColor="#c4bfd0"
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => submit(input)}
            returnKeyType="search"
            maxLength={100}
            style={styles.input}
          />
          <Button
            size="sm"
            onPress={() => submit(input)}
            isDisabled={!input.trim()}
          >
            <Button.Label>Search</Button.Label>
          </Button>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.genres}
        >
          {genres.map((genre) => {
            const selected = search.query.toLowerCase() === genre.query;

            return (
              <Pressable
                key={genre.query}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => submit(genre.query)}
                style={[styles.genre, selected && styles.genreSelected]}
              >
                <Text style={styles.genreLabel}>{genre.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={songs}
        keyExtractor={(song) => song.trackId}
        renderItem={({ item }) => <SongRow song={item} />}
        contentContainerStyle={styles.results}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={!loading && !error ? (
          <Text style={styles.detail}>No matching songs.</Text>
        ) : null}
        ListFooterComponent={
          <View style={styles.footer}>
            {loading && <ActivityIndicator accessibilityLabel="Loading songs" color="#ffffff" />}
            {!loading && error && (
              <>
                <Text style={styles.detail} accessibilityLiveRegion="polite">{error}</Text>
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => setSearch({ ...search })}
                >
                  <Button.Label>Try again</Button.Label>
                </Button>
              </>
            )}
            {!loading && !error && hasMore && (
              <Button size="sm" variant="secondary" onPress={loadMore}>
                <Button.Label>Load more</Button.Label>
              </Button>
            )}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  controls: {
    padding: 16,
    gap: 12,
  },
  title: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "600",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 44,
    backgroundColor: "#282434",
    borderRadius: 10,
    paddingHorizontal: 12,
    color: "#ffffff",
    fontSize: 16,
  },
  genres: {
    gap: 8,
  },
  genre: {
    backgroundColor: "#2f2b3b",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 16,
  },
  genreSelected: {
    backgroundColor: "#675f8a",
  },
  genreLabel: {
    color: "#ffffff",
    fontSize: 14,
  },
  results: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 10,
  },
  song: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#25212e",
  },
  artwork: {
    width: 54,
    height: 54,
    borderRadius: 8,
    backgroundColor: "#4a4260",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  artworkImage: {
    width: "100%",
    height: "100%",
  },
  placeholder: {
    color: "#ddd6fa",
    fontSize: 26,
  },
  songInfo: {
    flex: 1,
    gap: 3,
  },
  songTitle: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
  detail: {
    color: "#ddd6e5",
    fontSize: 13,
  },
  footer: {
    alignItems: "center",
    gap: 8,
    paddingTop: 8,
  },
});
