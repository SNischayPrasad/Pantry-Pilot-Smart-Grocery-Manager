"""Pantry Pilot ingest microservice — receipt OCR + barcode lookup.

OCR strategy (first that works wins):
  1. text/plain upload  → parse lines directly
  2. pytesseract available (+ tesseract binary) → OCR the image, then parse
  3. stub result (the demo receipt) so the end-to-end flow always works

Barcode strategy:
  1. small local table of common Indian EANs
  2. optional Open Food Facts lookup when BARCODE_ONLINE=1
  3. "890" (GS1 India) prefix heuristic → Unknown/Misc
"""
from __future__ import annotations

import io
import json
import os
import urllib.request

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from parser import guess_category, parse_lines

app = FastAPI(title="Pantry Pilot Ingest", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

MAX_BYTES = 5 * 1024 * 1024
ALLOWED = {"image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf", "text/plain"}

STUB_ITEMS = [
    {"name": "Amul Milk", "qty": 1, "unit": "L", "price": 64.0, "category": "Dairy"},
    {"name": "Tomato", "qty": 1, "unit": "KG", "price": 32.0, "category": "Vegetables"},
    {"name": "Parle-G", "qty": 1, "unit": "PACK", "price": 10.0, "category": "Snacks"},
]

BARCODES = {
    "8901262010015": {"name": "Amul Taaza Milk", "unit": "L", "category": "Dairy"},
    "8901063010017": {"name": "Parle-G", "unit": "PACK", "category": "Snacks"},
    "8901058851298": {"name": "Maggi Noodles", "unit": "PACK", "category": "Snacks"},
    "8901725181109": {"name": "Aashirvaad Atta", "unit": "KG", "category": "Staples"},
    "8906002090017": {"name": "Tata Salt", "unit": "KG", "category": "Staples"},
    "8901030865278": {"name": "Surf Excel", "unit": "PACK", "category": "Household"},
}


def _ocr_image(data: bytes) -> str | None:
    try:
        import pytesseract  # type: ignore
        from PIL import Image  # type: ignore
    except ImportError:
        return None
    try:
        return pytesseract.image_to_string(Image.open(io.BytesIO(data)))
    except Exception:  # tesseract binary missing, bad image, ...
        return None


@app.get("/health")
def health():
    return {"ok": True, "service": "pantry-pilot-ingest"}


@app.post("/ocr/receipt")
async def ocr(file: UploadFile):
    if file.content_type not in ALLOWED:
        raise HTTPException(415, f"Unsupported type {file.content_type}")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File too large (5 MB max)")

    if file.content_type == "text/plain":
        return {"items": parse_lines(data.decode("utf-8", "ignore")), "engine": "text"}

    text = _ocr_image(data)
    if text:
        items = parse_lines(text)
        if items:
            return {"items": items, "engine": "tesseract", "raw": text}

    # Stub: pretend OCR result so the demo flow works without tesseract.
    return {"items": STUB_ITEMS, "engine": "stub"}


@app.get("/barcode/{code}")
def by_barcode(code: str):
    if code in BARCODES:
        return BARCODES[code]
    if os.getenv("BARCODE_ONLINE") == "1":
        try:
            with urllib.request.urlopen(f"https://world.openfoodfacts.org/api/v2/product/{code}.json", timeout=4) as r:
                p = json.load(r).get("product") or {}
                name = p.get("product_name")
                if name:
                    return {"name": name, "unit": "PIECE", "category": guess_category(name)}
        except Exception:
            pass
    if code.startswith("890"):
        return {"name": "Unknown", "unit": "PIECE", "category": "Misc", "hint": "GS1 India product"}
    return {"name": "Unknown", "unit": "PIECE", "category": "Misc"}
