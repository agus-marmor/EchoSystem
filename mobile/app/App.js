import React from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Image,
  ActivityIndicator,
  Alert,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import {
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";
import { Avatar, HeroUINativeProvider } from "heroui-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Ionicons } from "@expo/vector-icons";
import "./global.css";
import ProfileScreen from "./ProfileScreen";
import FriendsScreen from "./FriendsScreen";
import LoginScreen from "./LoginScreen";
import { authClient } from "./auth-client";

const COVER = require("./assets/roloepana.jpg");

const reviews = [
  {
    id: "1",
    username: "agus_marmor67",
    text: "Escuchas mírame a los ojos me salvó la vida. Gracias Rafael Blanco",
    rating: "4.5",
  },
  {
    id: "2",
    username: "vee",
    text: "Es lo mejor del mundo! No puedo esperar por mírame a los ojos 2",
    rating: "5",
  },
];

const recommendations = [
  "Recommended Song!",
  "Best Rated Song!",
  "Worst Rated Song!",
];

function HeaderButton({ label, symbol, icon, color, active = false, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.headerButton}
      onPress={onPress}
    >
      {icon ? (
        <Ionicons
          name={active ? icon : `${icon}-outline`}
          size={28}
          color={color ?? (active ? "#d6d6d6" : "#4e4d4d")}
        />
      ) : (
        <Text style={[styles.headerIcon, active && styles.activeIcon]}>
          {symbol}
        </Text>
      )}
    </Pressable>
  );
}

function Header({ screen, onNavigate, user }) {
  return (
    <View style={styles.header}>
      <HeaderButton
        label="Home"
        icon="home"
        color="#d6d6d6"
        active={screen === "home"}
        onPress={() => onNavigate("home")}
      />
      {/* Friends */}
      <HeaderButton
        label="Friends"
        icon="people"
        color="#d6d6d6"
        active={screen === "friends"}
        onPress={() => onNavigate("friends")}
      />
      {/* Favorites */}
      <HeaderButton label="Favorites" icon="star" color="#ffe000" active />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Search"
        style={styles.searchBar}
      >
        <View style={styles.searchCircle} />
      </Pressable>
      {/* Profile */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Profile"
        style={styles.profileButton}
        onPress={() => onNavigate("profile")}
      >
        <Avatar size="sm" alt="Profile picture">
          {user?.image && <Avatar.Image source={{ uri: user.image }} />}
          <Avatar.Fallback>
            {user?.name?.trim().charAt(0).toUpperCase() || "?"}
          </Avatar.Fallback>
        </Avatar>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Menu"
        style={styles.menuButton}
      >
        <Text style={styles.menuIcon}>⋮</Text>
      </Pressable>
    </View>
  );
}

function RecommendationButton({ title }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      style={styles.recommendationButton}
    >
      <Image source={COVER} style={styles.recommendationCover} />
      <Text style={styles.recommendationText}>{title}</Text>
    </Pressable>
  );
}

function ShareIcon() {
  return (
    <View style={styles.shareIcon}>
      <View style={[styles.shareLine, styles.shareLineTop]} />
      <View style={[styles.shareLine, styles.shareLineBottom]} />
      <View style={[styles.shareDot, styles.shareDotLeft]} />
      <View style={[styles.shareDot, styles.shareDotTop]} />
      <View style={[styles.shareDot, styles.shareDotBottom]} />
    </View>
  );
}

function ReviewCard({ review }) {
  return (
    <View style={styles.reviewCard}>
      <View style={styles.reviewTop}>
        <Image source={COVER} style={styles.reviewCover} />

        <View style={styles.reviewContent}>
          <View style={styles.authorRow}>
            <View style={styles.authorAvatar} />
            <Text style={styles.username}>{review.username}</Text>
          </View>

          <Text style={styles.reviewText}>{review.text}</Text>
        </View>
      </View>

      <View style={styles.reviewBottom}>
        <View style={styles.rating}>
          <Text style={styles.ratingStar}>★</Text>
          <Text style={styles.ratingText}>{review.rating}/5</Text>
        </View>

        <View style={styles.reviewActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Like review by ${review.username}`}
            hitSlop={8}
          >
            <Text style={styles.actionIcon}>♡</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Share review by ${review.username}`}
            hitSlop={8}
          >
            <ShareIcon />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export default function App() {
  const [screen, setScreen] = React.useState("home");
  const [loginNotice, setLoginNotice] = React.useState(null);
  const [isEndingSession, setIsEndingSession] = React.useState(false);
  const endingSession = React.useRef(false);
  const { data: session, isPending, error, refetch } = authClient.useSession();
  const user = isEndingSession ? null : session?.user;
  const sessionUnavailable = error && error.status !== 401;

  React.useEffect(() => {
    if (
      screen === "profile" &&
      !user &&
      !isPending &&
      !sessionUnavailable &&
      !isEndingSession
    ) {
      setScreen("login");
    }
  }, [screen, user, isPending, sessionUnavailable, isEndingSession]);

  function goHome() {
    setLoginNotice(null);
    setScreen("home");
  }

  async function handleSignedIn() {
    await refetch();
    setLoginNotice(null);
    setScreen("profile");
  }

  const handleEndSession = React.useCallback(async (expired) => {
    if (endingSession.current) return;

    endingSession.current = true;
    setIsEndingSession(true);

    try {
      try {
        const { error: signOutError } = await authClient.signOut();
        if (signOutError) throw signOutError;
      } catch {
        if (!expired) {
          const cookie = await authClient.getCookie().catch(() => null);
          if (cookie !== "") {
            Alert.alert("Could not sign out", "Try signing out again.");
            return;
          }

          Alert.alert(
            "Signed out on this device",
            "EchoSystem could not confirm sign-out on the server.",
          );
        }
      }

      setLoginNotice(expired ? "Your session ended. Please sign in again." : null);
      setScreen(expired ? "login" : "home");
      void refetch();
    } finally {
      endingSession.current = false;
      setIsEndingSession(false);
    }
  }, [refetch]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <HeroUINativeProvider>
        <SafeAreaProvider>
          <SafeAreaView style={styles.safeArea}>
            <StatusBar style="light" />

            {screen !== "login" && (
              <Header screen={screen} onNavigate={setScreen} user={user} />
            )}

            {screen === "login" && (
              <LoginScreen
                onBack={goHome}
                onSignedIn={handleSignedIn}
                initialNotice={loginNotice}
              />
            )}

            {screen === "profile" && user && (
              <ProfileScreen
                key={session.session.id}
                onEndSession={handleEndSession}
              />
            )}

            {screen === "profile" && !user && (
              <View style={styles.sessionStatus}>
                {sessionUnavailable && !isEndingSession ? (
                  <>
                    <Text style={styles.sessionStatusText}>
                      Could not check your session. Try again.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void refetch()}
                      hitSlop={8}
                    >
                      <Text style={styles.sessionRetryText}>Try again</Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <ActivityIndicator color="#ffffff" />
                    <Text style={styles.sessionStatusText}>
                      {isEndingSession ? "Signing out..." : "Checking your session..."}
                    </Text>
                  </>
                )}
              </View>
            )}

            {screen === "friends" && <FriendsScreen />}

            {screen === "home" && (
              <ScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.feed}>
                  <View style={styles.recommendations}>
                    {recommendations.map((title) => (
                      <RecommendationButton key={title} title={title} />
                    ))}
                  </View>

                  <View style={styles.reviewList}>
                    {reviews.map((review) => (
                      <ReviewCard key={review.id} review={review} />
                    ))}
                  </View>
                </View>
              </ScrollView>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: "#444444",
  },
  sessionStatus: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 18,
  },
  sessionStatusText: {
    color: "#ffffff",
    textAlign: "center",
  },
  sessionRetryText: {
    color: "#ffffff",
    textDecorationLine: "underline",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#666666",
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 9,
  },
  headerButton: {
    width: 34,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  headerIcon: {
    color: "#dddddd",
    fontSize: 36,
    lineHeight: 40,
  },
  activeIcon: {
    color: "#ffe000",
  },
  searchBar: {
    flex: 1,
    minWidth: 20,
    height: 27,
    borderRadius: 20,
    backgroundColor: "#444444",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  searchCircle: {
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: "#696969",
  },
  profileButton: {
    alignItems: "center",
    justifyContent: "center",
  },
  profileImage: {
    width: 40,
    height: 40,
    borderRadius: 40,
  },
  menuButton: {
    width: 17,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#dddddd",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 3,
  },
  menuIcon: {
    color: "#444444",
    fontSize: 24,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  feed: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    flexGrow: 1,
    backgroundColor: "#807c9f",
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    padding: 16,
    paddingBottom: 32,
  },
  recommendations: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 18,
  },
  recommendationButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#222222",
    borderRadius: 18,
    paddingHorizontal: 8,
    paddingVertical: 9,
    minHeight: 48,
  },
  recommendationCover: {
    width: 25,
    height: 25,
    borderWidth: 1,
    borderColor: "#c9c9c9",
    resizeMode: "cover",
  },
  recommendationText: {
    flex: 1,
    color: "#eeeeee",
    fontSize: 10,
    lineHeight: 13,
  },
  reviewList: {
    gap: 18,
  },
  reviewCard: {
    backgroundColor: "#222222",
    borderRadius: 9,
    padding: 13,
  },
  reviewTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  reviewCover: {
    width: 57,
    height: 57,
    borderWidth: 1,
    borderColor: "#dddddd",
    resizeMode: "cover",
  },
  reviewContent: {
    flex: 1,
  },
  authorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 5,
  },
  authorAvatar: {
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: "#dddddd",
  },
  username: {
    flex: 1,
    color: "#f1f1f1",
    fontSize: 16,
  },
  reviewText: {
    color: "#eeeeee",
    fontSize: 12,
    lineHeight: 17,
  },
  reviewBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 5,
  },
  rating: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  ratingStar: {
    color: "#ffe000",
    fontSize: 23,
  },
  ratingText: {
    color: "#eeeeee",
    fontSize: 13,
  },
  reviewActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 22,
    paddingRight: 3,
  },
  actionIcon: {
    color: "#dddddd",
    fontSize: 30,
    lineHeight: 32,
  },
  shareIcon: {
    width: 22,
    height: 24,
  },
  shareDot: {
    position: "absolute",
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: "#dddddd",
    backgroundColor: "#222222",
  },
  shareDotLeft: {
    left: 0,
    top: 9,
  },
  shareDotTop: {
    right: 0,
    top: 1,
  },
  shareDotBottom: {
    right: 0,
    bottom: 0,
  },
  shareLine: {
    position: "absolute",
    left: 4,
    width: 15,
    height: 1.5,
    backgroundColor: "#dddddd",
  },
  shareLineTop: {
    top: 8,
    transform: [{ rotate: "-30deg" }],
  },
  shareLineBottom: {
    top: 16,
    transform: [{ rotate: "30deg" }],
  },
});
