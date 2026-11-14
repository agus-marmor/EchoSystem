import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Avatar, Button } from "heroui-native";
import { colors } from "./theme";

export function EchoBrand() {
  return (
    <View style={styles.brand}>
      <View style={styles.brandIcon} importantForAccessibility="no">
        <View style={styles.brandRing}>
          <View style={styles.brandDot} />
        </View>
      </View>
      <Text style={styles.brandName}>EchoSystem</Text>
    </View>
  );
}

export function EchoAvatar({ name, uri, size = 36 }) {
  return (
    <Avatar
      alt={name ? `${name}'s avatar` : "Account avatar"}
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
    >
      {uri ? <Avatar.Image source={{ uri }} /> : null}
      <Avatar.Fallback style={styles.avatarFallback}>
        <Text style={[styles.initial, { fontSize: Math.round(size * 0.38) }]}>
          {name?.trim().charAt(0).toUpperCase() || "?"}
        </Text>
      </Avatar.Fallback>
    </Avatar>
  );
}

export function EchoButton({ children, emphasis = "primary", style, ...props }) {
  return (
    <Button
      variant={emphasis === "outline" ? "secondary" : "primary"}
      style={[styles.button, buttonStyles[emphasis], style]}
      {...props}
    >
      <Button.Label style={emphasis === "outline" ? styles.outlineLabel : styles.buttonLabel}>
        {children}
      </Button.Label>
    </Button>
  );
}

export function EchoChip({ label, selected, onPress, disabled = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
    </Pressable>
  );
}

const stripeKeys = Array.from({ length: 44 }, (_, index) => index);

export function SignalBackdrop({ bright = false }) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.backdrop, bright && styles.brightBackdrop]}
    >
      {stripeKeys.map((key) => (
        <View key={key} style={[styles.stripe, bright && styles.brightStripe]} />
      ))}
    </View>
  );
}

const wave = [6, 18, 29, 22, 10, 8, 14, 12, 5, 7, 10, 17, 20, 11, 14, 27, 32, 22, 8, 19, 25, 20, 9, 7, 11, 6, 20, 28, 20, 12, 8, 18, 26, 17, 7];

export function SignalWave() {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.wave}
    >
      {wave.map((height, index) => (
        <View
          key={index}
          style={[
            styles.bar,
            { height },
            index % 9 === 0 && styles.accentBar,
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  brandIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.selected,
    alignItems: "center",
    justifyContent: "center",
  },
  brandRing: {
    width: 15,
    height: 15,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.lime,
    alignItems: "center",
    justifyContent: "center",
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.lime,
  },
  brandName: {
    color: colors.lavender,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.75,
  },
  avatar: {
    borderWidth: 1,
    borderColor: "#8274B5",
    backgroundColor: colors.selected,
    overflow: "hidden",
  },
  avatarFallback: {
    backgroundColor: colors.selected,
  },
  initial: {
    color: colors.lavender,
    fontWeight: "700",
  },
  button: {
    minHeight: 42,
    borderRadius: 11,
  },
  buttonLabel: {
    color: colors.background,
    fontWeight: "700",
  },
  outlineLabel: {
    color: colors.lavender,
    fontWeight: "600",
  },
  chip: {
    minHeight: 36,
    justifyContent: "center",
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.strongBorder,
    borderRadius: 20,
    backgroundColor: colors.field,
  },
  chipSelected: {
    borderColor: colors.lavender,
    backgroundColor: colors.selected,
  },
  chipLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  chipLabelSelected: {
    color: colors.lime,
  },
  dimmed: {
    opacity: 0.55,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: "row",
    backgroundColor: "#20182D",
    backgroundImage: "linear-gradient(120deg, #181420 0%, #1C1726 55%, #332146 100%)",
  },
  brightBackdrop: {
    backgroundColor: "#514366",
    backgroundImage: "linear-gradient(110deg, #372B50 0%, #8274B5 50%, #30203E 100%)",
  },
  stripe: {
    flex: 1,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: "#B69AFF16",
  },
  brightStripe: {
    borderLeftColor: "#F0EBF833",
  },
  wave: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 12,
  },
  bar: {
    flex: 1,
    borderRadius: 5,
    backgroundColor: "#8274B5",
    opacity: 0.78,
  },
  accentBar: {
    backgroundColor: colors.lime,
  },
});

const buttonStyles = StyleSheet.create({
  primary: {
    backgroundColor: colors.lavender,
  },
  lime: {
    backgroundColor: colors.lime,
  },
  outline: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.strongBorder,
  },
});
