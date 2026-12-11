"""CardioNER XLM-R inference for report text with source spans."""
import re
from collections import defaultdict
from pathlib import Path


MODEL_ID = "UMCU/CardioNER.eu_XLMR"
REVISION = "1736b292b28a23696efab9018655858fa24625a7"
TYPES = ("DISEASE", "MEDICATION", "PROCEDURE", "SYMPTOM")
MAX_ENTITIES = 30


def surrounding_sentence(text, start, end):
    left, right = 0, len(text)
    for boundary in re.finditer(r"(?<=[.!?])\s+|\n+", text):
        if boundary.end() <= start:
            left = boundary.end()
        elif boundary.start() >= end:
            right = boundary.start()
            break
    return text[left:right].strip()


def assemble_entities(text, tokens, label_ids, threshold):
    entities = []
    for kind in TYPES:
        active = None
        begin, inside = label_ids[f"B-{kind}"], label_ids[f"I-{kind}"]
        for (start, end), probs in [*tokens, ((len(text), len(text)), None)]:
            b, i = (probs[begin], probs[inside]) if probs is not None else (0, 0)
            extends = active is not None and i >= threshold and i > b and not text[active[1]:start].strip()
            if extends:
                active[1] = end
                active[2].append(i)
                continue
            if active is not None:
                first, last, confidence = active
                span = text[first:last]
                first += len(span) - len(span.lstrip())
                phrase = span.strip().rstrip(".,;:!?")
                last = first + len(phrase)
                if any(char.isalpha() for char in phrase) and len(phrase) <= 200:
                    entities.append({"type": kind, "text": phrase, "start": first, "end": last,
                                     "score": round(sum(confidence) / len(confidence), 4),
                                     "sentence": surrounding_sentence(text, first, last)})
                active = None
            if max(b, i) >= threshold and end > start:
                active = [start, end, [max(b, i)]]
    return sorted(entities, key=lambda item: item["start"])[:MAX_ENTITIES]


def extract(text, model_dir, threshold=0.65):
    import torch
    with torch.inference_mode():
        return _extract(text, model_dir, threshold)


def _extract(text, model_dir, threshold):
    from model_runtime import load_model
    tokenizer, model, labels = load_model(model_dir.resolve())
    encoded = tokenizer(text, return_offsets_mapping=True, return_overflowing_tokens=True,
                        max_length=256, stride=48, truncation=True, padding=True, return_tensors="pt")
    offsets = encoded.pop("offset_mapping").tolist()
    encoded.pop("overflow_to_sample_mapping")
    votes = defaultdict(list)
    # One chunk at a time keeps CPU activation memory bounded.
    for idx, pairs in enumerate(offsets):
        logits = model(encoded["input_ids"][idx:idx + 1], encoded["attention_mask"][idx:idx + 1])
        probabilities = logits[0].float().sigmoid().tolist()
        for (start, end), values in zip(pairs, probabilities):
            if end > start:
                votes[start, end].append(values)
    tokens = [(offset, [sum(col) / len(passes) for col in zip(*passes)])
              for offset, passes in sorted(votes.items())]
    return assemble_entities(text, tokens, labels, threshold)
