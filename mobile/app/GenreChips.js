import React from "react";
import { StyleSheet, View } from "react-native";
import { EchoChip } from "./EchoUI";
import { GENRES } from "./genres";

export default function GenreChips({ selected, onChoose }) {
  return (
    <View style={styles.chips}>
      {GENRES.map(({ value, label }) => (
        <EchoChip key={value} label={label} selected={selected === value} onPress={() => onChoose(value)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
