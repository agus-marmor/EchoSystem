import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Avatar } from "heroui-native";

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
        <View style={styles.tabs}>
          {tabs.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === item.id }}
              style={[styles.tab, tab === item.id && styles.selectedTab]}
              onPress={() => selectTab(item.id)}
            >
              <Text style={styles.tabLabel}>{item.label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.panel}>
          <TextInput
            accessibilityLabel="Search by username"
            placeholder={showingFriends ? "Search..." : "Search for a user..."}
            placeholderTextColor="#eeeeee"
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
          />

          <View style={styles.list}>
            {visibleUsers.map((user) => (
              <View key={user.id} style={styles.friendRow}>
                <Avatar size="md" alt={`Profile picture of ${user.username}`}>
                  {user.image && <Avatar.Image source={user.image} />}
                  <Avatar.Fallback>
                    {user.username.charAt(0).toUpperCase()}
                  </Avatar.Fallback>
                </Avatar>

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
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
  content: {
    width: "100%",
    maxWidth: 540,
    alignSelf: "center",
    gap: 10,
  },
  tabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
  },
  tab: {
    backgroundColor: "#605f80",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  selectedTab: {
    backgroundColor: "#494762",
  },
  tabLabel: {
    color: "#ffffff",
    fontSize: 14,
  },
  panel: {
    minHeight: 230,
    alignItems: "center",
    backgroundColor: "#77769f",
    borderRadius: 32,
    padding: 18,
    paddingBottom: 24,
    gap: 16,
  },
  searchInput: {
    width: "100%",
    maxWidth: 390,
    minHeight: 40,
    backgroundColor: "#605f80",
    borderRadius: 22,
    color: "#ffffff",
    fontSize: 15,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  list: {
    width: "100%",
    maxWidth: 310,
    gap: 8,
  },
  friendRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#222222",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  username: {
    flex: 1,
    color: "#ffffff",
    fontSize: 15,
  },
  addButton: {
    backgroundColor: "#605f80",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  emptyText: {
    color: "#ffffff",
    textAlign: "center",
    paddingVertical: 12,
  },
});