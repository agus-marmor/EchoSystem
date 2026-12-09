import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EchoButton, EchoChip } from "./EchoUI";
import { colors } from "./theme";
import { getCommunityFeed, getFriendsFeed, getProfileReviews } from "./api-client";
import { ReviewCard, ReviewComposer } from "./ReviewComponents";
import { FriendCircle } from "./FriendsScreen";
import GenreChips from "./GenreChips";

const sortOptions = [
  { id: "newest", label: "Newest first" },
  { id: "highest", label: "Highest rated" },
  { id: "lowest", label: "Lowest rated" },
];

export default function HomeScreen({
  profileId,
  onEndSession,
  onDiscover,
  social,
  onOpenFriends,
  onOpenListener,
  startWithMyReviews = false,
  startReview = false,
}) {
  const [feedMode, setFeedMode] = useState(startWithMyReviews ? "mine" : "community");
  const [requestPage, setRequestPage] = useState({ number: 1 });
  const [reviews, setReviews] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("newest");
  const [showComposer, setShowComposer] = useState(startReview);
  const [showSort, setShowSort] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const page = requestPage.number;

    setLoading(true);
    setError("");

    async function loadReviews() {
      try {
        const result = feedMode === "mine"
          ? await getProfileReviews(profileId, page, signal)
          : await (feedMode === "friends" ? getFriendsFeed : getCommunityFeed)(page, signal);
        if (signal.aborted) return;

        setReviews((previous) => {
          if (page === 1) return result.reviews;

          const loaded = new Set(previous.map((review) => review._id));
          return [...previous, ...result.reviews.filter((review) => !loaded.has(review._id))];
        });
        setHasMore(result.hasMore && page < 1000);
      } catch (problem) {
        if (signal.aborted) return;
        if (problem.status === 401) void onEndSession(true);
        else setError(problem.message || "Could not load reviews. Try again.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    if (feedMode === "mine" && !profileId) {
      setReviews([]);
      setHasMore(false);
      setLoading(false);
    } else {
      void loadReviews();
    }

    return () => controller.abort();
  }, [feedMode, profileId, requestPage, onEndSession]);

  function selectFeed(mode) {
    if (mode === feedMode) return;
    setFeedMode(mode);
    setReviews([]);
    setHasMore(false);
    setLoading(true);
    setRequestPage({ number: 1 });
  }

  function changePage(number) {
    setLoading(true);
    setRequestPage({ number });
  }

  function handleCreated() {
    setShowComposer(false);
    setFilter("");
    changePage(1);
  }

  const currentSort = sortOptions.find(({ id }) => id === sort);
  const search = filter.trim().toLowerCase();
  const visibleReviews = reviews.filter((review) => [
    review.text,
    review.author?.displayName,
    review.author?.username,
    review.song?.title,
    review.song?.artist?.name,
  ].some((value) => (value ?? "").toLowerCase().includes(search)));

  if (sort === "highest") visibleReviews.sort((a, b) => b.rating - a.rating);
  if (sort === "lowest") visibleReviews.sort((a, b) => a.rating - b.rating);

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.list}
      data={visibleReviews}
      keyExtractor={(review) => review._id}
      renderItem={({ item }) => (
        <ReviewCard
          review={item}
          profileId={profileId}
          onEndSession={onEndSession}
          onOpenListener={onOpenListener}
          onUpdated={(updated) => setReviews((items) => items.map((old) =>
            old._id === updated._id ? { ...old, ...updated } : old
          ))}
          onDeleted={() => {
            setReviews((items) => items.filter((review) => review._id !== item._id));
            if (hasMore) changePage(1);
          }}
        />
      )}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      refreshing={loading && requestPage.number === 1 && reviews.length > 0}
      onRefresh={() => changePage(1)}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.headline}>
              The conversation starts <Text style={styles.highlight}>here.</Text>
            </Text>
            <Text style={styles.muted}>
              Share reviews and join the conversation about the music you love.
            </Text>
          </View>

          <View style={styles.section}>
            {showComposer ? (
              <ReviewComposer
                onClose={() => setShowComposer(false)}
                onCreated={handleCreated}
                onEndSession={onEndSession}
              />
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Write a review"
                onPress={() => setShowComposer(true)}
                style={styles.composerButton}
              >
                <Text style={styles.composerPrompt}>What have you been listening to?</Text>
                <Text style={styles.composerAction}>+ Review</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.filters}>
            <Text accessibilityRole="header" style={styles.heading}>
              {{ community: "Community reviews", mine: "My reviews", friends: "Friends’ reviews" }[feedMode]}
            </Text>
            <View style={styles.row}>
              <EchoChip
                label="Community"
                selected={feedMode === "community"}
                onPress={() => selectFeed("community")}
              />
              <EchoChip
                label="Me"
                selected={feedMode === "mine"}
                disabled={!profileId}
                onPress={() => selectFeed("mine")}
              />
              <EchoChip label="Friends" selected={feedMode === "friends"}
                disabled={!profileId} onPress={() => selectFeed("friends")} />
            </View>
            <View style={styles.filterField}>
              <Ionicons name="search-outline" size={18} color={colors.lavender} />
              <TextInput
                accessibilityLabel="Filter loaded reviews"
                placeholder="Search reviews, songs or artists..."
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                value={filter}
                onChangeText={setFilter}
                style={styles.input}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sort reviews. ${currentSort.label}`}
              accessibilityState={{ expanded: showSort }}
              onPress={() => setShowSort((open) => !open)}
              style={styles.sortButton}
            >
              <Text style={styles.sortText}>{currentSort.label}</Text>
              <Ionicons name={showSort ? "chevron-up" : "chevron-down"} size={16} color={colors.muted} />
            </Pressable>
            {showSort && (
              <View style={styles.row}>
                {sortOptions.map(({ id, label }) => (
                  <EchoChip key={id} label={label} selected={sort === id} onPress={() => {
                    setSort(id);
                    setShowSort(false);
                  }} />
                ))}
              </View>
            )}
          </View>
        </View>
      }
      ListEmptyComponent={!loading && !error ? (
        <View style={styles.empty}>
          <Ionicons name="musical-notes-outline" size={32} color={colors.lavender} />
          <Text style={styles.emptyTitle}>
            {reviews.length
              ? "No matching reviews"
              : { community: "No community reviews yet", mine: "No reviews yet", friends: "No reviews from friends yet" }[feedMode]}
          </Text>
          {!reviews.length && (
            <>
              <Text style={[styles.muted, styles.centered]}>
                {feedMode === "friends"
                  ? "Add listeners to see their reviews here."
                  : "Find a song you love and share what makes it special."}
              </Text>
              {feedMode === "friends" ? (
                <EchoButton size="sm" emphasis="outline" onPress={onOpenFriends}>Find friends</EchoButton>
              ) : <EchoButton size="sm" emphasis="outline" onPress={() => onDiscover()}>Explore music</EchoButton>}
            </>
          )}
        </View>
      ) : null}
      ListFooterComponent={
        <View style={styles.message}>
          {loading && <ActivityIndicator accessibilityLabel="Loading reviews" color={colors.lavender} />}
          {!loading && !!error && (
            <>
              <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>
              <EchoButton size="sm" emphasis="outline" onPress={() => changePage(requestPage.number)}>
                Try again
              </EchoButton>
            </>
          )}
          {!loading && !error && hasMore && (
            <EchoButton
              size="sm"
              emphasis="outline"
              onPress={() => changePage(requestPage.number + 1)}
            >
              Load more reviews
            </EchoButton>
          )}
          <View style={styles.explore}>
            <Text accessibilityRole="header" style={styles.heading}>Explore by genre</Text>
            <Text style={styles.muted}>Choose a genre to see tracks and community ratings in Discover.</Text>
            <GenreChips onChoose={onDiscover} />
          </View>
          <FriendCircle title="Your circle" social={social} profileId={profileId}
            onOpenFriends={onOpenFriends} onOpenListener={onOpenListener} />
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
  list: {
    padding: 16,
    gap: 12,
    maxWidth: 760,
    width: "100%",
    alignSelf: "center",
  },
  header: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    overflow: "hidden",
  },
  section: {
    padding: 16,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headline: {
    color: colors.text,
    fontSize: 29,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  highlight: {
    color: colors.lavender,
  },
  composerButton: {
    minHeight: 49,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.strongBorder,
  },
  composerPrompt: {
    color: colors.muted,
    flex: 1,
    fontSize: 14,
  },
  composerAction: {
    color: colors.lime,
    fontWeight: "700",
  },
  filters: {
    padding: 16,
    gap: 10,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  heading: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "700",
  },
  filterField: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.strongBorder,
    borderRadius: 11,
    paddingHorizontal: 11,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    color: colors.text,
    fontSize: 16,
    paddingVertical: 6,
  },
  sortButton: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.strongBorder,
    backgroundColor: colors.field,
    paddingHorizontal: 12,
  },
  sortText: {
    color: colors.text,
    fontSize: 14,
  },
  message: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
  },
  empty: {
    alignItems: "center",
    gap: 10,
    padding: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  muted: {
    color: colors.muted,
    lineHeight: 20,
  },
  centered: {
    textAlign: "center",
  },
  error: {
    color: colors.error,
  },
  explore: {
    alignSelf: "stretch",
    gap: 10,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
