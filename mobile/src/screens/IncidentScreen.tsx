import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from "react-native-maps";
import { useRoute } from "@react-navigation/native";
import { api } from "../api";
import { useRealtime } from "../ws";
import type { Incident, WsMessage } from "../types";
import { colors, severityColor } from "../theme";

export function IncidentScreen() {
  const route = useRoute<any>();
  const id: string = route.params?.id;
  const [incident, setIncident] = useState<Incident | null>(null);

  const refresh = useCallback(async () => {
    try {
      setIncident(await api.getIncident(id));
    } catch {
      /* ignore */
    }
  }, [id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onMessage = useCallback(
    (msg: WsMessage) => {
      if (msg.event === "ambulance.update" && msg.payload.incident_id === id) {
        setIncident((prev) => (prev ? { ...prev, ambulance: msg.payload.ambulance } : prev));
      } else if (
        (msg.event === "incident.updated" || msg.event === "agent.finish") &&
        (msg.payload.id === id || msg.payload.incident_id === id)
      ) {
        refresh();
      }
    },
    [id, refresh]
  );
  useRealtime(onMessage);

  if (!incident) {
    return (
      <View style={[styles.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const loc = incident.location;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 14, gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        <View style={[styles.badge, { backgroundColor: severityColor[incident.severity] }]}>
          <Text style={styles.badgeText}>{incident.severity}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: colors.cyan }]}>
          <Text style={styles.badgeText}>{incident.status.replace("_", " ")}</Text>
        </View>
      </View>

      <Text style={styles.desc}>{incident.description}</Text>

      {loc && (
        <MapView
          provider={PROVIDER_DEFAULT}
          style={styles.map}
          initialRegion={{
            latitude: loc.lat,
            longitude: loc.lng,
            latitudeDelta: 0.05,
            longitudeDelta: 0.05,
          }}
        >
          <Marker
            coordinate={{ latitude: loc.lat, longitude: loc.lng }}
            title="Incident"
            pinColor={severityColor[incident.severity]}
          />
          {incident.hospital && (
            <Marker
              coordinate={{
                latitude: incident.hospital.location.lat,
                longitude: incident.hospital.location.lng,
              }}
              title={incident.hospital.name}
              pinColor={colors.cyan}
            />
          )}
          {incident.ambulance && (
            <Marker
              coordinate={{
                latitude: incident.ambulance.location.lat,
                longitude: incident.ambulance.location.lng,
              }}
              title={`🚑 ${incident.ambulance.id}`}
              description={`ETA ${incident.ambulance.eta_min}m`}
            />
          )}
          {incident.route?.polyline?.length ? (
            <Polyline
              coordinates={incident.route.polyline.map(([la, ln]) => ({
                latitude: la,
                longitude: ln,
              }))}
              strokeColor={colors.violet}
              strokeWidth={4}
            />
          ) : null}
        </MapView>
      )}

      {incident.hospital && (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>🏥 Hospital</Text>
          <Text style={styles.cardValue}>{incident.hospital.name}</Text>
          <Text style={styles.muted}>{incident.hospital.distance_km} km away</Text>
        </View>
      )}

      {incident.ambulance && (
        <View style={[styles.card, { borderColor: colors.primary }]}>
          <Text style={[styles.cardLabel, { color: colors.primary }]}>
            🚑 {incident.ambulance.id}
          </Text>
          <Text style={styles.cardValue}>
            {incident.ambulance.status === "on_scene"
              ? "Arrived on scene ✓"
              : `ETA ${incident.ambulance.eta_min} min`}
          </Text>
          <Text style={styles.muted}>{incident.ambulance.status.replace("_", " ")}</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardLabel}>🤖 Agent crew</Text>
        {incident.agent_log?.map((s, i) => (
          <Text key={i} style={styles.muted}>
            {s.agent} · {s.role} ({s.duration_ms}ms)
          </Text>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  desc: { color: colors.text, fontSize: 16, fontWeight: "600" },
  map: { height: 260, borderRadius: 16 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardLabel: { color: colors.textMuted, fontSize: 12, textTransform: "uppercase" },
  cardValue: { color: colors.text, fontSize: 15, fontWeight: "600", marginTop: 2 },
  muted: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
});
