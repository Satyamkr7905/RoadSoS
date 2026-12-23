import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { PageHeader } from "../components/PageHeader";
import type { EmergencyExtract } from "../lib/types";
import { severityColor } from "../lib/format";
import { enqueueSOS } from "../lib/offline";

const SAMPLE_PHRASES = [
  "Bike accident near Whitefield, rider unconscious, bleeding heavily, need ambulance urgently.",
  "Truck hit pedestrian on MG Road, victim trapped, severe injuries.",
  "Minor scratch between two cars near Indiranagar, no injuries.",
  "Rollover on Outer Ring Road, fire on engine, driver not breathing.",
];

export function ReportSOS() {
  const navigate = useNavigate();
  const [description, setDescription] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationText, setLocationText] = useState("");
  const [phone, setPhone] = useState("");
  const [extract, setExtract] = useState<EmergencyExtract | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queuedMsg, setQueuedMsg] = useState<string | null>(null);

  // ── Voice recording ────────────────────────────────────────────────────
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  useEffect(() => {
    // Auto-fetch geolocation once.
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setCoords({ lat: 12.9716, lng: 77.5946 }),
      { enableHighAccuracy: true, timeout: 4000 }
    );
  }, []);

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        stream.getTracks().forEach((t) => t.stop());
        setTranscribing(true);
        try {
          const res = await api.transcribe(blob);
          if (res.error || !res.transcription.text?.trim()) {
            setError(res.error || "Could not transcribe audio. Please type your report.");
            return;
          }
          setDescription(res.transcription.text);
          if (res.emergency) setExtract(res.emergency);
          if (res.transcription.engine === "mock-fallback") {
            setError(
              "Voice decode failed — showing a sample report. Edit the text or type your own."
            );
          } else {
            setError(null);
          }
        } catch (err: any) {
          setError(err.message || String(err));
        } finally {
          setTranscribing(false);
        }
      };
      recorder.start();
      mediaRef.current = recorder;
      setRecording(true);
    } catch (err: any) {
      setError("Microphone permission denied. Type the report instead.");
    }
  }

  function stopRecording() {
    mediaRef.current?.stop();
    setRecording(false);
  }

  async function runExtract() {
    if (!description.trim()) return;
    setExtracting(true);
    setError(null);
    try {
      const res = await api.extract(description);
      setExtract(res);
    } catch (err: any) {
      setError(err.message || String(err));
    } finally {
      setExtracting(false);
    }
  }

  async function submit() {
    if (!description.trim()) return;
    setSubmitting(true);
    setError(null);
    setQueuedMsg(null);

    const payload = {
      description,
      location: coords || undefined,
      location_text: locationText || extract?.location || undefined,
      reporter_phone: phone || undefined,
      source: (extract ? "voice" : "text") as "voice" | "text",
    };

    // Offline-first: if there's no network, queue locally and auto-send later.
    if (!navigator.onLine) {
      await enqueueSOS(payload);
      window.dispatchEvent(new CustomEvent("roadsos:queued"));
      setSubmitting(false);
      setQueuedMsg(
        "📴 You're offline. SOS saved on this device and will auto-send the moment you're back online."
      );
      return;
    }

    try {
      const incident = await api.reportIncident(payload);
      navigate(`/incidents/${incident.id}`);
    } catch (err: any) {
      // Network failed mid-request — queue it rather than lose the emergency.
      await enqueueSOS(payload);
      window.dispatchEvent(new CustomEvent("roadsos:queued"));
      setQueuedMsg(
        "⚠️ Couldn't reach the server. SOS saved locally and will be retried automatically."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-5xl mx-auto">
      <PageHeader
        eyebrow="Report an Emergency"
        title="Voice-first SOS"
        subtitle="Speak the situation, or type it. Our agents extract location, severity and dispatch the right response."
      />

      <div className="grid lg:grid-cols-5 gap-4">
        <div className="card p-5 lg:col-span-3 space-y-4">
          {/* Voice */}
          <div className="rounded-2xl bg-gradient-to-br from-rose-500/10 via-violet-500/10 to-cyan-500/10 border border-slate-200 p-5 text-center">
            <div className="text-xs uppercase tracking-wider text-slate-500 mb-2">
              Tap and speak
            </div>
            <div className="relative inline-block">
              <button
                onClick={recording ? stopRecording : startRecording}
                disabled={transcribing}
                className={`h-24 w-24 rounded-full grid place-items-center text-3xl transition-all ${
                  recording
                    ? "bg-rose-500 text-white shadow-glow"
                    : "bg-white hover:bg-slate-100 border border-slate-200 shadow-sm"
                }`}
              >
                {transcribing ? "…" : recording ? "■" : "🎙️"}
              </button>
              {recording && (
                <span className="absolute inset-0 rounded-full ring-4 ring-rose-400/40 animate-pulseRing pointer-events-none" />
              )}
            </div>
            <div className="mt-2 text-sm text-slate-600">
              {transcribing
                ? "Transcribing & extracting…"
                : recording
                ? "Listening — tap to stop"
                : "Tap the mic, or type below"}
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-500">Emergency description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="e.g. Bike accident near Whitefield, rider unconscious…"
              className="mt-1 w-full rounded-xl bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent-violet"
            />
            <div className="flex flex-wrap gap-2 mt-2">
              {SAMPLE_PHRASES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDescription(p)}
                  className="chip bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  {p.slice(0, 38)}…
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-500">Approx. location</label>
              <input
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                placeholder={extract?.location || "Auto-detected from text"}
                className="mt-1 w-full rounded-xl bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 p-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Phone (optional)</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 …"
                className="mt-1 w-full rounded-xl bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 p-2.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={runExtract} disabled={extracting || !description} className="btn-ghost">
              {extracting ? "Analyzing…" : "🧠 Extract details only"}
            </button>
            <button onClick={submit} disabled={submitting || !description} className="btn-primary">
              {submitting ? "Dispatching crew…" : "🚨 Trigger SOS & dispatch"}
            </button>
            {coords && (
              <span className="text-xs text-slate-500">
                📍 {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
              </span>
            )}
          </div>

          {error ? <div className="text-sm text-rose-600">{error}</div> : null}
          {queuedMsg ? (
            <div className="text-sm rounded-xl border border-amber-300 bg-amber-50 text-amber-700 p-3">
              {queuedMsg}
            </div>
          ) : null}
        </div>

        {/* Preview */}
        <div className="card p-5 lg:col-span-2">
          <h3 className="font-semibold mb-3 text-slate-900">AI extraction preview</h3>
          {!extract && (
            <div className="text-sm text-slate-500 italic">
              Run "Extract details only" or trigger SOS to see structured AI output.
            </div>
          )}
          {extract && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`chip border ${severityColor(extract.severity)}`}>
                  {extract.severity}
                </span>
                <span className="chip bg-slate-100 text-slate-600">{extract.emergency_type}</span>
                <span className="chip bg-cyan-500/15 text-cyan-700">
                  conf {(extract.confidence * 100).toFixed(0)}%
                </span>
              </div>
              <Row k="Location" v={extract.location || "—"} />
              <Row k="Vehicle" v={extract.vehicle_type || "—"} />
              <Row k="Victim state" v={extract.victim_state || "—"} />
              {extract.reasoning && (
                <div>
                  <div className="text-xs text-slate-500 mb-1">Reasoning</div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-700">
                    {extract.reasoning}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3 text-sm border-b border-slate-200 pb-2">
      <span className="text-slate-500">{k}</span>
      <span className="text-slate-800 text-right">{v}</span>
    </div>
  );
}
