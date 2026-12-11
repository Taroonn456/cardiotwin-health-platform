from pathlib import Path
import sys

from huggingface_hub import snapshot_download
from extractor import MODEL_ID, REVISION

snapshot_download(
    MODEL_ID, revision=REVISION,
    local_dir=Path(sys.argv[1]) if len(sys.argv) > 1 else Path("model"),
    allow_patterns=["model.safetensors", "config.json", "tokenizer.json",
                    "tokenizer_config.json", "special_tokens_map.json", "sentencepiece.bpe.model"],
)
