"""Choose which games go public. Publishing = copying a match into a committed folder. Chat stays behind unless asked.

  python tools/publish.py <slug> ...              # -> data/matches/   ("My games" on the site)
  python tools/publish.py <slug> ... --showcase   # -> data/showcase/  ("Showcase")
  python tools/publish.py <slug> ... --chat       # also publish the game's chat (data/<folder>/<slug>.chat.js); off by default
  python tools/publish.py <slug> ... --remove     # unpublish (the local copy is kept)

Nothing leaves this machine until you commit and push.
"""
import argparse, os, sys

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import library as L


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('slugs', nargs='+', help='match names, as shown in the library URL (?m=<slug>)')
    g = ap.add_mutually_exclusive_group()
    g.add_argument('--showcase', action='store_true')
    g.add_argument('--remove', action='store_true')
    ap.add_argument('--chat', action='store_true', help='publish the chat too: it holds what players typed, so check it first')
    a = ap.parse_args()
    target = None if a.remove else 'showcase' if a.showcase else 'matches'
    known = {e['slug']: e for e in L.entries()}
    unknown = [s for s in a.slugs if s not in known]
    if unknown:                                          # check all first: no half-done batches
        sys.exit('not in the library: ' + ', '.join(unknown))

    names = []
    for slug in a.slugs:
        # local is the freshest parse; fall back to whichever published copy exists
        src = next(p for p in (L.match_path(f, slug) for f in ('local', 'showcase', 'matches')) if os.path.exists(p))
        m = L.load(src)
        m['chat'] = m.get('chat') or L.load_chat(src)
        if target:
            L.write(L.match_path(target, slug), m, chat=a.chat)
            names += [p['name'] for p in m['players']]
        elif not os.path.exists(L.match_path('local', slug)):
            L.write(L.match_path('local', slug), m)
        for folder in ('showcase', 'matches'):
            gone = L.match_path(folder, slug)
            if folder != target and os.path.exists(gone):
                os.remove(gone)
                if os.path.exists(L.chat_path(gone)):
                    os.remove(L.chat_path(gone))
        print(f'{slug}: ' + (f'→ data/{target}/' + (f' with {len(m["chat"])} chat lines' if a.chat and m['chat'] else '') if target else 'unpublished'))
    L.write_index()

    if target:
        print('\nThese players (in-game names and profile ids) become PUBLIC once pushed: ' + ', '.join(sorted(set(names), key=str.lower)))
        if a.chat:
            print('Their chat is published too: read data/*/<slug>.chat.js first.')
        print('Check you are fine sharing them, then:  git add data && git commit -m "Publish games" && git push')
    else:
        print('\nCommit and push to take it off the site. Earlier commits still contain it in git history.')


if __name__ == '__main__':
    main()
