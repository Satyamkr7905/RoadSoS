/**
 * Backend connection config.
 *
 * IMPORTANT: phones/emulators can't reach "localhost" — that points at the
 * device itself. Set API_HOST to your computer's LAN IP (e.g. 192.168.1.20)
 * running the FastAPI backend, or an ngrok/hosted URL.
 *
 * Find your IP:  Windows → `ipconfig`   macOS/Linux → `ifconfig`
 */

// Change this to your machine's LAN IP where uvicorn runs on :8000.
export const API_HOST = "192.168.1.10";
export const API_PORT = 8000;

export const API_BASE = `http://${API_HOST}:${API_PORT}`;
export const WS_URL = `ws://${API_HOST}:${API_PORT}/ws`;
