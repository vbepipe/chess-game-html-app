"""Makes the opening book: what people at each level play in the first 14 half-moves.

    python tools/human/opening_book.py [--openings tools/out/openings.txt] [--out data/opening-book.txt]

There are four levels: up to 1250, 1550, 1850, and above. docs/DATA_FORMATS.md describes the file.
"""
import argparse
import collections
import pathlib

LEVELS = (1250, 1550, 1850, 10**9)  # upper ends
LENGTH = 14  # half-moves
CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'


def read(path):
    """Counts the moves after every line of play. Every 25th game is kept for testing."""
    counts = [collections.defaultdict(collections.Counter) for _ in LEVELS]
    kept = []
    with open(path) as file:
        for number, line in enumerate(file):
            rating, *moves = line.split()
            level = next(i for i, top in enumerate(LEVELS) if int(rating) < top)
            if number % 25 == 0:
                kept.append(moves)
                continue
            for i in range(LENGTH):
                counts[level][' '.join(moves[:i])][moves[i]] += 1
    return counts, kept


def build(counts, least, line=''):
    """[(move, [weight for each level], replies), ...] for every line that was played often enough."""
    here = [c[line] for c in counts]
    sizes = [sum(c.values()) for c in here]
    everybody = sum(here, collections.Counter())
    total = sum(sizes)
    moves = []
    if total < least:
        return moves
    for move, n in everybody.most_common(12):
        if n < least * 0.15 or n < total * 0.012:
            continue
        # 20 extra games with the average of all levels keep a small sample from saying too much
        weights = [round(63 * (c[move] + n / total * 20) / (size + 20)) for c, size in zip(here, sizes)]
        if not max(weights):
            continue
        deeper = n >= least and len(line.split()) < LENGTH - 1
        moves.append((move, weights, build(counts, least, f'{line} {move}'.strip()) if deeper else []))
    return moves


def write(moves):
    texts = []
    for move, weights, replies in moves:
        texts.append(f"{move}.{''.join(CHARACTERS[min(63, w)] for w in weights)}" + (f'({write(replies)})' if replies else ''))
    return ' '.join(texts)


def main():
    tools = pathlib.Path(__file__).parent.parent
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--openings', default=tools / 'out' / 'openings.txt')
    parser.add_argument('--out', default=tools.parent / 'data' / 'opening-book.txt')
    parser.add_argument('--least', type=int, default=170, help='games that a line needs to get into the book')
    options = parser.parse_args()

    counts, kept = read(options.openings)
    book = build(counts, options.least)
    text = write(book)
    with open(options.out, 'w') as file:
        file.write(text + '\n')
    lengths = []
    for moves in kept:
        here, n = book, 0
        while n < LENGTH and (found := next((entry for entry in here if entry[0] == moves[n]), None)):
            here, n = found[2], n + 1
        lengths.append(n)
    print(f"Wrote {options.out}: {text.count('.')} moves, {len(text) / 1024:.0f} KB")
    print(f'A game that was not used stays in the book for {sum(lengths) / len(lengths):.1f} half-moves')


if __name__ == '__main__':
    main()
