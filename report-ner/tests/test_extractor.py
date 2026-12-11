from extractor import TYPES, assemble_entities


def test_negation_and_span_offsets():
    text = "No chest pain. History of atrial fibrillation."
    labels = {f"{role}-{kind}": index for index, (kind, role) in enumerate(
        (kind, role) for kind in TYPES for role in ("B", "I")
    )}
    def token(word, tag):
        start = text.index(word)
        scores = [0.0] * len(labels)
        scores[labels[tag]] = 0.92
        return ((start, start+len(word)), scores)
    tokens = [token("chest", "B-SYMPTOM"), token("pain.", "I-SYMPTOM"),
              token("atrial", "B-DISEASE"), token("fibrillation.", "I-DISEASE")]
    mentions = assemble_entities(text, tokens, labels, .65)
    assert [item["text"] for item in mentions] == ["chest pain", "atrial fibrillation"]
    assert mentions[0]["sentence"] == "No chest pain."
    assert mentions[1]["sentence"] == "History of atrial fibrillation."
    for item in mentions:
        assert text[item["start"]:item["end"]] == item["text"]
