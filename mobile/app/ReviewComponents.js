import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { EchoAvatar, EchoButton } from "./EchoUI";
import { colors } from "./theme";
import { Ionicons } from "@expo/vector-icons";
import {
  createReview,
  createReviewComment,
  deleteReview,
  deleteReviewComment,
  getReviewComments,
  getReviewLikes,
  searchSongs,
  setReviewLike,
  updateReview,
  updateReviewComment,
} from "./api-client";

export function SongArtwork({ url, title }) {
  const [failed, setFailed] = useState(false);

  return (
    <View style={styles.artwork}>
      {url && !failed ? (
        <Image
          accessibilityLabel={`Artwork for ${title}`}
          source={{ uri: url }}
          onError={() => setFailed(true)}
          style={styles.cover}
        />
      ) : (
        <Ionicons name="musical-note" size={23} color={colors.lime} />
      )}
    </View>
  );
}

function RatingInput({ value, onChange, disabled }) {
  return (
    <View accessibilityLabel="Your rating" style={styles.row}>
      {[1, 2, 3, 4, 5].map((rating) => (
        <Pressable
          key={rating}
          accessibilityRole="button"
          accessibilityLabel={`${rating} ${rating === 1 ? "star" : "stars"}`}
          accessibilityState={{ selected: value === rating, disabled }}
          disabled={disabled}
          onPress={() => onChange(rating)}
          style={styles.starButton}
        >
          <Ionicons
            name={rating <= value ? "star" : "star-outline"}
            size={25}
            color={colors.lime}
          />
        </Pressable>
      ))}
    </View>
  );
}

export function ReviewComposer({ initialSong = null, onCreated, onClose, onEndSession }) {
  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState([]);
  const [selected, setSelected] = useState(initialSong);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [action, setAction] = useState(null);
  const [message, setMessage] = useState("");
  const pendingRequest = useRef(null);

  useEffect(() => () => pendingRequest.current?.abort(), []);

  async function run(nextAction, work) {
    if (pendingRequest.current) return;

    const controller = new AbortController();
    pendingRequest.current = controller;
    setAction(nextAction);
    setMessage("");

    try {
      await work(controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.status === 401) {
        void onEndSession(true);
      } else {
        setMessage(error.status ? error.message : "Could not reach EchoSystem. Try again.");
      }
    } finally {
      pendingRequest.current = null;
      if (!controller.signal.aborted) setAction(null);
    }
  }

  function findSongs() {
    const term = query.trim();
    if (!term) return;
    Keyboard.dismiss();

    void run("search", async (signal) => {
      setSongs([]);
      const result = await searchSongs(term, 1, signal);
      if (signal.aborted) return;

      setSongs(result.tracks);
      if (!result.tracks.length) setMessage("No matching songs.");
    });
  }

  function postReview() {
    if (!selected || !text.trim()) return;
    Keyboard.dismiss();

    void run("post", async (signal) => {
      await createReview({
        provider: selected.provider,
        trackId: selected.trackId,
        rating,
        text: text.trim(),
      }, signal);
      if (!signal.aborted) onCreated();
    });
  }

  const busy = action !== null;
  return (
    <View style={styles.form}>
      <View style={styles.toolbar}>
        <Text style={styles.name}>Write a review</Text>
        <EchoButton size="sm" emphasis="outline" isDisabled={busy} onPress={onClose}>
          Close
        </EchoButton>
      </View>

      {selected ? (
        <>
          <View style={styles.song}>
            <SongArtwork key={selected.trackId} url={selected.artworkUrl} title={selected.title} />
            <View style={styles.songInfo}>
              <Text style={styles.name}>{selected.title}</Text>
              <Text style={styles.detail}>{selected.artist}</Text>
            </View>
          </View>
          <EchoButton size="sm" emphasis="outline" isDisabled={busy} onPress={() => {
            setSelected(null);
            setMessage("");
          }}>
            Change song
          </EchoButton>
          <RatingInput value={rating} onChange={setRating} disabled={busy} />
          <TextInput
            accessibilityLabel="Your review"
            placeholder="What did you think of this track?"
            placeholderTextColor={colors.muted}
            multiline
            maxLength={5000}
            editable={!busy}
            value={text}
            onChangeText={setText}
            style={[styles.input, styles.multiline]}
          />
          <EchoButton size="sm" isDisabled={busy || !text.trim()} onPress={postReview}>
            {action === "post" ? "Posting..." : "Post review"}
          </EchoButton>
        </>
      ) : (
        <>
          <TextInput
            accessibilityLabel="Find a song to review"
            placeholder="Search a song or artist..."
            placeholderTextColor={colors.muted}
            maxLength={100}
            editable={!busy}
            returnKeyType="search"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={findSongs}
            style={styles.input}
          />
          <EchoButton size="sm" emphasis="outline" isDisabled={busy || !query.trim()} onPress={findSongs}>
            {action === "search" ? "Searching..." : "Search songs"}
          </EchoButton>
          {songs.map((song) => (
            <Pressable
              key={`${song.provider}-${song.trackId}`}
              accessibilityRole="button"
              accessibilityLabel={`Select ${song.title} by ${song.artist}`}
              onPress={() => {
                setSelected(song);
                setMessage("");
              }}
              style={styles.song}
            >
              <SongArtwork url={song.artworkUrl} title={song.title} />
              <View style={styles.songInfo}>
                <Text style={styles.name}>{song.title}</Text>
                <Text style={styles.detail}>{song.artist}</Text>
              </View>
            </Pressable>
          ))}
        </>
      )}

      {!!message && <Text style={styles.status} accessibilityLiveRegion="polite">{message}</Text>}
    </View>
  );
}

function AuthorActions({ text, rating, onSave, onDelete, onEndSession, disabled = false }) {
  const isReview = rating !== undefined;
  const label = isReview ? "review" : "comment";
  const [mode, setMode] = useState(null);
  const [draft, setDraft] = useState("");
  const [stars, setStars] = useState(rating);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  function begin(nextMode) {
    setError("");
    setDraft(text);
    setStars(rating);
    setMode(nextMode);
  }

  async function submit() {
    if (disabled || request.current || !mode || (mode === "edit" && !draft.trim())) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setError("");
    try {
      if (mode === "delete") {
        await onDelete(controller.signal);
      } else {
        const changes = { text: draft.trim() };
        if (isReview && stars !== rating) changes.rating = stars;
        await onSave(changes, controller.signal);
      }
      if (!controller.signal.aborted) setMode(null);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err.status === 401) void onEndSession(true);
      else setError(err.status ? err.message : `Could not ${mode === "delete" ? "delete" : "save"} your ${label}. Try again.`);
    } finally {
      if (!controller.signal.aborted) setSaving(false);
      request.current = null;
    }
  }

  if (!mode) {
    return (
      <View style={styles.row}>
        <EchoButton size="sm" emphasis="outline" isDisabled={disabled} onPress={() => begin("edit")}>Edit {label}</EchoButton>
        <EchoButton size="sm" emphasis="outline" isDisabled={disabled} onPress={() => begin("delete")}>Delete {label}</EchoButton>
      </View>
    );
  }

  const busy = disabled || saving;
  return (
    <View style={styles.form}>
      {mode === "edit" ? (
        <>
          {isReview && <RatingInput value={stars} onChange={setStars} disabled={busy} />}
          <TextInput
            accessibilityLabel={`Edit ${label} text`}
            multiline
            maxLength={isReview ? 5000 : 2000}
            editable={!busy}
            value={draft}
            onChangeText={setDraft}
            style={[styles.input, styles.commentInput]}
          />
        </>
      ) : (
        <Text style={styles.reviewText}>{isReview ? "Delete this review and its comments?" : "Delete this comment?"}</Text>
      )}
      <View style={styles.row}>
        <EchoButton size="sm" isDisabled={busy || (mode === "edit" && !draft.trim())} onPress={submit}>
          {mode === "edit" ? (saving ? "Saving…" : "Save changes") : (saving ? "Deleting…" : "Confirm delete")}
        </EchoButton>
        <EchoButton size="sm" emphasis="outline" isDisabled={saving} onPress={() => setMode(null)}>Cancel</EchoButton>
      </View>
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </View>
  );
}

function ReviewComments({ reviewId, profileId, onEndSession, onOpenListener }) {
  const [comments, setComments] = useState([]);
  const [requestPage, setRequestPage] = useState({ number: 1 });
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [postFeedback, setPostFeedback] = useState(null);
  const pendingPost = useRef(null);

  useEffect(() => () => pendingPost.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const page = requestPage.number;
    setLoading(true);
    setLoadError("");

    async function loadComments() {
      try {
        const result = await getReviewComments(reviewId, page, signal);
        if (signal.aborted) return;

        setComments((previous) => {
          if (page === 1) return result.comments;

          const loaded = new Set(previous.map((comment) => comment._id));
          return [...previous, ...result.comments.filter((comment) => !loaded.has(comment._id))];
        });
        setHasMore(result.hasMore && page < 1000);
      } catch {
        if (!signal.aborted) setLoadError("Could not load comments.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    void loadComments();
    return () => controller.abort();
  }, [reviewId, requestPage]);

  async function postComment() {
    const text = draft.trim();
    if (!text || loading || loadError || pendingPost.current) return;

    const controller = new AbortController();
    pendingPost.current = controller;
    setPosting(true);
    setPostFeedback(null);

    try {
      const { comment } = await createReviewComment(reviewId, text, controller.signal);
      if (controller.signal.aborted) return;

      setDraft("");
      if (!hasMore) {
        setComments((previous) => [...previous.filter(({ _id }) => _id !== comment._id), comment]);
      } else {
        setPostFeedback({ message: "Comment posted. Load more comments to see it." });
      }
      Keyboard.dismiss();
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.status === 401) {
        void onEndSession(true);
      } else {
        setPostFeedback({
          error: true,
          message: error.status ? error.message : "Could not post your comment. Try again.",
        });
      }
    } finally {
      pendingPost.current = null;
      if (!controller.signal.aborted) setPosting(false);
    }
  }

  function loadPage(number) {
    setLoading(true);
    setRequestPage({ number });
  }

  return (
    <View style={styles.comments}>
      <Text accessibilityRole="header" style={styles.name}>Comments</Text>
      {comments.map((comment) => (
        <View key={comment._id} style={styles.comment}>
          <Text
            accessibilityRole={comment.author && onOpenListener ? "link" : undefined}
            onPress={comment.author && onOpenListener ? () => onOpenListener(comment.profileId) : undefined}
            style={styles.name}
          >
            {comment.author?.displayName || "Deleted listener"}
          </Text>
          <Text style={styles.reviewText}>{comment.text}</Text>
          {!!profileId && comment.profileId === profileId && (
            <AuthorActions
              text={comment.text}
              disabled={loading}
              onEndSession={onEndSession}
              onSave={async (changes, signal) => {
                const { comment: updated } = await updateReviewComment(reviewId, comment._id, changes.text, signal);
                if (!signal.aborted) setComments((items) => items.map((old) => old._id === updated._id ? updated : old));
              }}
              onDelete={async (signal) => {
                await deleteReviewComment(reviewId, comment._id, signal);
                if (signal.aborted) return;
                setComments((items) => items.filter((old) => old._id !== comment._id));
                // Offset pages shift after a deletion. Restart before fetching more.
                if (hasMore) loadPage(1);
              }}
            />
          )}
        </View>
      ))}
      {loading && <ActivityIndicator accessibilityLabel="Loading comments" color={colors.lavender} />}
      {!loading && !!loadError && (
        <View style={styles.form}>
          <Text style={styles.error}>{loadError}</Text>
          <EchoButton size="sm" emphasis="outline" onPress={() => loadPage(requestPage.number)}>
            Try again
          </EchoButton>
        </View>
      )}
      {!loading && !loadError && !comments.length && (
        <Text style={styles.detail}>No comments yet.</Text>
      )}
      {!loading && !loadError && hasMore && (
        <EchoButton
          size="sm"
          emphasis="outline"
          isDisabled={posting}
          onPress={() => loadPage(requestPage.number + 1)}
        >
          Load more comments
        </EchoButton>
      )}
      <TextInput
        accessibilityLabel="Write a comment"
        placeholder="Join the conversation..."
        placeholderTextColor={colors.muted}
        multiline
        maxLength={2000}
        editable={!posting}
        value={draft}
        onChangeText={setDraft}
        style={[styles.input, styles.commentInput]}
      />
      <EchoButton
        size="sm"
        isDisabled={posting || loading || !!loadError || !draft.trim()}
        onPress={() => void postComment()}
      >
        {posting ? "Posting..." : "Post comment"}
      </EchoButton>
      {postFeedback && (
        <Text
          style={postFeedback.error ? styles.error : styles.status}
          accessibilityLiveRegion="polite"
        >
          {postFeedback.message}
        </Text>
      )}
    </View>
  );
}

export function ReviewCard({ review, profileId, onUpdated, onDeleted, onEndSession, onOpenListener }) {
  const [likes, setLikes] = useState(null);
  const [likeError, setLikeError] = useState("");
  const [reload, setReload] = useState(0);
  const [savingLike, setSavingLike] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const pendingLike = useRef(null);

  const reviewId = review._id;
  const author = review.author;
  const name = author?.displayName || "Deleted listener";

  useEffect(() => () => pendingLike.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    setLikeError("");

    getReviewLikes(reviewId, controller.signal).then((result) => {
      if (!controller.signal.aborted) setLikes(result);
    }).catch(() => {
      if (!controller.signal.aborted) setLikeError("Could not load likes.");
    });

    return () => controller.abort();
  }, [reviewId, reload]);

  async function toggleLike() {
    if (!likes || pendingLike.current) return;

    const controller = new AbortController();
    pendingLike.current = controller;
    setSavingLike(true);
    setLikeError("");

    try {
      const result = await setReviewLike(reviewId, !likes.likedByMe, controller.signal);
      if (!controller.signal.aborted) setLikes(result);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.status === 401) {
        void onEndSession(true);
      } else {
        setLikeError(error.status ? error.message : "Could not update your like. Try again.");
      }
    } finally {
      pendingLike.current = null;
      if (!controller.signal.aborted) setSavingLike(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <EchoAvatar name={name} uri={author?.avatarUrl} />
        <View style={styles.songInfo}>
          <Text accessibilityRole={author && onOpenListener ? "link" : undefined}
            onPress={author && onOpenListener ? () => onOpenListener(review.profileId) : undefined}
            style={styles.name}>
            {name}
          </Text>
          <Text style={styles.detail}>
            {author ? `@${author.username} · ` : ""}{new Date(review.createdAt).toLocaleDateString()}
          </Text>
        </View>
      </View>

      {review.song ? (
        <View style={styles.song}>
          <SongArtwork
            key={review.song.release?.coverUrl || review.song._id}
            url={review.song.release?.coverUrl}
            title={review.song.title}
          />
          <View style={styles.songInfo}>
            <Text style={styles.name}>{review.song.title}</Text>
            <Text style={styles.detail}>{review.song.artist?.name || "Unknown artist"}</Text>
          </View>
        </View>
      ) : null}

      <Text style={styles.rating}>★ {review.rating}/5</Text>
      <Text style={styles.reviewText}>{review.text}</Text>
      <View style={styles.row}>
        <EchoButton
          size="sm"
          emphasis="outline"
          accessibilityLabel={likes?.likedByMe ? "Remove like" : "Like review"}
          accessibilityState={{ selected: likes?.likedByMe ?? false, disabled: !likes || savingLike }}
          isDisabled={!likes || savingLike}
          onPress={() => void toggleLike()}
        >
          {likes?.likedByMe ? "♥" : "♡"} {likes?.count ?? "–"}
        </EchoButton>
        <EchoButton
          size="sm"
          emphasis="outline"
          accessibilityState={{ expanded: showComments }}
          onPress={() => setShowComments((value) => !value)}
        >
          {showComments ? "Hide comments" : "Comments"}
        </EchoButton>
      </View>
      {!!likeError && (
        <View style={styles.form}>
          <Text style={styles.error} accessibilityLiveRegion="polite">{likeError}</Text>
          {!likes && (
            <EchoButton size="sm" emphasis="outline" onPress={() => setReload((value) => value + 1)}>
              Retry likes
            </EchoButton>
          )}
        </View>
      )}
      {!!profileId && review.profileId === profileId && (
        <AuthorActions
          text={review.text}
          rating={review.rating}
          onEndSession={onEndSession}
          onSave={async (changes, signal) => {
            const { review: updated } = await updateReview(reviewId, changes, signal);
            if (!signal.aborted) onUpdated(updated);
          }}
          onDelete={async (signal) => {
            await deleteReview(reviewId, signal);
            if (!signal.aborted) onDeleted();
          }}
        />
      )}
      {showComments && <ReviewComments reviewId={reviewId} profileId={profileId}
        onEndSession={onEndSession} onOpenListener={onOpenListener} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
    borderRadius: 18,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  form: {
    gap: 10,
  },
  song: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    backgroundColor: colors.field,
    borderRadius: 10,
  },
  songInfo: {
    flex: 1,
    gap: 3,
  },
  artwork: {
    width: 48,
    height: 48,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: colors.border,
  },
  cover: {
    width: "100%",
    height: "100%",
  },
  name: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  detail: {
    color: colors.muted,
    fontSize: 13,
  },
  reviewText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 21,
  },
  rating: {
    color: colors.lime,
    fontWeight: "600",
  },
  starButton: {
    justifyContent: "center",
    alignItems: "center",
    width: 38,
    height: 44,
  },
  input: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.strongBorder,
    borderRadius: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: colors.text,
    fontSize: 16,
  },
  multiline: {
    minHeight: 88,
    textAlignVertical: "top",
  },
  comments: {
    gap: 10,
    marginTop: 2,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  comment: {
    gap: 5,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.field,
  },
  commentInput: {
    minHeight: 64,
    textAlignVertical: "top",
  },
  error: {
    color: colors.error,
  },
  status: {
    color: colors.lavender,
  },
});
