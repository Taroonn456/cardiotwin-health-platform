"""Train the PTB-XL superclass model.

python -m cardiotwin_ecg.train --data /path/to/ptb-xl/1.0.3 --out artifacts
"""
import argparse, json, os
import numpy as np
import torch
from sklearn.metrics import roc_auc_score, f1_score
from torch.utils.data import DataLoader, TensorDataset
from .data import CLASSES, load_dataset, split
from .model import ECGResNet


def loader(X, Y, bs, shuffle):
    return DataLoader(TensorDataset(torch.from_numpy(X).permute(0, 2, 1), torch.from_numpy(Y)), batch_size=bs, shuffle=shuffle)


@torch.no_grad()
def predict(model, dl, dev):
    model.eval()
    return np.concatenate([torch.sigmoid(model(x.to(dev))).cpu().numpy() for x, _ in dl])


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--data", required=True); p.add_argument("--out", default="artifacts")
    p.add_argument("--epochs", type=int, default=30); p.add_argument("--bs", type=int, default=64); p.add_argument("--lr", type=float, default=1e-3)
    a = p.parse_args()
    torch.manual_seed(0); np.random.seed(0)
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    X, df, Y = load_dataset(a.data)
    (Xtr, Ytr), (Xva, Yva), (Xte, Yte) = split(X, df, Y)
    tr, va, te = loader(Xtr, Ytr, a.bs, True), loader(Xva, Yva, 256, False), loader(Xte, Yte, 256, False)
    model = ECGResNet().to(dev)
    pos = torch.tensor((len(Ytr) - Ytr.sum(0)) / Ytr.sum(0).clip(1), device=dev)
    lossf = torch.nn.BCEWithLogitsLoss(pos_weight=pos)
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, a.lr, epochs=a.epochs, steps_per_epoch=len(tr))
    os.makedirs(a.out, exist_ok=True); best = 0.0
    for ep in range(a.epochs):
        model.train()
        for x, y in tr:
            x, y = x.to(dev), y.to(dev)
            x = x * (1 + 0.1 * torch.randn(x.size(0), 1, 1, device=dev)) + 0.05 * torch.randn_like(x)  # amplitude + noise augmentation
            opt.zero_grad(); loss = lossf(model(x), y); loss.backward(); opt.step(); sched.step()
        auc = roc_auc_score(Yva, predict(model, va, dev), average="macro")
        print(f"epoch {ep + 1}: val macro AUROC {auc:.4f}")
        if auc > best:
            best = auc; torch.save(model.state_dict(), os.path.join(a.out, "ecg_resnet.pt"))
    model.load_state_dict(torch.load(os.path.join(a.out, "ecg_resnet.pt"), map_location=dev))
    pte = predict(model, te, dev)
    metrics = {
        "dataset": "PTB-XL 1.0.3", "split": "strat_fold 1-8/9/10", "classes": CLASSES, "val_macro_auroc": best,
        "test_macro_auroc": float(roc_auc_score(Yte, pte, average="macro")),
        "test_auroc_per_class": dict(zip(CLASSES, map(float, roc_auc_score(Yte, pte, average=None)))),
        "test_macro_f1@0.5": float(f1_score(Yte, pte > 0.5, average="macro", zero_division=0)),
    }
    json.dump(metrics, open(os.path.join(a.out, "metrics.json"), "w"), indent=2)
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
