import React from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EchoAvatar, EchoButton, SignalBackdrop } from "./EchoUI";
import { colors } from "./theme";
import { FriendCircle } from "./FriendsScreen";

export default function ProfileScreen({
  account,
  loading,
  problem,
  onReload,
  onOpenSettings,
  onViewReviews,
  onWriteReview,
  social,
  onOpenFriends,
  onOpenListener,
}) {
  const profile = account?.profile;
  const displayName = profile?.displayName || account?.user?.name || "";
  const genres = profile?.favoriteGenres ?? [];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.heading}>My Profile</Text>
        <Text style={styles.muted}>Share your taste and connect through music.</Text>
      </View>

      <View style={styles.profileCard}>
        {profile && (
          <>
            <View style={styles.cover}>
              <SignalBackdrop bright />
            </View>
            <View style={styles.identityRow}>
              <View style={styles.avatarFrame}>
                <EchoAvatar name={displayName} uri={profile.avatarUrl} size={72} />
              </View>
              <View style={styles.identity}>
                <Text style={styles.displayName}>{displayName}</Text>
                <Text style={styles.muted}>@{profile.username}</Text>
              </View>
            </View>
          </>
        )}

        <View style={styles.cardBody}>
          {loading && (
            <View style={styles.row}>
              <ActivityIndicator color={colors.lavender} />
              <Text style={styles.muted}>Loading your profile...</Text>
            </View>
          )}

          {!!problem && (
            <Text style={styles.error} accessibilityLiveRegion="polite">{problem}</Text>
          )}

          {profile && (
            <>
              <Text style={styles.muted}>
                {profile.bio || "No bio yet. Tell people about your music taste."}
              </Text>
              {genres.length ? (
                <View style={styles.genres}>
                  {genres.map((genre) => (
                    <Text key={genre} style={styles.genreTag}>{genre}</Text>
                  ))}
                </View>
              ) : (
                <Text style={styles.muted}>Add your favorite genres to personalize your profile.</Text>
              )}
            </>
          )}

          {(profile || !loading) && (
            <View style={styles.actions}>
              {profile && <EchoButton onPress={onOpenSettings}>Profile Settings</EchoButton>}
              <EchoButton emphasis="outline" onPress={onReload} isDisabled={loading}>
                Reload profile
              </EchoButton>
            </View>
          )}
        </View>
      </View>

      {profile && (
        <View style={styles.reviewsCard}>
          <Ionicons name="chatbubbles-outline" size={22} color={colors.lavender} />
          <Text accessibilityRole="header" style={styles.sectionTitle}>My reviews and comments</Text>
          <Text style={styles.muted}>Edit your reviews or open their comment threads.</Text>
          <View style={styles.actions}>
            <EchoButton size="sm" emphasis="outline" onPress={onViewReviews}>My reviews</EchoButton>
            <EchoButton size="sm" onPress={onWriteReview}>Review a song</EchoButton>
          </View>
        </View>
      )}
      {profile && (
        <FriendCircle social={social} profileId={profile._id}
          onOpenFriends={onOpenFriends} onOpenListener={onOpenListener} />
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
    gap: 16,
  },
  intro: {
    gap: 5,
  },
  heading: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -0.75,
  },
  profileCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 22,
    overflow: "hidden",
  },
  cover: {
    height: 112,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    paddingHorizontal: 14,
  },
  avatarFrame: {
    alignSelf: "flex-start",
    marginTop: -26,
    padding: 3,
    borderRadius: 39,
    backgroundColor: colors.surface,
  },
  identity: {
    flex: 1,
    paddingTop: 10,
    gap: 3,
  },
  cardBody: {
    padding: 16,
    gap: 12,
  },
  displayName: {
    color: colors.text,
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.45,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "700",
  },
  muted: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  genres: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  genreTag: {
    color: colors.lavender,
    backgroundColor: colors.selected,
    fontSize: 13,
    borderRadius: 14,
    overflow: "hidden",
    paddingVertical: 6,
    paddingHorizontal: 11,
  },
  reviewsCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 9,
  },
  error: {
    color: colors.error,
    fontSize: 14,
  },
});
