import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "./theme";

export default function CircleNotice({ title = "Your circle", heading = "Friends coming soon", children }) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Ionicons name="heart-outline" size={21} color={colors.lavender} accessible={false} />
      </View>
      <View style={styles.notice}>
        <Text style={styles.heading}>{heading}</Text>
        <Text style={styles.detail}>{children}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: "stretch", gap: 12, padding: 16, borderRadius: 18,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { flexShrink: 1, color: colors.text, fontSize: 19, fontWeight: "700" },
  notice: {
    gap: 5, padding: 14, borderWidth: 1, borderStyle: "dashed", borderRadius: 12,
    borderColor: colors.strongBorder, backgroundColor: colors.field,
  },
  heading: { color: colors.text, fontWeight: "600" },
  detail: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
