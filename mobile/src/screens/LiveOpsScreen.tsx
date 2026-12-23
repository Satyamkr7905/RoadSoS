import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { api } from "../api";
import { useRealtime } from "../ws";
import type { Incident, WsMessage } from "../types";
import { colors, severityColor } from "../theme";

export function LiveOpsScreen() {
  const nav = useNavigation<any>();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setIncidents(await api.listIncidents());
    } catch {
      /* offline / backend down */
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onMessage = useCallback((msg: WsMessage) => {
    if (msg.event === "incident.created" || msg.event === "incident.updated") {
      const incoming = msg.payload as Incident;
      setIncidents((prev) => [incoming, ...prev.filter((i) => i.id !== incoming.id)]);
    } else if (msg.event === "ambulance.update") {
      const { incident_id, ambulance } = msg.payload;
      setIncidents((prev) =>
        prev.map((i) => (i.id === incident_id ? { ...i, ambulance } : i))
      );
    }
  }, []);
  const { connected } = useRealtime(onMessage);

  return (
    <View style={styles.container}>
      <View style={styles.statusBar}>
        <View style={[styles.dot, { backgroundColor: connected ? colors.emerald : colors.amber }]} />
        <Text style={styles.statusText}>
          {connected ? "Live feed connected" : "Reconnecting…"}
        </Text>
        <Text style={styles.count}>{incidents.length} incidents</Text>
      </View>

      <FlatList
        data={incidents}
        keyExtractor={(i) => i.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        contentContainerStyle={{ padding: 12, gap: 10 }}
        ListEmptyComponent={
          <Text style={styles.empty}>No incidents yet. Report one from the SOS tab.</Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => nav.navigate("Incident", { id: item.id })}
          >
            <View style={styles.row}>
              <Text style={styles.id}>{item.id}</Text>
              <View style={[styles.badge, { backgroundColor: severityColor[item.severity] }]}>
                <Text style={styles.badgeText}>{item.severity}</Text>
              </View>
            </View>
            <Text style={styles.desc} numberOfLines={2}>
              {item.description}
            </Text>
            <Text style={styles.meta}>
              {item.status.replace("_", " ")}
              {item.hospital ? ` · → ${item.hospital.name}` : ""}
              {item.ambulance ? ` · 🚑 ETA ${item.ambulance.eta_min}m` : ""}
            </Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  statusBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: colors.textMuted, fontSize: 13 },
  count: { marginLeft: "auto", color: colors.textMuted, fontSize: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  id: { fontFamily: "monospace", color: colors.textMuted, fontSize: 12 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  desc: { color: colors.text, fontSize: 15, marginTop: 6, fontWeight: "500" },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  empty: { color: colors.textMuted, textAlign: "center", marginTop: 40 },
});
