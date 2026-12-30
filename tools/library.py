"""Match files and the library index. Standard library only (also runs in the browser, see web.py).

  data/showcase/*.js  committed, public, listed under "Showcase"
  data/matches/*.js   committed, public, listed under "My games"
  data/local/*.js     git-ignored: every game parsed on this machine ("My games", local only)
  data/index.js       generated (window.LIBRARY) — the pages find matches through it
  data/<folder>/<slug>.chat.js   a game's chat (window.CHAT = [...]), next to the game and never inside it:
                      loaded only when someone opens the chat, and published only when asked (publish.py --chat)
"""
import glob, json, os, re, time

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
PREFIX = 'window.MATCH = '
# folder -> (group, published). Order is precedence when the same slug exists twice.
FOLDERS = (('showcase', ('showcase', True)), ('matches', ('mine', True)), ('local', ('mine', False)))


def dumps(m):
    return PREFIX + json.dumps(m, separators=(',', ':')) + ';\n'


def load(path):
    with open(path, encoding='utf-8') as fh:
        return json.loads(fh.read()[len(PREFIX):].strip().rstrip(';'))


def save(path, text):
    """Write whole or not at all: a reader (or an interrupted run) never sees half a file."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.tmp', 'w', encoding='utf-8') as fh:
        fh.write(text)
    os.replace(path + '.tmp', path)


CHAT_PREFIX = 'window.CHAT = '


def chat_path(path):
    return path[:-3] + '.chat.js'


def load_chat(path):
    try:
        with open(chat_path(path), encoding='utf-8') as fh:
            return json.loads(fh.read()[len(CHAT_PREFIX):].strip().rstrip(';'))
    except (OSError, ValueError):
        return []


def write(path, m, chat=True):
    """Write a match; its chat goes to the sidecar (chat=False: none is kept, a stale sidecar is removed)."""
    m = dict(m)
    lines = m.pop('chat', None) or []
    save(path, dumps(m))
    if lines and chat:
        save(chat_path(path), CHAT_PREFIX + json.dumps(lines, separators=(',', ':')) + ';\n')
    elif os.path.exists(chat_path(path)):
        os.remove(chat_path(path))


def match_path(folder, slug, root=ROOT):
    return os.path.join(root, 'data', folder, slug + '.js')


def slugify(m, mtime):
    """<date-time>-<p1>-vs-<p2>. Player names are untrusted, so only word characters reach the filename."""
    day = time.strftime('%Y-%m-%d-%H%M', time.localtime(mtime))
    names = [re.sub(r'[^\w-]+', '', p['name'].lower())[:24] or 'player' for p in m['players'][:2]]
    return f"{day}-{'-vs-'.join(names)}" if len(names) == 2 else day


def meta(m, slug, chat=None):
    """The one-line summary the library lists. The recorder comes first."""
    rec = m.get('recorder')
    me = next((p for p in m['players'] if p['n'] == rec), None)
    players = sorted(m['players'], key=lambda p: p is not me)
    result = 'unknown'                                   # only a resign by one of two players decides it
    if me and len(players) == 2 and m.get('resign'):
        result = 'loss' if m['resign'][0]['p'] == me['n'] else 'win'
    d = re.match(r'(\d{4}-\d\d-\d\d)-(\d\d)(\d\d)', slug)
    return dict(slug=slug, date=f'{d[1]} {d[2]}:{d[3]}' if d else '', map=m['map']['name'],
                duration=m['duration'], save=m['save_version'], result=result, game_name=m.get('game_name', ''),
                event=m.get('event'),                    # {name, stage, url}: set by hand on tournament games
                chat=len(m.get('chat') or []) if chat is None else chat,   # lines of chat the game has (kept or not)
                rated=m.get('rated'),                    # the lobby's rated flag (DE header); None when not read
                players=[player_meta(p, m.get('ladder')) for p in players])


def player_meta(p, ladder=None):
    """A player's library line. rating: {ladder id: rating} for the ladder the game was played on, only when the replay has one."""
    out = dict(name=p['name'], civ=p['civ'], profile_id=p.get('profile_id'))
    r = next((x['rating'] for x in (ladder or {}).get('players', []) if x['n'] == p['n']), None)
    if r:
        out['rating'] = {str(ladder['id']): r}
    return out


_META = {}                                               # (path, mtime, size) -> summary, for repeated indexing


def summary(path, slug):
    st = os.stat(path)
    key = (path, st.st_mtime, st.st_size)
    if key not in _META:
        m = load(path)
        _META[key] = meta(m, slug, len(m.get('chat') or []) or len(load_chat(path)))
    return _META[key]


def entries(include_local=True, root=ROOT):
    """Library entries, newest first."""
    out = {}
    for folder, (group, published) in FOLDERS:
        if folder == 'local' and not include_local:
            continue
        for path in sorted(glob.glob(os.path.join(root, 'data', folder, '*.js'))):
            if path.endswith('.chat.js'):
                continue
            slug = os.path.splitext(os.path.basename(path))[0]
            if slug in out:
                continue
            try:
                e = summary(path, slug)
            except Exception as err:                     # one bad file must not take the library down
                print(f'skipping {os.path.relpath(path, root)}: {type(err).__name__}: {err}')
                continue
            out[slug] = dict(e, group=group, published=published, path=f'data/{folder}/{slug}.js')
    return sorted(out.values(), key=lambda e: (e['date'], e['slug']), reverse=True)


def skipped_counts(root=ROOT):
    """What `analyze.py --all` left out, by reason."""
    try:
        with open(os.path.join(root, 'data', 'local', 'cache.json'), encoding='utf-8') as fh:
            cache = json.load(fh)
    except (OSError, ValueError):
        return {}
    out = {}
    for v in cache.values():
        if v['status'] != 'ok':
            out[v['status']] = out.get(v['status'], 0) + 1
    return out


def write_index(dest=None, include_local=True, root=ROOT):
    """Write data/index.js under `dest` (default: the project). Returns the entries."""
    es = entries(include_local, root)
    lib = dict(matches=es, skipped=skipped_counts(root) if include_local else {})
    save(os.path.join(dest or root, 'data', 'index.js'), 'window.LIBRARY = ' + json.dumps(lib, separators=(',', ':')) + ';\n')
    return es
