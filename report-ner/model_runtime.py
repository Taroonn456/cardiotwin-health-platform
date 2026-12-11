"""Lazy local model runtime; never execute repository-provided model code."""
import json
import os
from functools import lru_cache
from pathlib import Path
import torch
from torch import nn
from safetensors.torch import load_file
from transformers import AutoTokenizer, XLMRobertaConfig, XLMRobertaModel
from extractor import TYPES

class CardioNER(nn.Module):
    def __init__(self, config):
        super().__init__()
        self.backbone = XLMRobertaModel(config)
        prior = config.hidden_size
        layers = []
        for width in config.classifier_hidden_layers:
            layers.extend((nn.Linear(prior, width), nn.ReLU(), nn.Dropout(config.classifier_dropout)))
            prior = width
        self.classifier = nn.Sequential(*layers, nn.Linear(prior, config.num_labels))

    def forward(self, input_ids, attention_mask):
        return self.classifier(self.backbone(input_ids, attention_mask=attention_mask).last_hidden_state)


@lru_cache(maxsize=1)
def load_model(path: Path):
    torch.set_num_threads(int(os.getenv("CARDIONER_THREADS", "2")))
    config = XLMRobertaConfig.from_dict(json.loads((path / "config.json").read_text()))
    expected = {"O", *(f"{role}-{kind}" for kind in TYPES for role in ("B", "I"))}
    if set(config.id2label.values()) != expected:
        raise ValueError("The model has an unexpected label map.")
    tokenizer = AutoTokenizer.from_pretrained(path, local_files_only=True, use_fast=True)
    with torch.device("meta"):
        model = CardioNER(config)
    model.load_state_dict(load_file(path / "model.safetensors"), strict=True, assign=True)
    embedding = model.backbone.embeddings
    embedding.position_ids = torch.arange(config.max_position_embeddings).expand(1, -1)
    embedding.token_type_ids = torch.zeros_like(embedding.position_ids)
    return tokenizer, model.eval(), config.label2id


