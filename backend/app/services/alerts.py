"""SMS / WhatsApp notification service (Twilio + Meta Cloud API)."""

from __future__ import annotations

from typing import List, Optional

import httpx

from ..config import get_settings
from ..models.schemas import AlertResult, Incident
from .phone import normalize_sms_phone, normalize_twilio_from, normalize_whatsapp_phone

# Twilio REST error codes → short user-facing hints
_TWILIO_HINTS = {
    21211: "Invalid phone number — use +91XXXXXXXXXX (country code required).",
    21608: "Twilio trial account — verify this number at console.twilio.com first.",
    21610: "Unsubscribed recipient — they opted out of SMS.",
    21408: "Permission denied — your Twilio number cannot SMS this destination.",
}


def _build_message(incident: Incident) -> str:
    parts = [
        "RoadSoS Emergency Alert",
        f"Incident: {incident.id}",
        f"Severity: {incident.severity.value.upper()}  Priority: {incident.priority.value.upper()}",
        f"Type: {incident.vehicle_type or 'unknown vehicle'}",
    ]
    if incident.location:
        parts.append(
            f"Location: https://maps.google.com/?q={incident.location.lat},{incident.location.lng}"
        )
    elif incident.location_text:
        parts.append(f"Location: {incident.location_text}")
    if incident.hospital:
        parts.append(f"Dispatching to: {incident.hospital.name} ({incident.hospital.distance_km} km)")
    if incident.route:
        parts.append(f"ETA: {incident.route.duration_min} min")
    return "\n".join(parts)


def _twilio_error_detail(exc: httpx.HTTPStatusError) -> str:
    try:
        payload = exc.response.json()
        code = payload.get("code")
        message = payload.get("message") or str(exc)
        if code in _TWILIO_HINTS:
            return _TWILIO_HINTS[code]
        return f"{message} (Twilio error {code})" if code else message
    except Exception:
        return str(exc)


async def _send_twilio_sms(to: str, body: str) -> AlertResult:
    settings = get_settings()
    if not settings.twilio_enabled:
        return AlertResult(channel="sms", to=to, status="mocked", provider="twilio")
    try:
        to_e164 = normalize_sms_phone(to, settings.twilio_default_country_code)
        from_num = normalize_twilio_from(settings.twilio_from_number)
        url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json"
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(
                url,
                auth=(settings.twilio_account_sid, settings.twilio_auth_token),
                data={"From": from_num, "To": to_e164, "Body": body},
            )
            resp.raise_for_status()
            payload = resp.json()
        return AlertResult(
            channel="sms",
            to=to_e164,
            status=payload.get("status", "queued"),
            provider="twilio",
            message_sid=payload.get("sid"),
        )
    except ValueError as exc:
        return AlertResult(channel="sms", to=to, status=f"error:{exc}", provider="twilio")
    except httpx.HTTPStatusError as exc:
        return AlertResult(
            channel="sms",
            to=to,
            status=f"error:{_twilio_error_detail(exc)}",
            provider="twilio",
        )
    except Exception as exc:
        return AlertResult(channel="sms", to=to, status=f"error:{exc}", provider="twilio")


async def _send_whatsapp(to: str, body: str) -> AlertResult:
    settings = get_settings()
    if not settings.whatsapp_enabled:
        return AlertResult(channel="whatsapp", to=to, status="mocked", provider="meta-cloud")
    try:
        to_wa = normalize_whatsapp_phone(to, settings.twilio_default_country_code)
        url = f"https://graph.facebook.com/v20.0/{settings.whatsapp_phone_id}/messages"
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(
                url,
                headers={"Authorization": f"Bearer {settings.whatsapp_token}"},
                json={
                    "messaging_product": "whatsapp",
                    "to": to_wa,
                    "type": "text",
                    "text": {"body": body},
                },
            )
            resp.raise_for_status()
        return AlertResult(channel="whatsapp", to=to_wa, status="sent", provider="meta-cloud")
    except ValueError as exc:
        return AlertResult(channel="whatsapp", to=to, status=f"error:{exc}", provider="meta-cloud")
    except httpx.HTTPStatusError as exc:
        detail = str(exc)
        try:
            payload = exc.response.json()
            err = payload.get("error", {})
            detail = err.get("message") or detail
        except Exception:
            pass
        return AlertResult(channel="whatsapp", to=to, status=f"error:{detail}", provider="meta-cloud")
    except Exception as exc:
        return AlertResult(channel="whatsapp", to=to, status=f"error:{exc}", provider="meta-cloud")


async def send_alerts(incident: Incident, phone_numbers: List[str], channels: List[str]) -> List[AlertResult]:
    body = _build_message(incident)
    results: List[AlertResult] = []
    for phone in phone_numbers:
        for channel in channels:
            if channel == "sms":
                results.append(await _send_twilio_sms(phone, body))
            elif channel == "whatsapp":
                results.append(await _send_whatsapp(phone, body))
    return results
