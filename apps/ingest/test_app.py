from fastapi.testclient import TestClient

from app import app
from parser import parse_lines

client = TestClient(app)


def test_parse_lines():
    items = parse_lines("Amul Milk 1L 64.00\nTomato 1 kg Rs 32\nTOTAL 96.00\nParle-G x2 20.00")
    assert [i["name"] for i in items] == ["Amul Milk", "Tomato", "Parle-G"]
    assert items[0]["unit"] == "L" and items[1]["unit"] == "KG" and items[2]["qty"] == 2


def test_text_receipt():
    r = client.post("/ocr/receipt", files={"file": ("r.txt", b"Onion 2kg 76.00", "text/plain")})
    assert r.status_code == 200
    assert r.json()["items"][0] == {"name": "Onion", "qty": 2.0, "unit": "KG", "price": 76.0, "category": "Vegetables"}


def test_image_falls_back_to_stub():
    r = client.post("/ocr/receipt", files={"file": ("r.png", b"\x89PNG", "image/png")})
    assert r.status_code == 200 and len(r.json()["items"]) >= 1


def test_rejects_bad_type():
    r = client.post("/ocr/receipt", files={"file": ("x.exe", b"MZ", "application/octet-stream")})
    assert r.status_code == 415


def test_barcode():
    assert client.get("/barcode/8901262010015").json()["category"] == "Dairy"
    assert client.get("/barcode/0000").json()["name"] == "Unknown"
