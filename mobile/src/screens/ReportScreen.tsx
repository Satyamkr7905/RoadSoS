import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Audio } from "expo-av";
import * as Location from "expo-location";
import { useNavigation } from "@react-navigation/native";
import { api } from "../api";
import type { EmergencyExtract } from "../types";
import { colors, severityColor } from "../theme";

const SAMPLES = [
  "Bike accident near Whitefield, rider unconscious, bleeding heavily.",
  "Truck hit pedestrian on MG Road, victim trapped, severe injuries.",
  "Minor scratch between two cars near Indiranagar, no injuries.",
];

export function ReportScreen() {
  const nav = useNavigation<any>();
  const [description, setDescription] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [extract, setExtract] = useState<EmergencyExtract | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === "granted") {
          const pos = await Location.getCurrentPositionAsync({});
          setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        } else {
          setCoords({ lat: 12.9716, lng: 77.5946 });
        }
      } catch {
        setCoords({ lat: 12.9716, lng: 77.5946 });
      }
    })();
  }, []);

  async function startRec() {
    try {
      await Audio.requestPermissionsAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      setRecording(recording);
    } catch (e: any) {
      Alert.alert("Mic error", e.message || String(e));
    }
  }

  async function stopRec() {
    if (!recording) return;
    setBusy(true);
    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      setRecording(null);
      if (uri) {
        const res = await api.transcribe(uri);
        setDescription(res.transcription.text);
        setExtract(res.emergency);
      }
    } catch (e: any) {
      Alert.alert("Transcription failed", e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  async function runExtract() {
    if (!description.trim()) return;
    setBusy(true);
    try {
      setExtract(await api.extract(description));
    } catch (e: any) {
      Alert.alert("Error", e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!description.trim()) return;
    setBusy(true);
    try {
      const inc = await api.reportIncident({
        description,
        location: coords || undefined,
        location_text: extract?.location || undefined,
        source: extract ? "voice" : "text",
      });
      nav.navigate("Incident", { id: inc.id });
    } catch (e: any) {
      Alert.alert("Dispatch failed", e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={styles.voiceBox}>
        <Text style={styles.muted}>Tap and speak</Text>
        <TouchableOpacity
          style={[styles.mic, recording && styles.micActive]}
          onPress={recording ? stopRec : startRec}
          disabled={busy}
        >
          <Text style={{ fontSize: 34 }}>{recording ? "■" : "🎙️"}</Text>
        </TouchableOpacity>
        <Text style={styles.muted}>
          {recording ? "Listening — tap to stop" : "Tap the mic, or type below"}
        </Text>
      </View>

      <Text style={styles.label}>Emergency description</Text>
      <TextInput
        style={styles.input}
        value={description}
        onChangeText={setDescription}
        placeholder="e.g. Bike accident near Whitefield…"
        placeholderTextColor={colors.textMuted}
        multiline
      />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {SAMPLES.map((s) => (
          <TouchableOpacity key={s} style={styles.chip} onPress={() => setDescription(s)}>
            <Text style={styles.chipText}>{s.slice(0, 26)}…</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <TouchableOpacity style={[styles.btn, styles.ghost]} onPress={runExtract} disabled={busy}>
          <Text style={styles.ghostText}>🧠 Extract</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, styles.primary]} onPress={submit} disabled={busy}>
          <Text style={styles.primaryText}>🚨 Trigger SOS</Text>
        </TouchableOpacity>
      </View>

      {coords && (
        <Text style={styles.muted}>
          📍 {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
        </Text>
      )}

      {busy && <ActivityIndicator color={colors.primary} />}

      {extract && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>AI extraction</Text>
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginVertical: 6 }}>
            <View style={[styles.badge, { backgroundColor: severityColor[extract.severity] }]}>
              <Text style={styles.badgeText}>{extract.severity}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.violet }]}>
              <Text style={styles.badgeText}>{extract.emergency_type}</Text>
            </View>
          </View>
          <Text style={styles.kv}>Location: {extract.location || "—"}</Text>
          <Text style={styles.kv}>Vehicle: {extract.vehicle_type || "—"}</Text>
          <Text style={styles.kv}>Victim: {extract.victim_state || "—"}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  voiceBox: {
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  mic: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  micActive: { backgroundColor: colors.primary },
  muted: { color: colors.textMuted, fontSize: 13 },
  label: { color: colors.textMuted, fontSize: 12 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    color: colors.text,
    minHeight: 80,
    textAlignVertical: "top",
  },
  chip: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipText: { color: colors.textMuted, fontSize: 12 },
  btn: { flex: 1, borderRadius: 12, padding: 14, alignItems: "center" },
  ghost: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  ghostText: { color: colors.text, fontWeight: "600" },
  primary: { backgroundColor: colors.primary },
  primaryText: { color: "#fff", fontWeight: "700" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { color: colors.text, fontWeight: "700", fontSize: 15 },
  kv: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
});
