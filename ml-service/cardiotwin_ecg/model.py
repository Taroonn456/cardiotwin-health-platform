"""1D ResNet for 12-lead ECG multi-label classification (input: batch x 12 x 1000)."""
import torch
from torch import nn


class ResBlock(nn.Module):
    def __init__(self, cin, cout, stride):
        super().__init__()
        self.body = nn.Sequential(
            nn.Conv1d(cin, cout, 7, stride, 3, bias=False), nn.BatchNorm1d(cout), nn.ReLU(inplace=True), nn.Dropout(0.1),
            nn.Conv1d(cout, cout, 7, 1, 3, bias=False), nn.BatchNorm1d(cout),
        )
        self.skip = nn.Identity() if cin == cout and stride == 1 else nn.Sequential(nn.Conv1d(cin, cout, 1, stride, bias=False), nn.BatchNorm1d(cout))
        self.act = nn.ReLU(inplace=True)

    def forward(self, x):
        return self.act(self.body(x) + self.skip(x))


class ECGResNet(nn.Module):
    def __init__(self, leads=12, n_classes=5, width=64):
        super().__init__()
        self.stem = nn.Sequential(nn.Conv1d(leads, width, 15, 2, 7, bias=False), nn.BatchNorm1d(width), nn.ReLU(inplace=True))
        chans = [width, width, width * 2, width * 2, width * 4, width * 4]
        self.blocks = nn.Sequential(*[ResBlock(chans[max(i - 1, 0)], c, 2 if i in (2, 4) else 1) for i, c in enumerate(chans)])
        self.head = nn.Sequential(nn.AdaptiveAvgPool1d(1), nn.Flatten(), nn.Dropout(0.3), nn.Linear(chans[-1], n_classes))

    def forward(self, x):
        return self.head(self.blocks(self.stem(x)))
