import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, ScrollView } from "react-native";
import MapView, { Circle, PROVIDER_DEFAULT } from "react-native-maps";
import { api } from "../api";
import type { HotspotPrediction } from "../types";
import { colors } from "../theme";

const CENTER = { lat: 12.9716, lng: 77.5946 }; // Bangalore

const RISK_COLOR: Record<string, string> = {
  low: "rgba(8,145,178,0.35)",
  medium: "rgba(217,119,6,0.4)",
  high: "rgba(234,88,12,0.45)",
  extreme: "rgba(225,29,87,0.5)",
};

export function HotspotsScreen() {
  const [data, setData] = useState<HotspotPrediction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setData(await api.hotspotGrid(CENTER.lat, CENTER.lng, 5, 11, 18));
      } catch {
        /* ignore */
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const extreme = data.filter((d) => d.label === "extreme").length;
  const high = data.filter((d) => d.label === "high").length;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 12, gap: 12 }}>
      <Text style={styles.title}>Accident risk — Bangalore @ 18:00</Text>
      <Text style={styles.muted}>XGBoost-predicted hotspots from traffic, weather & time.</Text>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} />
      ) : (
        <>
          <MapView
            provider={PROVIDER_DEFAULT}
            style={styles.map}
            initialRegion={{
              latitude: CENTER.lat,
              longitude: CENTER.lng,
              latitudeDelta: 0.12,
              longitudeDelta: 0.12,
            }}
          >
            {data.map((p, i) => (
              <Circle
                key={i}
                center={{ latitude: p.lat, longitude: p.lng }}
                radius={300 + p.risk * 400}
                fillColor={RISK_COLOR[p.label]}
                strokeColor="transparent"
              />
            ))}
          </MapView>

          <View style={styles.statsRow}>
            <Stat label="Grid points" value={String(data.length)} />
            <Stat label="High" value={String(high)} />
            <Stat label="Extreme" value={String(extreme)} />
          </View>
        </>
      )}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  title: { color: colors.text, fontSize: 18, fontWeight: "700" },
  muted: { color: colors.textMuted, fontSize: 13 },
  map: { height: 340, borderRadius: 16 },
  statsRow: { flexDirection: "row", gap: 10 },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
  },
  statValue: { color: colors.text, fontSize: 24, fontWeight: "700" },
});
