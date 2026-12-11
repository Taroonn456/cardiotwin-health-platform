"""Train and run a lead-aware residual 2D CNN for ECG image classification."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from sklearn.metrics import roc_auc_score
from torch import nn

from .image_inputs import FORMAT, TILES, scan_tiles
from .ptbxl_reference import CLASSES, SEED, choose_accuracy_threshold, evaluate


class ResidualBlock(nn.Module):
    def __init__(self, channels):
        super().__init__()
        self.layers = nn.Sequential(
            nn.Conv2d(channels, channels, 3, padding=1, bias=False),
            nn.BatchNorm2d(channels), nn.SiLU(),
            nn.Conv2d(channels, channels, 3, padding=1, bias=False),
            nn.BatchNorm2d(channels),
        )
        self.activate = nn.SiLU()

    def forward(self, tensor):
        return self.activate(tensor + self.layers(tensor))


class CardioTwinImageCNN(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Conv2d(1, 8, (5, 7), stride=(2, 4), padding=(2, 3), bias=False),
            nn.BatchNorm2d(8), nn.SiLU(),
            nn.Conv2d(8, 16, 3, stride=2, padding=1, bias=False),
            nn.BatchNorm2d(16), nn.SiLU(), ResidualBlock(16),
            nn.AdaptiveAvgPool2d((3, 4)), nn.Flatten(),
            nn.Linear(16 * 3 * 4, 32), nn.SiLU(),
        )
        self.head = nn.Sequential(
            nn.Linear(TILES * 32, 160), nn.LayerNorm(160), nn.SiLU(),
            nn.Dropout(0.18), nn.Linear(160, len(CLASSES)),
        )

    def forward(self, images):
        count, leads, height, width = images.shape
        panels = images.reshape(count * leads, 1, height, width).contiguous(memory_format=torch.channels_last)
        return self.head(self.encoder(panels).reshape(count, -1))


@torch.inference_mode()
def probabilities(model, images, indices, batch_size, device):
    model.eval()
    return np.concatenate([
        model(torch.from_numpy(images[batch.numpy()]).to(device=device, dtype=torch.float32) / 255.0)
        .sigmoid().cpu().numpy()
        for batch in indices.split(batch_size)
    ])


def train(cache, output, epochs, batch_size, threads, device):
    torch.manual_seed(SEED)
    torch.set_num_threads(threads)
    with np.load(cache, allow_pickle=False) as arrays:
        if str(arrays["format"]) != FORMAT:
            raise ValueError("Unexpected image cache format.")
        images = arrays["images"]
        targets, folds = arrays["labels"], arrays["folds"]
    train_ids, val_ids, test_ids = [
        torch.from_numpy(np.flatnonzero(mask)) for mask in (folds < 9, folds == 9, folds == 10)
    ]
    output.mkdir(parents=True, exist_ok=True)
    model = CardioTwinImageCNN().to(device=device, memory_format=torch.channels_last)
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.0025, weight_decay=0.001)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs, eta_min=0.00025)
    weights = torch.tensor(targets, dtype=torch.float32, device=device)
    prevalence = weights[train_ids.to(device)].mean(dim=0)
    criterion = nn.BCEWithLogitsLoss(pos_weight=((1 - prevalence) / prevalence).sqrt())
    val_y = targets[val_ids.numpy()]
    best_auc, history = -1.0, []
    checkpoint_path = output / "cardiotwin_image_cnn.pt"
    print(f"Training on {len(train_ids):,} rendered ECGs on {device}.", flush=True)
    for epoch in range(1, epochs + 1):
        model.train()
        loss_total = 0.0
        for batch in train_ids[torch.randperm(len(train_ids))].split(batch_size):
            pixel = torch.from_numpy(images[batch.numpy()]).to(device=device, dtype=torch.float32) / 255.0
            # Small vertical shifts and ink-strength changes vary the rendering.
            pixel = torch.roll(pixel, shifts=int(torch.randint(-2, 3, (1,))), dims=2)
            pixel *= torch.empty((len(batch), 1, 1, 1), device=device).uniform_(0.75, 1.2)
            optimizer.zero_grad(set_to_none=True)
            loss = criterion(model(pixel), weights[batch.to(device)])
            loss.backward()
            optimizer.step()
            loss_total += loss.item() * len(batch)
        scheduler.step()
        val_scores = probabilities(model, images, val_ids, batch_size, device)
        auc = float(roc_auc_score(val_y, val_scores, average="macro"))
        history.append({"epoch": epoch, "loss": loss_total / len(train_ids), "val_macro_auroc": auc})
        print(f"Epoch {epoch}/{epochs} · validation macro AUROC {auc:.4f}", flush=True)
        if auc > best_auc:
            best_auc = auc
            thresholds = choose_accuracy_threshold(val_y, val_scores)
            torch.save({
                "state_dict": model.state_dict(), "format": FORMAT, "labels": list(CLASSES),
                "thresholds": thresholds.tolist(), "selected_epoch": epoch,
            }, checkpoint_path)
    checkpoint = torch.load(checkpoint_path, map_location=device, weights_only=True)
    model.load_state_dict(checkpoint["state_dict"])
    test_scores = probabilities(model, images, test_ids, batch_size, device)
    report = {
        "source": "PTB-XL v1.0.3 rendered ECG waveform panels",
        "evaluation_domain": "rendered test panels, no independent scan benchmark",
        "architecture": "Lead-aware residual 2D CNN", "selected_epoch": checkpoint["selected_epoch"],
        "train_records": len(train_ids), "validation_records": len(val_ids), "test_records": len(test_ids),
        "history": history,
        "test": evaluate(targets[test_ids.numpy()], test_scores, np.asarray(checkpoint["thresholds"])),
    }
    (output / "metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report["test"], indent=2), flush=True)


def predict(image, checkpoint):
    state = torch.load(checkpoint, map_location="cpu", weights_only=True)
    if state["format"] != FORMAT or tuple(state["labels"]) != CLASSES:
        raise ValueError("Checkpoint does not match the image-input contract.")
    model = CardioTwinImageCNN()
    model.load_state_dict(state["state_dict"])
    tiles = scan_tiles(image)
    score = probabilities(model, tiles[None], torch.arange(1), 1, "cpu")[0]
    return {
        "model": "CardioTwin image CNN",
        "image_domain_validated": False,
        "scores": {label: float(value) for label, value in zip(CLASSES, score)},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    fitting = commands.add_parser("train")
    fitting.add_argument("--cache", type=Path, required=True)
    fitting.add_argument("--output", type=Path, default=Path("results"))
    fitting.add_argument("--epochs", type=int, default=8)
    fitting.add_argument("--batch-size", type=int, default=96)
    fitting.add_argument("--threads", type=int, default=4)
    fitting.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    scoring = commands.add_parser("predict")
    scoring.add_argument("--image", type=Path, required=True)
    scoring.add_argument("--model", type=Path, required=True)
    args = parser.parse_args()
    if args.command == "train":
        train(args.cache, args.output, args.epochs, args.batch_size, args.threads, args.device)
    else:
        torch.set_num_threads(2)
        print(json.dumps(predict(args.image, args.model), indent=2))


if __name__ == "__main__":
    main()
