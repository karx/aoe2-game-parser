"""Copy icons from your own AoE2 DE install into data/icons/ (git-ignored, never published).

  python tools/icons.py [--game <AoE2DE folder>]

Age of Empires II © Microsoft Corporation. Hawkeye was created under Microsoft's "Game Content Usage Rules"
using assets from Age of Empires II, and it is not endorsed by or affiliated with Microsoft.
https://www.xbox.com/en-US/developers/rules

The art stays on this machine, for personal non-commercial use; it is not covered by this repository's MIT licence.
Pages show plain text when data/icons/ is missing.
Needs Pillow. Names map to pictures through the game's own tech-tree files.
"""
import argparse
import glob
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAME = r'C:\Program Files (x86)\Steam\steamapps\common\AoE2DE'
SIZE = 48
# tech-tree "Use Type" -> (key in the index, folder under widgetui/textures/ingame)
KINDS = {'Unit': ('unit', 'units'), 'Building': ('building', 'buildings'), 'Tech': ('tech', 'tech')}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--game', default=GAME, help='the AoE2DE install folder')
    args = ap.parse_args()
    try:
        from PIL import Image
    except ImportError:
        sys.exit('Pillow is missing. run this with a Python that has it, or: pip install pillow')
    trees = glob.glob(os.path.join(args.game, 'resources', '_common', 'dat', 'CivTechTrees', '*.json'))
    if not trees:
        sys.exit(f'no tech-tree files under {args.game}. pass --game <AoE2DE folder>')

    out = os.path.join(ROOT, 'data', 'icons')
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)

    # a picture's file name starts with its "Picture Index": 017_50730.DDS, 002_barracks_1.DDS
    files = {}
    for key, folder in KINDS.values():
        for f in sorted(glob.glob(os.path.join(args.game, 'widgetui', 'textures', 'ingame', folder, '*'))):
            m = re.match(r'(\d+)_', os.path.basename(f))
            if m:
                files.setdefault((key, int(m.group(1))), f)

    def save(src, rel, size):
        im = Image.open(src).convert('RGBA')
        im.thumbnail((size, size), Image.LANCZOS)
        dst = os.path.join(out, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst, optimize=True)
        return rel.replace(os.sep, '/')

    index = {key: {} for key, _ in KINDS.values()}
    index['civ'] = {}
    made = {}
    for tree in trees:
        with open(tree, encoding='utf-8-sig') as fh:
            data = json.load(fh)
        for nodes in data.values():
            for n in nodes if isinstance(nodes, list) else []:
                if n.get('Use Type') not in KINDS or 'Picture Index' not in n:
                    continue
                key = KINDS[n['Use Type']][0]
                at = (key, n['Picture Index'])
                if n['Name'] in index[key] or at not in files:
                    continue
                if at not in made:
                    made[at] = save(files[at], os.path.join(key, f'{at[1]}.png'), SIZE)
                index[key][n['Name']] = made[at]
    for f in glob.glob(os.path.join(args.game, 'widgetui', 'textures', 'menu', 'civs', '*.png')):
        civ = os.path.splitext(os.path.basename(f))[0].lower()
        if re.fullmatch(r'\w+', civ):
            index['civ'][civ] = save(f, os.path.join('civ', civ + '.png'), 96)

    with open(os.path.join(out, 'index.js'), 'w', encoding='utf-8') as fh:
        fh.write('window.ICONS = ' + json.dumps(index, separators=(',', ':')) + ';\n')
    print('icons: ' + ' · '.join(f'{len(v)} {k}' for k, v in index.items()) + ' -> data/icons/')
    print(__doc__.split('\n\n')[2])          # the notice Microsoft's rules ask for


if __name__ == '__main__':
    main()
