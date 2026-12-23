# RoadSoS Mobile (React Native + Expo)

The native companion app to the RoadSoS web dashboard. It talks to the **same
FastAPI backend** over REST + WebSocket — citizens report emergencies in the
field, dispatchers watch the web dashboard.

## Features
- 📡 **Live Ops** — realtime incident feed (WebSocket), pull-to-refresh
- 🚨 **Report SOS** — voice (expo-av) + text reporting, GPS auto-location, live AI extraction preview
- 🗺️ **Incident detail** — native map with incident, hospital, route polyline and **live ambulance marker**
- 🔥 **Hotspots** — XGBoost risk circles on a native map

## Setup

```bash
cd mobile
npm install
```

### 1. Point the app at your backend
Phones/emulators can't reach `localhost` (that's the device itself). Edit
`src/config.ts` and set `API_HOST` to your computer's LAN IP where the FastAPI
backend runs on port 8000:

```ts
export const API_HOST = "192.168.1.20"; // ← your machine's IP (run `ipconfig`)
```

Make sure the backend is started so it's reachable on the network:
```bash
# in ../backend
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 2. Run it
```bash
npm start          # opens Expo Dev Tools — scan the QR with Expo Go
# or
npm run android
npm run ios
```

Install **Expo Go** on your phone, scan the QR code, and the app loads over your LAN.

## Notes
- Reuses the exact API contract/types from the web app (`src/api.ts`, `src/types.ts`, `src/ws.ts`).
- Maps use `react-native-maps` (Google on Android, Apple on iOS) — no API key needed for basic tiles in Expo Go.
- Voice recording uses `expo-av`; transcription is sent to the backend `/api/voice/transcribe`.
- This is a scaffold: run `npm install` and test on a device/emulator.
