"""Phone number normalization for SMS (E.164) and WhatsApp (digits only)."""

from __future__ import annotations

import re


def _digits(raw: str) -> str:
    return re.sub(r"\D", "", raw.strip())


def normalize_sms_phone(raw: str, default_country: str = "91") -> str:
    """Convert user input to E.164 for Twilio (+917033688853)."""
    text = raw.strip()
    if not text:
        raise ValueError("Phone number is required")

    cc = _digits(default_country) or "91"

    if text.startswith("+"):
        digits = _digits(text)
        if len(digits) < 10:
            raise ValueError(f"Invalid phone number: {raw}")
        return f"+{digits}"

    digits = _digits(text)
    if not digits:
        raise ValueError(f"Invalid phone number: {raw}")

    # Local Indian mobile: 7033688853 → +917033688853
    if len(digits) == 10 and digits[0] in "6789":
        return f"+{cc}{digits}"

    # Leading zero: 07033688853 → +917033688853
    if len(digits) == 11 and digits.startswith("0"):
        return f"+{cc}{digits[1:]}"

    # Already includes country code without +
    if len(digits) >= 11:
        return f"+{digits}"

    return f"+{cc}{digits}"


def normalize_whatsapp_phone(raw: str, default_country: str = "91") -> str:
    """Meta Cloud API expects international digits without '+'."""
    return normalize_sms_phone(raw, default_country).lstrip("+")


def normalize_twilio_from(raw: str) -> str:
    """Ensure the Twilio sender number is E.164."""
    text = raw.strip()
    if text.startswith("+"):
        return f"+{_digits(text)}"
    digits = _digits(text)
    return f"+{digits}" if digits else text
