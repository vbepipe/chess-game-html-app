"""Cuts the fonts down to the characters that the page uses, and writes them to src/fonts/.

    npm pack @fontsource/caprasimo @fontsource/alegreya-sans
    (unpack the two files, for example into fonts/caprasimo and fonts/alegreya-sans)
    pip install fonttools brotli
    python tools/make_fonts.py fonts

Needed only when the page starts to use a character that is not in CHARACTERS: it would appear in another font.
Both fonts are under the SIL Open Font License, see src/fonts/OFL.txt.
"""
import argparse
import pathlib

from fontTools import subset

CHARACTERS = ''.join(map(chr, range(32, 127))) + 'éü’–−×'
FONTS = [('caprasimo', 400), ('alegreya-sans', 500), ('alegreya-sans', 700), ('alegreya-sans', 800)]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('folder', type=pathlib.Path, help='holds the unpacked packages caprasimo and alegreya-sans')
    parser.add_argument('--out', type=pathlib.Path, default=pathlib.Path(__file__).parent.parent / 'src' / 'fonts')
    options = parser.parse_args()
    for name, weight in FONTS:
        settings = subset.Options()
        settings.flavor = 'woff2'
        settings.layout_features = ['kern', 'liga', 'tnum', 'lnum']
        settings.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]  # names, copyright and licence stay in the file
        font = subset.load_font(str(options.folder / name / 'files' / f'{name}-latin-{weight}-normal.woff2'), settings)
        cutter = subset.Subsetter(settings)
        cutter.populate(text=CHARACTERS)
        cutter.subset(font)
        target = options.out / f'{name}-{weight}.woff2'
        subset.save_font(font, str(target), settings)
        print(f'{target.name}: {target.stat().st_size / 1024:.0f} KB')


if __name__ == '__main__':
    main()
