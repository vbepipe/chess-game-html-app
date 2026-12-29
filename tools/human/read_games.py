"""Reads a file of games from https://database.lichess.org and keeps what the human style is made from.

    python tools/human/read_games.py lichess_db_standard_rated_2020-01.pgn.zst

Writes two files into tools/out/ (or the folder given with --out):
    games.jsonl    longer games with the time left after every move, one JSON object per line:
                   w, b: ratings of White and Black   a, i: seconds at the start and added per move
                   m: the moves   c: seconds left after each move   r: result   t: N normal end, T out of time
    openings.txt   average rating and the first 16 half-moves of every game with at least 3 minutes on the clock

A file that was only partly downloaded works too. The beginning of a month is enough: the first 160 MB of January 2020
gave 71,570 longer games and 315,537 openings. The games are in the public domain (CC0).
"""
import argparse
import collections
import json
import pathlib
import re

import zstandard

TAG = re.compile(r'\[(\w+) "([^"]*)"\]')
CLOCK = re.compile(r'\{[^}]*\[%clk (\d+):(\d+):(\d+)\][^}]*\}')
RESULTS = ('1-0', '0-1', '1/2-1/2', '*')


def records(path):
    """Yields (tags, moves) as text for every game in the file."""
    rest, tags = '', None
    with open(path, 'rb') as file:
        reader = zstandard.ZstdDecompressor(max_window_size=2**31).stream_reader(file)
        while True:
            try:
                chunk = reader.read(1 << 22)
            except zstandard.ZstdError:  # the end of a partly downloaded file
                return
            if not chunk:
                return
            blocks = (rest + chunk.decode('utf8', 'ignore')).split('\n\n')
            rest = blocks.pop()
            for block in blocks:
                if block.lstrip().startswith('['):
                    tags = block
                elif tags:
                    yield tags, block
                    tags = None


def usable(tags):
    """Returns (white rating, black rating, start seconds, increment), or None for a game that is no use."""
    try:
        white, black = int(tags['WhiteElo']), int(tags['BlackElo'])
        start, increment = map(int, tags['TimeControl'].split('+'))
    except (KeyError, ValueError):
        return None
    if 'BOT' in (tags.get('WhiteTitle'), tags.get('BlackTitle')):
        return None
    if tags.get('Termination') not in ('Normal', 'Time forfeit') or abs(white - black) > 250:
        return None
    return white, black, start, increment


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('file', help='a .pgn.zst file from database.lichess.org')
    parser.add_argument('--out', default=pathlib.Path(__file__).parent.parent / 'out', type=pathlib.Path)
    options = parser.parse_args()
    options.out.mkdir(parents=True, exist_ok=True)

    read = kept = openings = 0
    levels = collections.Counter()
    with open(options.out / 'games.jsonl', 'w') as games, open(options.out / 'openings.txt', 'w') as starts:
        for header, text in records(options.file):
            read += 1
            tags = dict(TAG.findall(header))
            found = usable(tags)
            if not found:
                continue
            white, black, start, increment = found
            plain = re.sub(r'\d+\.+', '', re.sub(r'\{[^}]*\}', '', text))
            moves = [move.rstrip('?!') for move in plain.split()]
            result = moves.pop() if moves and moves[-1] in RESULTS else ''
            if len(moves) < 16:
                continue
            if start >= 180:
                starts.write(f"{(white + black) // 2} {' '.join(moves[:16])}\n")
                openings += 1
            # longer games only: people who are short of time choose differently
            if start + 40 * increment < 480 or start > 1800 or min(white, black) < 600 or max(white, black) > 2600:
                continue
            clocks = [int(h) * 3600 + int(m) * 60 + int(s) for h, m, s in CLOCK.findall(text)]
            if len(clocks) != len(moves):
                continue
            game = dict(w=white, b=black, a=start, i=increment, m=moves, c=clocks, r=result, t=tags['Termination'][0])
            games.write(json.dumps(game) + '\n')
            kept += 1
            levels[(white + black) // 2 // 200 * 200] += 1
    print(f'{read} games read, {kept} longer games kept, {openings} openings kept')
    print('longer games by average rating:', ', '.join(f'{level}+: {n}' for level, n in sorted(levels.items())))


if __name__ == '__main__':
    main()
