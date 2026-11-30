"""One-command setup: fetch the parser, patch it, install it.

  python tools/bootstrap.py              # clone vendor-aoc-mgz, apply the patch, create venv/, install
  python tools/bootstrap.py --no-venv    # install into the current python (CI)

Safe to re-run. Needs git and Python 3.
"""
import argparse, os, re, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
VENDOR = os.path.join(ROOT, 'vendor-aoc-mgz')
PATCH = os.path.join(ROOT, 'vendor-patches', 'aoc-mgz-pr147.diff')
UPSTREAM = 'https://github.com/happyleavesaoc/aoc-mgz.git'


def run(*cmd):
    print('>', ' '.join(cmd), flush=True)
    subprocess.run(cmd, check=True)


def applies(*flags):
    return subprocess.run(['git', '-C', VENDOR, 'apply', '--check', *flags, PATCH], capture_output=True).returncode == 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--no-venv', action='store_true')
    a = ap.parse_args()
    with open(os.path.join(ROOT, 'vendor-patches', 'BASE.txt'), encoding='utf-8') as fh:
        base = re.search(r'\b[0-9a-f]{7,40}\b', fh.read())[0]

    if not os.path.isdir(VENDOR):
        run('git', 'clone', UPSTREAM, VENDOR)
        run('git', '-C', VENDOR, 'checkout', '--detach', base)
    if applies('--reverse'):
        print('parser patch already applied')
    elif applies():
        run('git', '-C', VENDOR, 'apply', PATCH)
    else:
        sys.exit(f'the patch does not apply to {VENDOR} (expected base {base}). Move that folder away and re-run.')

    python = sys.executable
    if not a.no_venv:
        venv = os.path.join(ROOT, 'venv')
        python = os.path.join(venv, 'Scripts', 'python.exe') if os.name == 'nt' else os.path.join(venv, 'bin', 'python')
        if not os.path.exists(python):
            run(sys.executable, '-m', 'venv', venv)
    run(python, '-m', 'pip', 'install', VENDOR, 'aocref==2.0.42')          # the patched local clone, not PyPI mgz

    py = os.path.relpath(python, ROOT) if not a.no_venv else 'python'
    print(f'\nready. next:\n  {py} {os.path.join("tools", "analyze.py")} --all\n  then open index.html')


if __name__ == '__main__':
    main()
