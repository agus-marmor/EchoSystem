import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Alert,
  BackHandler,
  Modal,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import {
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";
import { HeroUINativeProvider } from "heroui-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Ionicons } from "@expo/vector-icons";
import "./global.css";
import ProfileScreen from "./ProfileScreen";
import ProfileSettingsScreen from "./ProfileSettingsScreen";
import LoginScreen from "./LoginScreen";
import MusicScreen from "./MusicScreen";
import HomeScreen from "./HomeScreen";
import ShuffleScreen from "./ShuffleScreen";
import FriendsScreen, { useFriendships } from "./FriendsScreen";
import ListenerScreen from "./ListenerScreen";
import { EchoAvatar, EchoBrand } from "./EchoUI";
import { loadAccount } from "./api-client";
import { colors } from "./theme";
import { authClient } from "./auth-client";

const tabs = [
  { id: "home", label: "Home", icon: "home-outline", activeIcon: "home" },
  { id: "search", label: "Discover", icon: "search-outline", activeIcon: "search" },
  { id: "friends", label: "Friends", icon: "people-outline", activeIcon: "people" },
  { id: "profile", label: "Profile" },
  { id: "shuffle", label: "Echo Shuffle", icon: "shuffle" },
];

function Header({ screen, onNavigate, user, onEndSession, navigationDisabled }) {
  const [menuOpen, setMenuOpen] = useState(false);

  function openScreen(nextScreen) {
    setMenuOpen(false);
    onNavigate(nextScreen);
  }

  function logOut() {
    setMenuOpen(false);
    onEndSession(false);
  }

  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <EchoBrand />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open account menu"
          accessibilityState={{ expanded: menuOpen, disabled: navigationDisabled }}
          disabled={navigationDisabled}
          onPress={() => setMenuOpen(true)}
          style={styles.menuButton}
        >
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.lavender} />
        </Pressable>
      </View>
      <View style={styles.tabBar}>
        {tabs.map(({ id, label, icon, activeIcon }) => {
          const selected = screen === id || (id === "profile" && screen === "profileSettings");
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected, disabled: navigationDisabled }}
              disabled={navigationDisabled}
              onPress={() => onNavigate(id)}
              style={({ pressed }) => [
                styles.tab,
                id === "shuffle" && styles.shuffleTab,
                selected && styles.activeTab,
                (pressed || navigationDisabled) && styles.pressed,
              ]}
            >
              {icon ? (
                <Ionicons
                  name={selected ? activeIcon ?? icon : icon}
                  size={19}
                  color={selected || id === "shuffle" ? colors.lime : colors.lavender}
                />
              ) : (
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <EchoAvatar name={user?.name} uri={user?.image} size={22} />
                </View>
              )}
              <Text style={[
                styles.tabLabel,
                (selected || id === "shuffle") && styles.tabLabelActive,
              ]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close account menu"
            style={StyleSheet.absoluteFill}
            onPress={() => setMenuOpen(false)}
          />
          <View accessibilityViewIsModal style={styles.menu}>
            <View style={styles.menuHeading}>
              <EchoAvatar name={user?.name} uri={user?.image} />
              <Text style={styles.menuName} numberOfLines={2}>{user?.name || "Account"}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close menu"
                onPress={() => setMenuOpen(false)}
                style={styles.menuButton}
              >
                <Ionicons name="close" size={20} color={colors.muted} />
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => openScreen("profileSettings")}
              style={styles.menuItem}
            >
              <Ionicons name="settings-outline" size={20} color={colors.lavender} />
              <Text style={styles.menuLabel}>Profile Settings</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={logOut} style={styles.menuItem}>
              <Ionicons name="log-out-outline" size={20} color={colors.lavender} />
              <Text style={styles.menuLabel}>Log out</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function SignedInScreens({ user, onEndSession }) {
  const [screen, setScreen] = useState("profile");
  const [account, setAccount] = useState(null);
  const [profileError, setProfileError] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [homeAction, setHomeAction] = useState(null);
  const [discoverGenre, setDiscoverGenre] = useState();
  const [listenerId, setListenerId] = useState(null);
  const profileRequest = useRef(null);
  const profileSave = useRef(null);
  const profile = account?.profile;
  const social = useFriendships(profile?._id, onEndSession);
  const headerUser = profile
    ? { name: profile.displayName || user.name, image: profile.avatarUrl }
    : user;

  const reloadProfile = useCallback(async () => {
    if (profileSave.current) return;

    profileRequest.current?.abort();
    const controller = new AbortController();
    profileRequest.current = controller;
    setProfileLoading(true);
    setProfileError("");

    try {
      const result = await loadAccount(controller.signal);
      if (controller.signal.aborted) return;

      setAccount(result);
      if (!result.profile) {
        setProfileError("Your profile is unavailable. Try reloading it in a moment.");
      }
    } catch (error) {
      if (controller.signal.aborted) return;

      if (error.status === 401) {
        void onEndSession(true);
      } else {
        setProfileError("Could not load your profile. Check your connection and try again.");
      }
    } finally {
      if (!controller.signal.aborted) {
        profileRequest.current = null;
        setProfileLoading(false);
      }
    }
  }, [onEndSession]);

  useEffect(() => {
    void reloadProfile();
    return () => profileRequest.current?.abort();
  }, [reloadProfile]);

  useEffect(() => {
    if (!listenerId) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setListenerId(null);
      return true;
    });
    return () => subscription.remove();
  }, [listenerId]);

  function navigate(nextScreen, genre) {
    if (profileSave.current || (nextScreen === "profileSettings" && screen === nextScreen)) return;

    setHomeAction(null);
    setListenerId(null);
    if (nextScreen === "search") setDiscoverGenre(genre);
    setScreen(nextScreen);
    if (nextScreen === "friends" && screen !== nextScreen && !social.busy) social.reload();
    if (nextScreen === "profile" || nextScreen === "profileSettings") {
      void reloadProfile();
    }
  }

  function openListener(id) {
    if (id === profile?._id) navigate("profile");
    else if (id) setListenerId(id);
  }

  function openMyReviews(action) {
    setHomeAction(action);
    setScreen("home");
  }

  function applyProfileChange(updated) {
    profileRequest.current?.abort();
    profileRequest.current = null;
    setProfileLoading(false);
    setProfileError("");
    setAccount((current) => ({ ...current, profile: updated }));
  }

  return (
    <>
      <Header
        screen={screen}
        onNavigate={navigate}
        user={headerUser}
        onEndSession={onEndSession}
        navigationDisabled={profileSaving}
      />

      <View style={listenerId ? styles.hidden : styles.root}>
        {screen === "profile" && (
          <ProfileScreen
            account={account}
            loading={profileLoading}
            problem={profileError}
            onReload={reloadProfile}
            onOpenSettings={() => navigate("profileSettings")}
            onViewReviews={() => openMyReviews("reviews")}
            onWriteReview={() => openMyReviews("write")}
            social={social}
            onOpenFriends={() => navigate("friends")}
            onOpenListener={openListener}
          />
        )}

        {screen === "profileSettings" && (
          <ProfileSettingsScreen
            profile={profile}
            loading={profileLoading}
            problem={profileError}
            onReload={reloadProfile}
            onBack={() => navigate("profile")}
            onEndSession={onEndSession}
            onProfileChange={applyProfileChange}
            saveRequest={profileSave}
            saving={profileSaving}
            onSavingChange={setProfileSaving}
          />
        )}

        {screen === "search" && <MusicScreen initialGenre={discoverGenre} onEndSession={onEndSession} />}

        {screen === "shuffle" && <ShuffleScreen onEndSession={onEndSession} />}

        {screen === "friends" && (
          <FriendsScreen social={social} profileId={profile?._id}
            onOpenListener={openListener} onEndSession={onEndSession} />
        )}

        {screen === "home" && (
          <HomeScreen
            key={homeAction ?? "community"}
            profileId={profile?._id}
            onEndSession={onEndSession}
            onDiscover={(genre) => navigate("search", genre)}
            social={social}
            onOpenFriends={() => navigate("friends")}
            onOpenListener={openListener}
            startWithMyReviews={homeAction !== null}
            startReview={homeAction === "write"}
          />
        )}
      </View>

      {listenerId && (
        <ListenerScreen key={listenerId} id={listenerId} profileId={profile?._id}
          social={social} onBack={() => setListenerId(null)} onOpenListener={openListener}
          onEndSession={onEndSession} />
      )}
    </>
  );
}

export default function App() {
  const [loginNotice, setLoginNotice] = React.useState(null);
  const [isEndingSession, setIsEndingSession] = React.useState(false);
  const endingSession = React.useRef(false);
  const { data: session, isPending, error, refetch } = authClient.useSession();
  const user = isEndingSession ? null : session?.user;
  const checkingSession = isEndingSession || (!user && isPending);
  const initialNotice =
    loginNotice ??
    (error && error.status !== 401
      ? "Could not check your session. Check your connection and try signing in."
      : null);

  function handleSignedIn() {
    setLoginNotice(null);
    return refetch();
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

            {checkingSession && (
              <View style={styles.sessionStatus}>
                <ActivityIndicator color={colors.lavender} />
                <Text style={styles.sessionStatusText}>
                  {isEndingSession ? "Signing out..." : "Checking your session..."}
                </Text>
              </View>
            )}

            {!checkingSession && !user && (
              <LoginScreen
                onSignedIn={handleSignedIn}
                initialNotice={initialNotice}
              />
            )}

            {user && (
              <SignedInScreens
                key={session.session.id}
                user={user}
                onEndSession={handleEndSession}
              />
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
  hidden: {
    display: "none",
  },
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  sessionStatus: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 18,
  },
  sessionStatusText: {
    color: colors.text,
    textAlign: "center",
  },
  header: {
    backgroundColor: colors.background,
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  brandRow: {
    width: "100%",
    maxWidth: 900,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  tabBar: {
    width: "100%",
    maxWidth: 900,
    alignSelf: "center",
    flexDirection: "row",
    gap: 5,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 49,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "transparent",
    paddingVertical: 5,
    paddingHorizontal: 2,
  },
  shuffleTab: {
    flex: 1.28,
    borderColor: "#667945",
    backgroundColor: "#20241A",
  },
  activeTab: {
    borderColor: colors.strongBorder,
    backgroundColor: colors.selected,
  },
  tabLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  tabLabelActive: {
    color: colors.lime,
  },
  menuButton: {
    minWidth: 44,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.65,
  },
  overlay: {
    flex: 1,
    backgroundColor: "#000000AA",
    justifyContent: "center",
    padding: 22,
  },
  menu: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.strongBorder,
    borderRadius: 20,
    padding: 16,
    gap: 10,
  },
  menuHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  menuName: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.field,
  },
  menuLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
});
