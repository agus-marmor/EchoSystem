import React from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Image,
  useWindowDimensions,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Avatar, HeroUINativeProvider } from "heroui-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "./global.css";


// Cover of Mirame a los Ojos by Rafael Blanco
const COVER = require("./assets/roloepana.jpg");

// Lyrics
const lyrics = `Mírame a los ojos y
serás la mujer que
Dios me envió

Si no puedes quién
lo sabrá, la veracidad
de tu amor

No es que esté
dudando, me
preocupo por ti

Actúas muy extraño
como alguien que no
conocí`;

function Cover({ small = false }) {
  return (
    <View style={[styles.cover, small && styles.smallCover]}>
      <Image source={COVER} style={styles.coverImage} />
    </View>
  );
}

function HeaderButton({ children }) {
  return (
    <Pressable accessibilityRole="button" style={styles.headerButton}>
      <Text style={styles.buttonIcon}>{children}</Text>
    </Pressable>
  );
}

function LyricsCard() {
  return (
    <View style={styles.lyricsCard}>
      <Text style={styles.lyricsTitle}>Lyrics:</Text>
      <Text style={styles.lyricsText}>{lyrics}</Text>
    </View>
  );
}

export default function App() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider>
        <SafeAreaProvider>
          <SafeAreaView style={styles.safeArea}>
            <StatusBar style="light" />

            <ScrollView contentContainerStyle={styles.page}>
              <Text style={styles.pageLabel}>Song Page</Text>

              <View style={styles.frame}>
                {/* Header */}
                <View style={styles.header}>
                  {/* Back button */}
                  <HeaderButton>‹</HeaderButton>

                  {/* Home button */}
                  <HeaderButton>⌂</HeaderButton>

                  {/* Star button */}
                  <Pressable accessibilityRole="button">
                    <Text style={styles.headerStar}>★</Text>
                  </Pressable>

                  {/* Search bar */}
                  <View style={styles.search}>
                    <Text style={styles.searchIcon}>⌕</Text>
                  </View>

                  {/* Profile button using HeroUI Native */}
                  <Image
                    source={{
                      uri: "https://charts-static.billboard.com/img/2003/03/kanye-west-0wf-344x344.jpg",
                    }}
                    style={{ width: 40, height: 40, borderRadius: 40 }}
                    onLoad={() => console.log("IMAGE LOADED")}
                    onError={(event) =>
                      console.log("IMAGE ERROR:", event.nativeEvent.error)
                    }
                  />
                  {/* Menu button */}
                  <Pressable
                    accessibilityRole="button"
                    style={styles.menuButton}
                  >
                    <Text style={styles.buttonIcon}>☰</Text>
                  </Pressable>
                </View>

                {/* Main content */}
                <View style={[styles.content, wide && styles.wideContent]}>
                  {wide && <LyricsCard />}

                  {/* Song card */}
                  <View style={[styles.songCard, wide && styles.wideSongCard]}>
                    <View style={styles.songDetails}>
                      <Cover />

                      <View style={styles.songInfo}>
                        <Text style={styles.songTitle}>Mírame a los Ojos</Text>

                        <Text style={styles.artist}>Rafael Blanco</Text>

                        <View style={styles.rating}>
                          <Text style={styles.ratingNumber}>4.2/5</Text>
                          <Text style={styles.ratingStar}>★</Text>
                          <Text style={styles.reviewCount}>(67 Reviews)</Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.divider} />
                    <View style={styles.songBody} />
                  </View>

                  {!wide && <LyricsCard />}

                  {/* More songs */}
                  <View style={[styles.moreCard, wide && styles.wideMoreCard]}>
                    <Text style={styles.moreTitle}>More from this artist:</Text>

                    {[1, 2, 3].map((item) => (
                      <View key={item} style={styles.moreSong}>
                        <Cover small />
                        <Text style={styles.moreSongTitle}>
                          Somos{"\n"}Nulos
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#202020",
  },
  page: {
    padding: 16,
    paddingBottom: 32,
  },
  pageLabel: {
    color: "#929292",
    fontSize: 14,
    marginBottom: 10,
  },
  frame: {
    backgroundColor: "#444444",
    borderWidth: 2,
    borderColor: "#505050",
    overflow: "hidden",
  },
  header: {
    backgroundColor: "#575757",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
  },
  headerButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#d9d9d9",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonIcon: {
    color: "#444444",
    fontSize: 26,
    lineHeight: 30,
  },
  headerStar: {
    color: "#d9d9d9",
    fontSize: 38,
  },
  search: {
    flex: 1,
    minWidth: 20,
    height: 32,
    borderRadius: 22,
    backgroundColor: "#454545",
    justifyContent: "center",
    paddingLeft: 8,
  },
  searchIcon: {
    color: "#d9d9d9",
    fontSize: 25,
  },
  menuButton: {
    width: 22,
    height: 38,
    borderRadius: 14,
    backgroundColor: "#d9d9d9",
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    padding: 18,
    gap: 22,
  },
  wideContent: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "center",
    paddingTop: 22,
    gap: 28,
  },
  songCard: {
    backgroundColor: "#d9d9d9",
    borderTopLeftRadius: 42,
    borderTopRightRadius: 42,
    overflow: "hidden",
  },
  wideSongCard: {
    flex: 1,
    maxWidth: 550,
    minHeight: 510,
  },
  songDetails: {
    padding: 22,
    gap: 18,
  },
  cover: {
    width: 150,
    height: 150,
    backgroundColor: "#142018",
    borderWidth: 3,
    borderColor: "#c4c4c4",
    alignItems: "center",
    justifyContent: "center",
  },
  coverImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  songInfo: {
    gap: 12,
  },
  songTitle: {
    color: "#202020",
    fontSize: 26,
  },
  artist: {
    color: "#242424",
    fontSize: 20,
    fontStyle: "italic",
  },
  rating: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 5,
    marginTop: 10,
  },
  ratingNumber: {
    color: "#202020",
    fontSize: 24,
  },
  ratingStar: {
    color: "#f5bf60",
    fontSize: 34,
  },
  reviewCount: {
    color: "#202020",
    fontSize: 19,
  },
  divider: {
    height: 1,
    backgroundColor: "#eeeeee",
  },
  songBody: {
    minHeight: 100,
  },
  lyricsCard: {
    backgroundColor: "#d9d9d9",
    borderRadius: 42,
    padding: 24,
    flexShrink: 1,
  },
  lyricsTitle: {
    color: "#202020",
    fontSize: 27,
    marginBottom: 24,
  },
  lyricsText: {
    color: "#202020",
    fontSize: 18,
    lineHeight: 23,
  },
  moreCard: {
    backgroundColor: "#d9d9d9",
    borderTopLeftRadius: 42,
    borderTopRightRadius: 42,
    padding: 24,
    gap: 16,
  },
  wideMoreCard: {
    width: 190,
    marginTop: 155,
  },
  moreTitle: {
    color: "#151515",
    fontSize: 18,
  },
  moreSong: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  smallCover: {
    width: 60,
    height: 60,
    borderWidth: 2,
  },
  moreSongTitle: {
    color: "#202020",
    fontSize: 17,
    flexShrink: 1,
  },
  buttonIcon: {
    color: '#444444',
    fontSize: 26,
    lineHeight: 30,
  },
  headerStar: {
    color: '#d9d9d9',
    fontSize: 38,
  },
  search: {
    flex: 1,
    minWidth: 20,
    height: 32,
    borderRadius: 22,
    backgroundColor: '#454545',
    justifyContent: 'center',
    paddingLeft: 8,
  },
  searchIcon: {
    color: '#d9d9d9',
    fontSize: 25,
  },
  menuButton: {
    width: 22,
    height: 38,
    borderRadius: 14,
    backgroundColor: '#d9d9d9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 18,
    gap: 22,
  },
  wideContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingTop: 22,
    gap: 28,
  },
  songCard: {
    backgroundColor: '#d9d9d9',
    borderTopLeftRadius: 42,
    borderTopRightRadius: 42,
    overflow: 'hidden',
  },
  wideSongCard: {
    flex: 1,
    maxWidth: 550,
    minHeight: 510,
  },
  songDetails: {
    padding: 22,
    gap: 18,
  },
  cover: {
    width: 150,
    height: 150,
    backgroundColor: '#142018',
    borderWidth: 3,
    borderColor: '#c4c4c4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  coverNote: {
    color: '#6b856e',
    fontSize: 58,
  },
  songInfo: {
    gap: 12,
  },
  songTitle: {
    color: '#202020',
    fontSize: 26,
  },
  artist: {
    color: '#242424',
    fontSize: 20,
    fontStyle: 'italic',
  },
  rating: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
  },
  ratingNumber: {
    color: '#202020',
    fontSize: 24,
  },
  ratingStar: {
    color: '#f5bf60',
    fontSize: 34,
  },
  reviewCount: {
    color: '#202020',
    fontSize: 19,
  },
  divider: {
    height: 1,
    backgroundColor: '#eeeeee',
  },
  songBody: {
    minHeight: 100,
  },
  lyricsCard: {
    backgroundColor: '#d9d9d9',
    borderRadius: 42,
    padding: 24,
    flexShrink: 1,
  },
  lyricsTitle: {
    color: '#202020',
    fontSize: 27,
    marginBottom: 24,
  },
  lyricsText: {
    color: '#202020',
    fontSize: 18,
    lineHeight: 23,
  },
  moreCard: {
    backgroundColor: '#d9d9d9',
    borderTopLeftRadius: 42,
    borderTopRightRadius: 42,
    padding: 24,
    gap: 16,
  },
  wideMoreCard: {
    width: 190,
    marginTop: 155,
  },
  moreTitle: {
    color: '#151515',
    fontSize: 18,
  },
  moreSong: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  smallCover: {
    width: 60,
    height: 60,
    borderWidth: 2,
  },
  moreSongTitle: {
    color: '#202020',
    fontSize: 17,
    flexShrink: 1,
  },
});