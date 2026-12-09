import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Keyboard, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EchoAvatar, EchoButton, EchoChip } from "./EchoUI";
import { getFriendships, removeFriendship, respondToFriendRequest, searchProfiles, sendFriendRequest } from "./api-client";
import { colors } from "./theme";

export function useFriendships(profileId, onEndSession) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const request = useRef(null);

  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    if (!profileId) {
      setItems([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError("");

    Promise.all([
      getFriendships("accepted", undefined, signal),
      getFriendships("pending", "incoming", signal),
      getFriendships("pending", "outgoing", signal),
    ]).then((lists) => {
      if (!signal.aborted) setItems(lists.flat());
    }).catch((problem) => {
      if (signal.aborted) return;
      if (problem.status === 401) void onEndSession(true);
      else setError(problem.message || "Could not load friendships.");
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [profileId, version, onEndSession]);

  useEffect(() => () => request.current?.abort(), []);

  async function change(action) {
    if (loading || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const updated = await action(controller.signal);
      if (controller.signal.aborted) return;
      setItems((current) => {
        const remaining = current.filter((item) => item._id !== updated._id);
        return updated.status === "accepted" || updated.status === "pending"
          ? [updated, ...remaining]
          : remaining;
      });
    } catch (problem) {
      if (controller.signal.aborted) return;
      if (problem.status === 401) void onEndSession(true);
      else Alert.alert("Could not update friendship", problem.message || "Try again in a moment.");
      reload();
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return { items, loading, busy, error, reload, change };
}

function otherListener(item, profileId) {
  return item.requesterId === profileId ? item.recipient : item.requester;
}

export function ListenerRow({ listener, onOpenListener }) {
  const name = listener?.displayName || "Unavailable listener";
  const identity = (
    <>
      <EchoAvatar name={name} uri={listener?.avatarUrl} />
      <View style={styles.identity}>
        <Text style={styles.name}>{name}</Text>
        {!!listener?.username && <Text style={styles.muted}>@{listener.username}</Text>}
      </View>
    </>
  );
  if (!listener?._id || !onOpenListener) return <View style={styles.row}>{identity}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`View ${name}'s profile`}
      onPress={() => onOpenListener(listener._id)} style={styles.row}>
      {identity}
      <Ionicons name="chevron-forward" size={18} color={colors.lavender} />
    </Pressable>
  );
}

function FriendshipStatus({ social }) {
  if (social.loading) return <ActivityIndicator accessibilityLabel="Loading friends" color={colors.lavender} />;
  if (!social.error) return null;
  return (
    <>
      <Text accessibilityLiveRegion="polite" style={styles.error}>{social.error}</Text>
      <EchoButton size="sm" emphasis="outline" onPress={social.reload}>Try again</EchoButton>
    </>
  );
}

export function FriendCircle({ title = "My circle", social, profileId, onOpenFriends, onOpenListener }) {
  const friends = social.items.filter((item) => item.status === "accepted");
  const visible = friends.map((item) => otherListener(item, profileId)).filter(Boolean).slice(0, 3);
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Ionicons name="people-outline" size={22} color={colors.lavender} />
        <Text accessibilityRole="header" style={[styles.heading, styles.identity]}>{title}</Text>
        <EchoButton size="sm" emphasis="outline" onPress={onOpenFriends}>View friends</EchoButton>
      </View>
      <FriendshipStatus social={social} />
      {!social.loading && !social.error && !visible.length && (
        <Text style={styles.muted}>Find listeners and add them to your circle.</Text>
      )}
      {visible.map((listener) => (
        <ListenerRow key={listener._id} listener={listener} onOpenListener={onOpenListener} />
      ))}
    </View>
  );
}

export function FriendshipActions({ social, profileId, listenerId, relationship }) {
  if (!profileId || listenerId === profileId) return null;
  const disabled = social.loading || social.busy || Boolean(social.error);
  const received = relationship?.status === "pending" && relationship.recipientId === profileId;

  function remove() {
    void social.change(async (signal) => {
      await removeFriendship(relationship._id, signal);
      return { _id: relationship._id };
    });
  }

  if (received) {
    return (
      <View style={styles.actions}>
        <EchoButton size="sm" isDisabled={disabled} onPress={() =>
          social.change(async (signal) =>
            (await respondToFriendRequest(relationship._id, "accepted", signal)).friendship)}>
          Accept
        </EchoButton>
        <EchoButton size="sm" emphasis="outline" isDisabled={disabled} onPress={() =>
          social.change(async (signal) =>
            (await respondToFriendRequest(relationship._id, "rejected", signal)).friendship)}>
          Decline
        </EchoButton>
      </View>
    );
  }

  if (relationship?.status === "accepted") {
    return (
      <View style={styles.actions}>
        <Text style={styles.accent}>Friends</Text>
        <EchoButton size="sm" emphasis="outline" isDisabled={disabled} onPress={() =>
          Alert.alert("Remove friend?", "You can send another request later.", [
            { text: "Keep friend", style: "cancel" },
            { text: "Remove", style: "destructive", onPress: remove },
          ])}>
          Remove friend
        </EchoButton>
      </View>
    );
  }

  if (relationship?.status === "pending") {
    return (
      <View style={styles.actions}>
        <Text style={styles.muted}>Request sent</Text>
        <EchoButton size="sm" emphasis="outline" isDisabled={disabled} onPress={remove}>Cancel request</EchoButton>
      </View>
    );
  }

  return (
    <View style={styles.actions}>
      <EchoButton size="sm" isDisabled={disabled || !listenerId} onPress={() =>
        social.change(async (signal) => (await sendFriendRequest(listenerId, signal)).friendship)}>
        Add friend
      </EchoButton>
    </View>
  );
}

export default function FriendsScreen({ social, profileId, onOpenListener, onEndSession }) {
  const [mode, setMode] = useState("friends");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState({ status: "idle", profiles: [], error: "" });
  const searchRequest = useRef(null);

  useEffect(() => () => searchRequest.current?.abort(), []);

  function selectMode(next) {
    if (mode === next) return;
    searchRequest.current?.abort();
    searchRequest.current = null;
    setMode(next);
    setQuery("");
    setSearch({ status: "idle", profiles: [], error: "" });
  }

  async function findListeners() {
    const name = query.trim();
    if (name.length < 2 || searchRequest.current) return;
    Keyboard.dismiss();
    const controller = new AbortController();
    searchRequest.current = controller;
    setSearch({ status: "loading", profiles: [], error: "" });
    try {
      const { profiles } = await searchProfiles(name, controller.signal);
      if (!controller.signal.aborted) {
        setSearch({ status: "ready", profiles: profiles.filter((item) => item._id !== profileId), error: "" });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.status === 401) void onEndSession(true);
      setSearch({ status: "error", profiles: [], error: error.message || "Could not find listeners." });
    } finally {
      if (searchRequest.current === controller) searchRequest.current = null;
    }
  }

  function updateQuery(value) {
    setQuery(value);
    if (mode !== "search") return;
    searchRequest.current?.abort();
    searchRequest.current = null;
    setSearch({ status: "idle", profiles: [], error: "" });
  }

  const accepted = social.items.filter((item) => item.status === "accepted");
  const matching = accepted.filter((item) => {
    const listener = otherListener(item, profileId);
    const term = query.trim().toLowerCase();
    return !term || [listener?.displayName, listener?.username].some((value) => value?.toLowerCase().includes(term));
  });
  const incoming = social.items.filter((item) => item.status === "pending" && item.recipientId === profileId);
  const outgoing = social.items.filter((item) => item.status === "pending" && item.requesterId === profileId);
  const relationships = new Map(social.items.map((item) => [
    item.requesterId === profileId ? item.recipientId : item.requesterId,
    item,
  ]));

  function renderFriendship(item) {
    const listener = otherListener(item, profileId);
    const listenerId = item.requesterId === profileId ? item.recipientId : item.requesterId;
    return (
      <View key={item._id} style={styles.entry}>
        <ListenerRow listener={listener} onOpenListener={onOpenListener} />
        <FriendshipActions social={social} profileId={profileId} listenerId={listenerId} relationship={item} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      refreshControl={<RefreshControl refreshing={Boolean(profileId && social.loading)} enabled={!social.busy && Boolean(profileId)}
        onRefresh={social.reload} tintColor={colors.lavender} colors={[colors.lavender]} />}>
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>Find your <Text style={styles.highlight}>people.</Text></Text>
        <Text style={styles.muted}>Connect with listeners and manage your friend requests.</Text>
      </View>
      <FriendshipStatus social={social} />
      {!profileId && !social.loading && <Text style={styles.muted}>Open My Profile and reload it to manage friends.</Text>}
      <View style={styles.card}>
        <View style={styles.actions}>
          <EchoChip label={`Friends (${accepted.length})`} selected={mode === "friends"} onPress={() => selectMode("friends")} />
          <EchoChip label="+ Add a friend" selected={mode === "search"} onPress={() => selectMode("search")} />
        </View>
        <TextInput
          accessibilityLabel={mode === "friends" ? "Filter friends" : "Search listeners"}
          placeholder={mode === "friends" ? "Search your friends..." : "Name or username"}
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={updateQuery}
          maxLength={50}
          autoCapitalize="none"
          style={styles.input}
          returnKeyType={mode === "search" ? "search" : "done"}
          onSubmitEditing={mode === "search" ? findListeners : undefined}
        />
        {mode === "search" && (
          <>
            <EchoButton size="sm" emphasis="outline" onPress={findListeners}
              isDisabled={!profileId || query.trim().length < 2 || search.status === "loading"}>
              {search.status === "loading" ? "Searching..." : "Search"}
            </EchoButton>
            {search.error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{search.error}</Text> : null}
            {search.status === "ready" && !search.profiles.length && <Text style={styles.muted}>No listeners found.</Text>}
            {search.profiles.map((listener) => (
              <View key={listener._id} style={styles.entry}>
                <ListenerRow listener={listener} onOpenListener={onOpenListener} />
                <FriendshipActions social={social} profileId={profileId} listenerId={listener._id}
                  relationship={relationships.get(listener._id)} />
              </View>
            ))}
          </>
        )}
        {mode === "friends" && matching.map(renderFriendship)}
        {mode === "friends" && !social.loading && !social.error && !matching.length && (
          <Text style={styles.muted}>{query.trim() ? "No matching friends." : "No friends yet."}</Text>
        )}
      </View>
      {!social.loading && !social.error && [
        ["Incoming requests", incoming],
        ["Outgoing requests", outgoing],
      ].map(([title, items]) => (
        <View key={title} style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
          {items.length ? items.map(renderFriendship) : <Text style={styles.muted}>No requests.</Text>}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 16, paddingBottom: 28, gap: 14 },
  intro: { gap: 6, paddingVertical: 6 },
  title: { color: colors.text, fontSize: 32, fontWeight: "800" },
  highlight: { color: colors.lavender },
  heading: { color: colors.text, fontSize: 19, fontWeight: "700" },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10 },
  input: { color: colors.text, backgroundColor: colors.field, borderColor: colors.strongBorder, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 46 },
  entry: { borderTopColor: colors.border, borderTopWidth: 1, paddingTop: 8, gap: 5 },
  row: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 44 },
  identity: { flex: 1 },
  name: { color: colors.text, fontWeight: "700", fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  accent: { color: colors.lime, fontSize: 14 },
  error: { color: colors.error, fontSize: 14 },
  actions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
});
