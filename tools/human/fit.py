"""Fits the model of how people choose their moves, how long they think, and when they resign.

    python tools/human/fit.py

Reads the files of features.js from tools/out/ (or --data), and writes model.json there. export.js packs it for the
game. The steps:
    1. learn from the many positions with a quick look
    2. go on with the positions that were judged with all three looks
    3. fit the thinking time with a linear regression, and resigning with a logistic regression
Of every 20 games one is kept for testing and one for choosing the best state. docs/HUMAN_STYLE.md explains the model.
"""
import argparse
import json
import pathlib
import time

import numpy as np
import torch

HF, HC = 44, 8  # features of a move and of a position, as in src/core/human.js
CELLS = 24576  # 6 pieces x 64 x 64 squares
GAME, PLY, MOVES, CHOSEN, ELO, USED, START, ADDED, LEFT, RESIGNED, CONTEXT = range(11)  # columns of the .pos files


class Data:
    """All positions of one kind of look. rows: features of all moves, one position after the other."""

    def __init__(self, folder, look):
        features, cells, positions = [], [], []
        for file in sorted(folder.glob(f'{look}-*.pos')):
            positions.append(np.fromfile(file, np.float32).reshape(-1, CONTEXT + HC))
            features.append(np.fromfile(file.with_suffix('.f16'), np.int16).reshape(-1, HF))
            cells.append(np.fromfile(file.with_suffix('.cell'), np.uint16))
        if not positions:
            raise SystemExit(f'There are no files {look}-*.pos in {folder}. Run features.js --look {look} first.')
        self.positions = np.concatenate(positions)
        self.rows = torch.from_numpy(np.concatenate(features))
        self.cells = torch.from_numpy(np.concatenate(cells).astype(np.int64))
        self.count = self.positions[:, MOVES].astype(np.int64)
        self.first = np.concatenate([[0], np.cumsum(self.count)])
        self.context = torch.from_numpy(self.positions[:, CONTEXT:].copy())
        self.chosen = torch.from_numpy(self.positions[:, CHOSEN].astype(np.int64))
        game, known = self.positions[:, GAME].astype(int), self.positions[:, CHOSEN] >= 0
        self.test = np.where((game % 20 == 0) & known)[0]
        self.check = np.where((game % 20 == 1) & known)[0]
        self.train = np.where((game % 20 > 1) & known)[0]
        self.known = known

    def batch(self, index):
        """The moves of some positions. owner: which position a move belongs to. target: the moves that were played."""
        count = torch.from_numpy(self.count[index])
        owner = torch.repeat_interleave(torch.arange(len(index)), count)
        start = torch.cat([torch.zeros(1, dtype=torch.long), count.cumsum(0)[:-1]])
        rows = torch.arange(int(count.sum())) - start[owner] + torch.from_numpy(self.first[index])[owner]
        x = self.rows[rows].float() / 2000
        return x, self.cells[rows], self.context[index][owner], owner, start + self.chosen[index]


class Model(torch.nn.Module):
    """One number for each move: tables from square to square, a linear part, and a small network."""

    def __init__(self, h1=40, h2=20):
        super().__init__()
        self.middlegame = torch.nn.Parameter(torch.zeros(CELLS))
        self.endgame = torch.nn.Parameter(torch.zeros(CELLS))
        self.level = torch.nn.Parameter(torch.zeros(CELLS))
        self.a = torch.nn.Linear(HF + HC, h1)
        self.b = torch.nn.Linear(h1, h2)
        self.c = torch.nn.Linear(h2, 1)
        self.lin = torch.nn.Linear(HF, 1, bias=False)
        torch.nn.init.zeros_(self.lin.weight)

    def tables(self):
        return [self.middlegame, self.endgame, self.level]

    def forward(self, x, cell, context):
        phase = context[:, 1]
        table = self.middlegame[cell] * phase + self.endgame[cell] * (1 - phase) + self.level[cell] * context[:, 0]
        hidden = torch.relu(self.b(torch.relu(self.a(torch.cat([x, context], 1)))))
        return table + self.lin(x)[:, 0] + self.c(hidden)[:, 0]


def likelihood(model, data, index):
    """(scores of all moves, owner, target, log of the sum for each position, best score of each position)."""
    x, cell, context, owner, target = data.batch(index)
    score = model(x, cell, context)
    best = torch.full((len(index),), -1e9).scatter_reduce(0, owner, score, 'amax')
    total = torch.zeros(len(index)).index_add(0, owner, torch.exp(score - best[owner])).log() + best
    return score, owner, target, total, best


def judge(model, data, index):
    """(average loss, share of positions where the model's favourite is the move that was played)."""
    loss = hits = 0
    with torch.no_grad():
        for i in range(0, len(index), 2000):
            score, _, target, total, best = likelihood(model, data, index[i:i + 2000])
            loss += (total - score[target]).sum().item()
            hits += (score[target] >= best - 1e-6).sum().item()
    return loss / len(index), hits / len(index)


def train(model, data, epochs, batch=512):
    """Learns from the training games. Keeps the state that was best on the games for checking."""
    tables = model.tables()
    ids = {id(t) for t in tables}
    others = [p for p in model.parameters() if id(p) not in ids]
    optimiser = torch.optim.Adam([dict(params=tables, lr=0.012), dict(params=others, lr=0.003)])
    steps = max(1, int(epochs * len(data.train) / batch))
    best, state, began = float('inf'), None, time.time()
    for step in range(steps):
        rate = min(1, step / 200) * (1 - step / steps) + 0.02
        optimiser.param_groups[0]['lr'] = 0.012 * rate
        optimiser.param_groups[1]['lr'] = 0.003 * rate
        score, _, target, total, _ = likelihood(model, data, np.random.choice(data.train, batch))
        size = sum(weight * table.square().sum() for weight, table in zip((1, 1, 2), tables))
        loss = (total - score[target]).mean() + size * 4 / len(data.train)
        optimiser.zero_grad()
        loss.backward()
        optimiser.step()
        if (step + 1) % max(1, steps // 6) == 0:
            value, hits = judge(model, data, data.check)
            print(f'  {time.time() - began:.0f} s, step {step + 1} of {steps}: loss {value:.4f}, same move {hits:.1%}', flush=True)
            if value < best:
                best, state = value, {k: v.clone() for k, v in model.state_dict().items()}
    model.load_state_dict(state)


def openness(model, data):
    """How open the choice was in every position: the entropy of the model's probabilities."""
    result = np.zeros(len(data.positions))
    known = np.where(data.known)[0]
    with torch.no_grad():
        for i in range(0, len(known), 2000):
            index = known[i:i + 2000]
            score, owner, _, total, _ = likelihood(model, data, index)
            p = torch.exp(score - total[owner])
            result[index] = torch.zeros(len(index)).index_add(0, owner, -p * torch.log(p + 1e-12)).numpy()
    return result


def fit_time(model, data):
    """log(1 + seconds) as a linear function; the ten inputs are listed in humanChoose() in src/core/human.js."""
    p, context = data.positions, data.positions[:, CONTEXT:]
    row = data.first[:-1] + np.maximum(0, p[:, CHOSEN].astype(int))
    features = data.rows.numpy()
    x = np.stack([
        np.ones(len(p)), openness(model, data), np.minimum(1, p[:, PLY] / 20), np.minimum(1, p[:, PLY] / 80),
        features[row, 12] / 2000, features[row, 9] / 2000, context[:, 2], context[:, 3], context[:, 0],
        np.abs(context[:, 4]) * 2
    ], 1)
    y = np.log(1 + p[:, USED])
    ten, fifteen = (p[:, START] == 600) & (p[:, ADDED] == 0), (p[:, START] == 900) & (p[:, ADDED] == 15)
    use = data.known & (p[:, LEFT] > 90) & (ten | fifteen)  # nobody is short of time
    weights, *_ = np.linalg.lstsq(x[use], y[use], rcond=None)
    spread = (y[use] - x[use] @ weights).std()
    guess = np.maximum(0.6, np.exp(x[use] @ weights + np.random.randn(use.sum()) * spread) - 1)
    for name, seconds in (('people', p[use][:, USED]), ('model', guess)):
        print(f'  {name}: half of the pauses are under {np.median(seconds):.1f} s, nine in ten under {np.quantile(seconds, .9):.1f} s')
    return dict(w=[round(float(w), 4) for w in weights], sd=round(float(spread), 3))


def fit_resigning(data, games):
    """The chance to resign in a lost position (2 pawns down or worse), for the side that lost."""
    results = [json.loads(line)['r'] for line in open(games)]
    p, context = data.positions, data.positions[:, CONTEXT:]
    loser = np.array([{'1-0': 1, '0-1': 0}.get(results[int(k)], -1) for k in p[:, GAME]])
    resigned = (p[:, RESIGNED] > 0) & (p[:, PLY] % 2 == loser)
    best = -400 * np.log10(1 / np.clip(context[:, 4] + 0.5, 0.001, 0.999) - 1)  # back from winning chance to centipawns
    lost = data.known & (best < -200)
    x = np.stack([np.ones(lost.sum()), np.minimum(12, -best[lost] / 100), context[lost][:, 0], context[lost][:, 1]], 1)
    x, y = torch.tensor(x, dtype=torch.float32), torch.tensor(resigned[lost], dtype=torch.float32)
    weights = torch.zeros(4, requires_grad=True)
    optimiser = torch.optim.LBFGS([weights], max_iter=200)

    def closure():
        optimiser.zero_grad()
        loss = torch.nn.functional.binary_cross_entropy_with_logits(x @ weights, y)
        loss.backward()
        return loss

    optimiser.step(closure)
    print(f'  in {lost.sum()} lost positions people resigned {resigned[lost].mean():.1%} of the time')
    return [round(float(w), 4) for w in weights.detach()]


def main():
    out = pathlib.Path(__file__).parent.parent / 'out'
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--data', default=out, type=pathlib.Path)
    parser.add_argument('--games', default=None, help='the file that features.js used (default: games.jsonl in --data)')
    parser.add_argument('--epochs', nargs=2, type=float, default=(3, 12), help='rounds over the quick and the full positions')
    options = parser.parse_args()
    torch.manual_seed(1)
    np.random.seed(1)

    model = Model()
    for look, epochs in zip(('quick', 'full'), options.epochs):
        data = Data(options.data, look)
        print(f'{look}: {len(data.train)} positions to learn from, {len(data.test)} to test')
        train(model, data, epochs)
        loss, hits = judge(model, data, data.test)
        print(f'  test: loss {loss:.4f}, same move {hits:.1%}')
    print('thinking time')
    pace = fit_time(model, data)
    print('resigning')
    quit_ = fit_resigning(data, options.games or options.data / 'games.jsonl')

    flat = lambda t: t.detach().numpy().astype(float).ravel().tolist()
    result = dict(
        h1=40, h2=20,
        tables={name: flat(getattr(model, name)) for name in ('middlegame', 'endgame', 'level')},
        net=dict(a=flat(model.a.weight), ab=flat(model.a.bias), b=flat(model.b.weight), bb=flat(model.b.bias),
                 c=flat(model.c.weight), cb=flat(model.c.bias), lin=flat(model.lin.weight)),
        time=pace, quit=quit_)
    (options.data / 'model.json').write_text(json.dumps(result))
    print('Wrote', options.data / 'model.json')


if __name__ == '__main__':
    main()
