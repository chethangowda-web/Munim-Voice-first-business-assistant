import re
from typing import Any


def apply_self_corrections(raw_text: str) -> dict[str, Any]:
    text = (raw_text or "").strip()
    corrections: list[dict[str, str]] = []
    mishears: list[dict[str, str]] = []

    def _num_repl(match: re.Match) -> str:
        old_num, new_num = match.group(1), match.group(2)
        corrections.append({"type": "number", "from": old_num, "to": new_num})
        return new_num

    text = re.sub(
        r"(\d+(?:\.\d+)?)\s*(?:\.{2,}|,)?\s*(?:nahi|nahin|sorry|matlab|i mean)\s*,?\s*(\d+(?:\.\d+)?)",
        _num_repl,
        text,
        flags=re.IGNORECASE,
    )

    def _not_repl(match: re.Match) -> str:
        right_w, wrong_w = match.group(1).strip(), match.group(2).strip()
        mishears.append({"wrong": wrong_w, "right": right_w})
        corrections.append({"type": "item", "from": wrong_w, "to": right_w})
        return right_w

    text = re.sub(
        r"\b([a-zA-Z0-9-]+)\s*,\s*not\s+([a-zA-Z0-9-]+)\b",
        _not_repl,
        text,
        flags=re.IGNORECASE,
    )

    def _hindi_not_repl(match: re.Match) -> str:
        wrong_w, right_w = match.group(1).strip(), match.group(2).strip()
        if wrong_w.isdigit() or right_w.isdigit():
            return match.group(0)
        mishears.append({"wrong": wrong_w, "right": right_w})
        corrections.append({"type": "item", "from": wrong_w, "to": right_w})
        return right_w

    text = re.sub(
        r"\b([a-zA-Z0-9-]+)\s+(?:nahi|nahin)\s*,\s*([a-zA-Z0-9-]+)\b",
        _hindi_not_repl,
        text,
        flags=re.IGNORECASE,
    )

    return {"cleaned_text": text, "corrections": corrections, "mishears": mishears}


def detect_intent(text: str, mode: str = "auto") -> str:
    if mode and mode != "auto":
        return mode
    lower = (text or "").lower()

    if re.search(r"\b(stock\s+add|add\s+stock|add\s+maadu|stock\s+maadu)\b", lower):
        return "stock"
    if re.search(r"\b(expense|kharcha|kharch|bill\s+paid|rent\s+paid|bijli)\b", lower):
        return "expense"
    if re.search(r"\b(shelf walk|catalogue|catalog|add item|rate list)\b", lower):
        return "shelf"
    if re.search(r"\b(ne\s+\d+.*(?:diya|diye|paid|jama|wapas|kottidini|kotte)|paid\s+\d+|received\s+\d+)\b", lower):
        return "payment"
    if re.search(r"\b(reminder|yaad|bhej|bhejo|message)\b", lower):
        return "reminder"
    if re.search(r"\b(kiska|kitni|kitna|baaki|bikri|total|balance|dues|hisab|summary|eshtu|yaaru)\b", lower) and not re.search(r"\b(udhaar|cash|upi)\b", lower):
        return "query"
    if (re.search(r"\bnot\b", lower) or re.search(r"\bnahi\b", lower)) and not re.search(r"\d+", lower):
        return "correction"
    return "sale"


def _cap(s: str) -> str:
    return " ".join(w[:1].upper() + w[1:] for w in s.split() if w)


def parse_sale_transcript(raw_text: str, catalogue: list[dict] | None = None) -> dict[str, Any]:
    catalogue = catalogue or []
    corr = apply_self_corrections(raw_text)
    text = corr["cleaned_text"]

    customer_name = ""
    ko_match = re.match(r"^([A-Za-z]+(?:\s+[A-Za-z]+)?)\s+ko\b", text, re.IGNORECASE)
    if ko_match:
        customer_name = _cap(ko_match.group(1).strip())
    else:
        start_match = re.match(r"^([A-Za-z]+)\b", text)
        if start_match and not re.match(r"^(ek|do|teen|char|paanch|cash|total)$", start_match.group(1), re.IGNORECASE):
            customer_name = _cap(start_match.group(1).strip())

    total = None
    for pat in [r"total\s*(?:is|hai)?\s*(\d+(?:\.\d+)?)", r"(\d+(?:\.\d+)?)\s*(?:rupaye|rupees|rs|₹)"]:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            total = float(m.group(1))
            break

    cash = 0.0
    cash_m = re.search(r"(\d+(?:\.\d+)?)\s*cash\b", text, re.IGNORECASE) or re.search(r"\bcash\s*(\d+(?:\.\d+)?)", text, re.IGNORECASE)
    if cash_m:
        cash = float(cash_m.group(1))

    upi = 0.0
    upi_m = re.search(r"(\d+(?:\.\d+)?)\s*upi\b", text, re.IGNORECASE) or re.search(r"\bupi\s*(\d+(?:\.\d+)?)", text, re.IGNORECASE)
    if upi_m:
        upi = float(upi_m.group(1))

    credit = None
    remainder_is_credit = bool(re.search(r"\bbaaki\s+udhaar\b|\bbaaki\b|\bremaining\s+credit\b", text, re.IGNORECASE))
    if not remainder_is_credit:
        cr_m = re.search(r"(\d+(?:\.\d+)?)\s*(?:udhaar|udhar|credit)\b", text, re.IGNORECASE) or re.search(r"\b(?:udhaar|udhar|credit)\s*(\d+(?:\.\d+)?)", text, re.IGNORECASE)
        if cr_m:
            credit = float(cr_m.group(1))
            if total is None and cash == 0 and upi == 0:
                total = credit

    if total is None and (cash > 0 or upi > 0) and credit is None:
        total = cash + upi
    elif total is None and (cash > 0 or upi > 0) and credit is not None:
        total = cash + upi + credit

    items = []
    for m in re.finditer(r"(\d+(?:\.\d+)?)\s*(kilo|kg|gram|g|packet|pack|piece|pcs|bottle|liter|litre|l)?\s+([a-zA-Z][a-zA-Z0-9-]*)", text, re.IGNORECASE):
        qty = float(m.group(1))
        unit = (m.group(2) or "pcs").lower()
        cand = m.group(3)
        if re.match(r"^(rupaye|rupees|rs|cash|upi|udhaar|udhar|credit|total|baaki)$", cand, re.IGNORECASE):
            continue
        matched_name = next((c["name"] for c in catalogue if c["name"].lower() == cand.lower()), None)
        items.append({"name": matched_name or _cap(cand), "qty": qty, "unit": unit})

    return {
        "intent": "sale",
        "customer_name": customer_name,
        "items": items,
        "total": total,
        "cash": cash,
        "upi": upi,
        "credit": credit,
        "remainder_is_credit": remainder_is_credit,
        "raw_transcript": raw_text,
        "cleaned_transcript": text,
        "corrections": corr["corrections"],
        "mishears": corr["mishears"],
    }


def parse_stock_transcript(raw_text: str, catalogue: list[dict] | None = None) -> dict[str, Any]:
    catalogue = catalogue or []
    corr = apply_self_corrections(raw_text)
    text = corr["cleaned_text"]
    m = re.search(r"(\d+(?:\.\d+)?)\s*(kilo|kg|gram|g|packet|pack|piece|pcs|bottle|liter|litre|l)?\s+([a-zA-Z0-9-]+(?:\s+[a-zA-Z0-9-]+)?)", text, re.IGNORECASE)
    qty = None
    unit = "pcs"
    item_name = ""
    if m:
        qty = float(m.group(1))
        unit = (m.group(2) or "pcs").lower()
        item_name = re.sub(r"\b(stock|add|maadu|karo|mein)\b", "", m.group(3), flags=re.IGNORECASE).strip()
        matched = next((c["name"] for c in catalogue if c["name"].lower() == item_name.lower()), None)
        item_name = matched or _cap(item_name)
    return {"intent": "stock", "item_name": item_name, "qty": qty, "unit": unit, "raw_transcript": raw_text}


def parse_expense_transcript(raw_text: str) -> dict[str, Any]:
    corr = apply_self_corrections(raw_text)
    text = corr["cleaned_text"]
    amt_m = re.search(r"(\d+(?:\.\d+)?)", text)
    amount = float(amt_m.group(1)) if amt_m else None
    mode = "upi" if re.search(r"\bupi\b", text, re.IGNORECASE) else "cash"
    title = re.sub(r"\d+(?:\.\d+)?", "", text)
    title = re.sub(r"\b(rupaye|rupees|rs|₹|expense|kharcha|kharch|cash|upi|paid|for)\b", "", title, flags=re.IGNORECASE)
    title = re.sub(r"\s+", " ", title).strip()
    return {"intent": "expense", "title": _cap(title or "Shop Expense"), "amount": amount, "payment_mode": mode, "raw_transcript": raw_text}


def parse_payment_transcript(raw_text: str) -> dict[str, Any]:
    corr = apply_self_corrections(raw_text)
    text = corr["cleaned_text"]
    name_m = re.match(r"^([A-Za-z]+(?:\s+[A-Za-z]+)?)\s+(?:ne|paid|gave)\b", text, re.IGNORECASE)
    customer_name = _cap(name_m.group(1).strip()) if name_m else ""
    amt_m = re.search(r"(\d+(?:\.\d+)?)", text)
    amount = float(amt_m.group(1)) if amt_m else None
    mode = "upi" if re.search(r"\bupi\b", text, re.IGNORECASE) else "cash"
    return {"intent": "payment", "customer_name": customer_name, "amount": amount, "mode": mode, "raw_transcript": raw_text}


def parse_reminder_transcript(raw_text: str) -> dict[str, Any]:
    lower = (raw_text or "").lower()
    tier = "final" if re.search(r"\b(final|last|aakhri)\b", lower) else "firm" if re.search(r"\b(firm|sakht|strict)\b", lower) else "soft"
    ko_m = re.search(r"\b([A-Za-z]+)\s+ko\b", raw_text or "", re.IGNORECASE)
    return {"intent": "reminder", "customer_name": _cap(ko_m.group(1)) if ko_m else "", "tier": tier, "raw_transcript": raw_text}


def parse_query_transcript(raw_text: str) -> dict[str, Any]:
    lower = (raw_text or "").lower()
    qtype = "dues_all"
    if re.search(r"\b(bikri|sales|aaj ki|today|summary|hisab)\b", lower):
        qtype = "sales_today"
    elif re.search(r"\b(promise|wada|due)\b", lower):
        qtype = "promises_due"
    name_m = re.search(r"\b([a-z]+)\s+ka\s+(?:udhaar|balance|hisab|kitna)", lower)
    cname = _cap(name_m.group(1)) if name_m and name_m.group(1) != "aaj" else None
    if cname:
        qtype = "customer_balance"
    return {"intent": "query", "query_type": qtype, "customer_name": cname, "raw_transcript": raw_text}
