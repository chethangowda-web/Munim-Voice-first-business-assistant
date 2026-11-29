import re
from datetime import date, timedelta
from typing import Any

WEEKDAYS = {
    "sunday": 6, "ravivar": 6, "itwar": 6,
    "monday": 0, "somvar": 0,
    "tuesday": 1, "mangalvar": 1,
    "wednesday": 2, "budhvar": 2,
    "thursday": 3, "guruvar": 3, "veervar": 3,
    "friday": 4, "shukravar": 4,
    "saturday": 5, "shanivar": 5,
}


def resolve_date_from_text(text: str, ref_date: date | None = None) -> dict[str, Any]:
    base = ref_date or date.today()
    lower = (text or "").lower()

    for day_name, target_wd in WEEKDAYS.items():
        if re.search(rf"\b{day_name}\b", lower):
            diff = (target_wd - base.weekday() + 7) % 7
            if diff == 0:
                diff = 7
            res = base + timedelta(days=diff)
            return {"iso_date": res.isoformat(), "label": day_name.capitalize(), "disambiguated": False}

    if re.search(r"\bparso\b", lower):
        is_past = bool(re.search(r"\b(tha|the|thi|liya|diya|gaya|last)\b", lower))
        res = base + timedelta(days=(-2 if is_past else 2))
        return {"iso_date": res.isoformat(), "label": "Parso (2 days ago)" if is_past else "Parso (in 2 days)", "disambiguated": True}

    if re.search(r"\bkal\b", lower):
        is_past = bool(re.search(r"\b(tha|the|thi|liya|diya|gaya|aaya|yesterday)\b", lower))
        res = base + timedelta(days=(-1 if is_past else 1))
        return {"iso_date": res.isoformat(), "label": "Kal (Yesterday)" if is_past else "Kal (Tomorrow)", "disambiguated": True}

    if re.search(r"\b(aaj|today)\b", lower):
        return {"iso_date": base.isoformat(), "label": "Aaj (Today)", "disambiguated": False}

    return {"iso_date": (base + timedelta(days=3)).isoformat(), "label": "In 3 days", "disambiguated": False}


def validate_sale_draft(draft: dict[str, Any]) -> dict[str, Any]:
    errors = []
    if not (draft.get("customer_name") or "").strip():
        errors.append("Customer name is missing.")

    total = draft.get("total")
    if total is None or float(total) <= 0:
        errors.append("Total amount must be greater than 0.")
        total = 0.0
    else:
        total = float(total)

    cash = float(draft.get("cash") or 0.0)
    upi = float(draft.get("upi") or 0.0)
    credit = draft.get("credit")

    if cash < 0 or upi < 0:
        errors.append("Cash and UPI amounts cannot be negative.")

    if credit is None or draft.get("remainder_is_credit"):
        credit = max(0.0, total - cash - upi)
    else:
        credit = float(credit)

    if credit < 0:
        errors.append("Credit (udhaar) cannot be negative.")

    if not errors and abs((cash + upi + credit) - total) > 0.01:
        errors.append(
            f"Math mismatch: Cash (₹{cash:g}) + UPI (₹{upi:g}) + Udhaar (₹{credit:g}) = ₹{cash + upi + credit:g} != Total (₹{total:g})."
        )

    valid = len(errors) == 0
    items = draft.get("items") or []
    item_summary = ", ".join(f"{i['qty']:g} {i['unit']} {i['name']}" for i in items) if items else "items"
    read_back = (
        f"{draft['customer_name']}: {item_summary}, total ₹{total:g}, ₹{cash:g} cash, ₹{upi:g} UPI, ₹{credit:g} udhaar. Save karun?"
        if valid
        else errors[0]
    )

    return {
        "valid": valid,
        "errors": errors,
        "normalized": {
            "customer_name": draft.get("customer_name", ""),
            "items": items,
            "total": total,
            "cash": cash,
            "upi": upi,
            "credit": credit,
            "raw_transcript": draft.get("raw_transcript", ""),
        },
        "read_back_text": read_back,
    }


def validate_promise_text(raw_text: str, ref_date: date | None = None) -> dict[str, Any]:
    amt_m = re.search(r"(\d+(?:\.\d+)?)", raw_text or "")
    amount = float(amt_m.group(1)) if amt_m else None
    date_info = resolve_date_from_text(raw_text, ref_date)
    errors = []
    if not amount or amount <= 0:
        errors.append('Promise amount must be greater than 0. Example: "Sunday ko 300 de dunga".')
    valid = len(errors) == 0
    return {
        "valid": valid,
        "errors": errors,
        "normalized": {
            "amount": amount,
            "due_date": date_info["iso_date"],
            "date_label": date_info["label"],
            "raw_transcript": raw_text,
        },
        "read_back_text": (
            f"Aapne {date_info['label']} ({date_info['iso_date']}) ko ₹{amount:g} dene ka wada kiya hai. Confirm karein?"
            if valid
            else errors[0]
        ),
    }
