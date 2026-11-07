import React from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { Avatar } from "heroui-native";

const profileUser = {
  name: "agus_marmor67",
  image: {
    uri: "https://heroui-assets.nyc3.cdn.digitaloceanspaces.com/avatars/blue.jpg",
  },
};

const friends = [
  {
    id: "1",
    name: "Rafael",
    image: {
      uri: "https://images.steamusercontent.com/ugc/397802673729276567/5616177ADB53A1F185A00458A9CC037AC46B48AB/?imw=5000&imh=5000&ima=fit&impolicy=Letterbox&imcolor=%23000000&letterbox=false",
    },
  },
  {
    id: "2",
    name: "Daniel",
    image: {
      uri: "https://media.audubon.org/nas_birdapi_hero/h_a1_4767_1_common_raven_andrew_lunt_kk_adult.jpg",
    },
  },
  {
    id: "3",
    name: "Veronica",
    image: {
      uri: "https://static.maskokotas.com/blog/wp-content/uploads/2020/12/hare-4375952_1920-1.jpg",
    },
  },
];

const comments = [
  { id: "1", authorId: "1", text: "Che" },
  { id: "2", authorId: "2", text: "Your reviews are unique!" },
  { id: "3", authorId: "3", text: "Very good reviews!" },
];

const genres = ["Rock", "Cumbia Villera", "Bachata"];

function UserAvatar({ user, size = "sm" }) {
  const name = user?.name ?? "Unknown user";
  const initial = (user?.name?.charAt(0) || "?").toUpperCase();

  return (
    <Avatar size={size} alt={`Profile picture of ${name}`}>
      {user?.image && <Avatar.Image source={user.image} />}
      <Avatar.Fallback>{initial}</Avatar.Fallback>
    </Avatar>
  );
}

function CommentsCard({ wide = false }) {
  return (
    <View style={[styles.commentsCard, wide && styles.commentsWide]}>
      <Text style={styles.title}>Comments:</Text>

      {comments.map((comment) => {
        const author = friends.find((friend) => friend.id === comment.authorId);

        return (
          <View key={comment.id} style={styles.row}>
            <UserAvatar user={author} />
            <Text style={styles.rowText}>{comment.text}</Text>
          </View>
        );
      })}
    </View>
  );
}

export default function ProfileScreen() {
  const { width } = useWindowDimensions();
  const wide = width >= 700;

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <View style={[styles.layout, wide && styles.layoutWide]}>
        {wide && <CommentsCard wide />}

        <View style={[styles.profileCard, wide && styles.profileWide]}>
          <View style={styles.profileContent}>
            <View style={styles.row}>
              <UserAvatar user={profileUser} size="sm" />

              <View style={styles.identity}>
                <Text style={styles.username}>{profileUser.name}</Text>

                <View style={styles.profileMeta}>
                  <View style={styles.onlineStatus}>
                    <View style={styles.onlineDot} />
                    <Text style={[styles.smallText, styles.onlineText]}>
                      (online)
                    </Text>
                  </View>

                  <Text style={styles.smallText}>67 Reviews made</Text>
                </View>
              </View>
            </View>

            <View style={styles.bioBubble}>
              <Text style={styles.bioText}>Hi there!</Text>
            </View>
          </View>

          <View style={styles.divider} />
        </View>

        <View style={[styles.sidebar, wide && styles.sidebarWide]}>
          <View style={styles.genresCard}>
            <Text style={styles.title}>Favorite genres:</Text>

            {genres.map((genre) => (
              <Text key={genre} style={styles.smallText}>
                • {genre}
              </Text>
            ))}
          </View>

          <View style={styles.friendsCard}>
            <Text style={styles.title}>Friends:</Text>

            {friends.map((friend) => (
              <View key={friend.id} style={styles.row}>
                <UserAvatar user={friend} />
                <Text style={styles.rowText}>{friend.name}</Text>
              </View>
            ))}
          </View>
        </View>

        {!wide && <CommentsCard />}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
  },
  layout: {
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
    gap: 16,
  },
  layoutWide: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  title: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
  rowText: {
    flex: 1,
    color: "#ffffff",
    fontSize: 14,
  },
  smallText: {
    color: "#ffffff",
    fontSize: 12,
    lineHeight: 17,
  },
  commentsCard: {
    backgroundColor: "#807c9f",
    borderRadius: 30,
    padding: 18,
    gap: 12,
  },
  commentsWide: {
    width: 165,
    marginTop: 24,
    minHeight: 280,
  },
  profileCard: {
    backgroundColor: "#807c9f",
    borderRadius: 30,
    minHeight: 230,
    overflow: "hidden",
  },
  profileWide: {
    flex: 1,
    minHeight: 370,
  },
  profileContent: {
    padding: 16,
    gap: 12,
  },
  identity: {
    flex: 1,
    gap: 4,
  },
  username: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "600",
  },
  profileMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 12,
    rowGap: 4,
  },
  onlineStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  onlineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#54ff00",
  },
  onlineText: {
    fontStyle: "italic",
  },
  bioBubble: {
    backgroundColor: "#909090",
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bioText: {
    color: "#ffffff",
    fontSize: 16,
    lineHeight: 21,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#ffffff",
  },
  sidebar: {
    gap: 16,
  },
  sidebarWide: {
    width: 155,
  },
  genresCard: {
    backgroundColor: "#807c9f",
    borderRadius: 18,
    padding: 14,
    gap: 4,
  },
  friendsCard: {
    backgroundColor: "#807c9f",
    borderRadius: 30,
    padding: 16,
    gap: 12,
  },
});