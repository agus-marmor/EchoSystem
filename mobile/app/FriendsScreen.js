import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { EchoAvatar, EchoChip } from "./EchoUI";
import { colors } from "./theme";

const users = [
  {
    id: "1",
    username: "Daniel",
    image: {
      uri: "https://media.audubon.org/nas_birdapi_hero/h_a1_4767_1_common_raven_andrew_lunt_kk_adult.jpg",
    },
  },
  {
    id: "2",
    username: "Rafael",
    image: {
      uri: "https://images.steamusercontent.com/ugc/397802673729276567/5616177ADB53A1F185A00458A9CC037AC46B48AB/?imw=5000&imh=5000&ima=fit&impolicy=Letterbox&imcolor=%23000000&letterbox=false",
    },
  },
  {
    id: "3",
    username: "Veronica",
    image: {
      uri: "https://static.maskokotas.com/blog/wp-content/uploads/2020/12/hare-4375952_1920-1.jpg",
    },
  },
];

const tabs = [
  { id: "friends", label: "Friends" },
  { id: "add", label: "Add a Friend" },
];

export default function FriendsScreen() {
  const [tab, setTab] = useState("friends");
  const [search, setSearch] = useState("");
  const [friendIds, setFriendIds] = useState(["1", "2"]);

  const showingFriends = tab === "friends";
  const searchTerm = search.trim().toLowerCase();

  const visibleUsers = users.filter((user) => {
    const isFriend = friendIds.includes(user.id);
    const matchesSearch = user.username.toLowerCase().includes(searchTerm);
    return isFriend === showingFriends && matchesSearch;
  });

  function selectTab(nextTab) {
    setTab(nextTab);
    setSearch("");
  }

  function addFriend(userId) {
    setFriendIds((currentIds) =>
      currentIds.includes(userId) ? currentIds : [...currentIds, userId]
    );
    selectTab("friends");
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>Friends</Text>
        <View style={styles.tabs}>
          {tabs.map((item) => (
            <EchoChip
              key={item.id}
              label={item.label}
              selected={tab === item.id}
              onPress={() => selectTab(item.id)}
            />
          ))}
        </View>

        <View style={styles.panel}>
          <TextInput
            accessibilityLabel="Search by username"
            placeholder={showingFriends ? "Search..." : "Search for a user..."}
            placeholderTextColor={colors.muted}
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
          />

          <View style={styles.list}>
            {visibleUsers.map((user) => (
              <View key={user.id} style={styles.friendRow}>
                <EchoAvatar name={user.username} uri={user.image.uri} />

                <Text style={styles.username}>{user.username}</Text>

                {!showingFriends && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${user.username}`}
                    style={styles.addButton}
                    onPress={() => addFriend(user.id)}
                  >
                    <Text style={styles.tabLabel}>Add</Text>
                  </Pressable>
                )}
              </View>
            ))}

            {visibleUsers.length === 0 && (
              <Text style={styles.emptyText}>No users found.</Text>
            )}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
  },
  content: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    gap: 13,
  },
  title: {
    color: colors.text,
    fontSize: 31,
    fontWeight: "800",
    letterSpacing: -0.9,
  },
  tabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tabLabel: {
    color: colors.lime,
    fontSize: 14,
    fontWeight: "700",
  },
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  searchInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.strongBorder,
    backgroundColor: colors.field,
    borderRadius: 10,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  list: {
    gap: 8,
  },
  friendRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.field,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  username: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
  },
  addButton: {
    backgroundColor: colors.selected,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  emptyText: {
    color: colors.muted,
    paddingVertical: 10,
  },
});
