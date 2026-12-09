import React, { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";
import { EchoAvatar, EchoButton, SignalBackdrop } from "./EchoUI";
import { FriendshipActions } from "./FriendsScreen";
import { ReviewCard } from "./ReviewComponents";
import { getProfileReviews, getPublicProfile } from "./api-client";
import { colors } from "./theme";

export default function ListenerScreen({ id, profileId, social, onBack, onOpenListener, onEndSession }) {
  const [listener, setListener] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState({ number: 1 });
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError("");

    async function load() {
      try {
        if (page.number === 1) {
          const { profile } = await getPublicProfile(id, signal);
          if (signal.aborted) return;
          setListener(profile);
        }
        const result = await getProfileReviews(id, page.number, signal);
        if (signal.aborted) return;
        setReviews((current) => {
          if (page.number === 1) return result.reviews;
          const ids = new Set(current.map((review) => review._id));
          return [...current, ...result.reviews.filter((review) => !ids.has(review._id))];
        });
        setHasMore(result.hasMore && page.number < 1000);
      } catch (problem) {
        if (!signal.aborted) setError(problem.message || "Could not load this listener.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [id, page]);

  const relationship = social.items.find((item) =>
    (item.requesterId === profileId && item.recipientId === id) ||
    (item.recipientId === profileId && item.requesterId === id));

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={reviews}
      keyExtractor={(item) => item._id}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.back}>
            <EchoButton size="sm" emphasis="outline" onPress={onBack}>Back</EchoButton>
          </View>
          {listener && (
            <>
              <View style={styles.card}>
                <View style={styles.cover}><SignalBackdrop bright /></View>
                <View style={styles.profile}>
                  <EchoAvatar name={listener.displayName} uri={listener.avatarUrl} size={66} />
                  <View style={styles.identity}>
                    <Text accessibilityRole="header" style={styles.name}>{listener.displayName}</Text>
                    <Text style={styles.muted}>@{listener.username}</Text>
                  </View>
                </View>
                <View style={styles.details}>
                  {!!listener.bio && <Text style={styles.muted}>{listener.bio}</Text>}
                  <Text style={styles.heading}>Favorite genres</Text>
                  <View style={styles.genres}>
                    {listener.favoriteGenres?.length ? listener.favoriteGenres.map((genre) => (
                      <Text key={genre} style={styles.genre}>{genre}</Text>
                    )) : <Text style={styles.muted}>Not selected yet.</Text>}
                  </View>
                  {social.loading && <Text style={styles.muted}>Checking friendship...</Text>}
                  {!!social.error && (
                    <View style={styles.back}>
                      <Text accessibilityLiveRegion="polite" style={styles.error}>{social.error}</Text>
                      <EchoButton size="sm" emphasis="outline" onPress={social.reload}>Retry friendships</EchoButton>
                    </View>
                  )}
                  {!social.loading && !social.error && <FriendshipActions social={social} profileId={profileId}
                    listenerId={id} relationship={relationship} />}
                </View>
              </View>
              <Text accessibilityRole="header" style={styles.heading}>Reviews</Text>
            </>
          )}
        </View>
      }
      renderItem={({ item }) => (
        <ReviewCard review={item} profileId={profileId} onEndSession={onEndSession}
          onOpenListener={onOpenListener}
          onUpdated={(updated) => setReviews((items) => items.map((review) =>
            review._id === updated._id ? { ...review, ...updated } : review))}
          onDeleted={() => setPage({ number: 1 })} />
      )}
      ListEmptyComponent={!loading && !error && listener ? <Text style={styles.muted}>No reviews yet.</Text> : null}
      ListFooterComponent={
        <View style={styles.footer}>
          {loading && <ActivityIndicator accessibilityLabel="Loading listener" color={colors.lavender} />}
          {!loading && error ? (
            <>
              <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>
              <EchoButton size="sm" emphasis="outline" onPress={() => setPage({ number: page.number })}>Try again</EchoButton>
            </>
          ) : null}
          {!loading && !error && hasMore && (
            <EchoButton size="sm" emphasis="outline" onPress={() => setPage({ number: page.number + 1 })}>Load more reviews</EchoButton>
          )}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 16, paddingBottom: 28, gap: 12 },
  header: { gap: 15 },
  back: { alignItems: "flex-start", gap: 6 },
  card: { backgroundColor: colors.surface, borderRadius: 22, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  cover: { height: 85 },
  profile: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  identity: { flex: 1 },
  name: { color: colors.text, fontSize: 25, fontWeight: "800" },
  heading: { color: colors.text, fontSize: 17, fontWeight: "700" },
  details: { gap: 10, padding: 14, paddingTop: 0 },
  genres: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  genre: { color: colors.lavender, backgroundColor: colors.selected, borderRadius: 12, overflow: "hidden", paddingHorizontal: 9, paddingVertical: 4 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  error: { color: colors.error, fontSize: 14 },
  footer: { gap: 10, alignItems: "center" },
});
