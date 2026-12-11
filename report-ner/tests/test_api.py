from fastapi.testclient import TestClient
import app as service
from extractor import TYPES, assemble_entities, surrounding_sentence

TEXT = "No chest pain. History of atrial fibrillation. The patient takes metoprolol. Cardiac MRI was performed."

def synthetic_entities():
    labels = {f"{role}-{kind}": index for index, (kind, role) in enumerate((kind, role) for kind in TYPES for role in ("B", "I"))}
    words = [("chest", "B-SYMPTOM"), ("pain", "I-SYMPTOM"), ("atrial", "B-DISEASE"), ("fibrillation", "I-DISEASE"), ("metoprolol", "B-MEDICATION"), ("Cardiac", "B-PROCEDURE"), ("MRI", "I-PROCEDURE")]
    tokens = []
    for word, label in words:
        start = TEXT.index(word)
        scores = [0.0] * len(labels)
        scores[labels[label]] = .92
        tokens.append(((start, start + len(word)), scores))
    return assemble_entities(TEXT, sorted(tokens), labels, .65)

def client(monkeypatch):
    monkeypatch.setenv("REPORT_NER_TOKEN", "synthetic-test-only")
    return TestClient(service.app)

HEADERS = {"authorization": "Bearer synthetic-test-only"}

def test_all_four_categories_and_original_sentences():
    entities = synthetic_entities()
    assert {e["type"] for e in entities} == set(TYPES)
    assert entities[0]["sentence"] == "No chest pain."
    assert entities[1]["sentence"] == "History of atrial fibrillation."
    assert all(TEXT[e["start"]:e["end"]] == e["text"] for e in entities)

def test_long_sentence_keeps_original_negation_and_uncertainty():
    text = "No " + "additional detail " * 70 + "chest pain, possibly historical."
    start = text.index("chest pain")
    assert surrounding_sentence(text, start, start + 10) == text

def test_authenticated_text_contract(monkeypatch):
    monkeypatch.setattr(service, "extract", lambda text, path: synthetic_entities())
    response = client(monkeypatch).post("/extract", data={"text": TEXT}, headers=HEADERS)
    assert response.status_code == 200
    assert {e["type"] for e in response.json()["entities"]} == set(TYPES)

def test_unauthenticated_rejected_without_extract(monkeypatch):
    monkeypatch.setattr(service, "extract", lambda *args: (_ for _ in ()).throw(AssertionError("must not run")))
    assert client(monkeypatch).post("/extract", data={"text": TEXT}).status_code == 401

def test_missing_service_token(monkeypatch):
    monkeypatch.delenv("REPORT_NER_TOKEN", raising=False)
    assert TestClient(service.app).post("/extract", data={"text": TEXT}).status_code == 503

def test_overlong_text(monkeypatch):
    assert client(monkeypatch).post("/extract", data={"text": "x" * 12001}, headers=HEADERS).status_code == 422

def test_oversized_file(monkeypatch):
    assert client(monkeypatch).post("/extract", files={"file": ("report.png", b"x" * (5*1024*1024+1), "image/png")}, headers=HEADERS).status_code == 413

def test_no_text_pdf_has_remedy(monkeypatch):
    monkeypatch.setattr(service, "read_report", lambda raw: "")
    response = client(monkeypatch).post("/extract", files={"file": ("report.pdf", b"%PDF-", "application/pdf")}, headers=HEADERS)
    assert response.status_code == 422
    assert "image-only PDF" in response.json()["detail"]

def test_unavailable_model_does_not_invent_mentions(monkeypatch):
    def missing(*args): raise OSError("private report must not leak")
    monkeypatch.setattr(service, "extract", missing)
    response = client(monkeypatch).post("/extract", data={"text": TEXT}, headers=HEADERS)
    assert response.status_code == 503
    assert "private report" not in response.text

def test_unsupported_file(monkeypatch):
    assert client(monkeypatch).post("/extract", files={"file": ("report.txt", b"unsupported", "text/plain")}, headers=HEADERS).status_code == 422

def test_two_files_rejected(monkeypatch):
    response = client(monkeypatch).post("/extract", files=[("file", ("one.png", b"x")), ("file", ("two.png", b"y"))], headers=HEADERS)
    assert response.status_code == 422

def report_image(format):
    import io
    from PIL import Image, ImageDraw, ImageFont
    image = Image.new("RGB", (1500, 260), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=28)
    for index, line in enumerate(["No chest pain.", "History of atrial fibrillation.", "The patient takes metoprolol.", "Cardiac MRI was performed."]):
        draw.text((25, 15 + index * 55), line, fill="black", font=font)
    buffer = io.BytesIO()
    image.save(buffer, format=format)
    return buffer.getvalue()

def test_real_png_text_reader():
    text = service.read_report(report_image("PNG"))
    assert "No chest pain." in text
    assert "History of atrial fibrillation." in text
    assert "metoprolol" in text
    assert "Cardiac MRI" in text

def test_real_jpeg_text_reader():
    text = service.read_report(report_image("JPEG"))
    assert "No chest pain." in text
    assert "History of atrial fibrillation." in text

def test_real_image_only_pdf_has_no_text_layer():
    assert not service.read_report(report_image("PDF")).strip()
