"""Browser entry point: runs inside Pyodide (assets/parse-worker.js), bundled by build.py."""
import json
import extract
import library


def run(path, mtime):
    try:
        m = extract.extract(path)
    except Exception as e:
        raise ValueError('the parser cannot read this replay (damaged file, or a game version it does not support)') from e
    if len(m['players']) != 2:
        raise ValueError(f"only 1v1 games are supported so far (this replay has {len(m['players'])} players)")
    m.pop('chat', None)                                  # no page shows chat, so don't keep it
    slug = library.slugify(m, mtime)
    return json.dumps(dict(meta=library.meta(m, slug), match=json.dumps(m, separators=(',', ':'))))
