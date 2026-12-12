#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf 'Usage: bash update.sh [--login] [--publish]\n'
  printf '  --login    Open Facebook login before collecting.\n'
  printf '  --publish  Commit and push post archive changes from a non-default branch.\n'
}

login=0
publish=0

while (($#)); do
  case "$1" in
    --login)
      login=1
      ;;
    --publish)
      publish=1
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      printf 'Unknown option: %s\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac
  shift
done

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$script_dir"

if ((publish)); then
  command -v git >/dev/null 2>&1 || {
    printf 'Git is required for publishing but was not found on PATH.\n' >&2
    exit 1
  }
  branch="$(git -C "$script_dir" branch --show-current)"
  if [[ "$branch" == "main" || "$branch" == "master" ]]; then
    printf 'Publishing is disabled on the default branch. Switch to a feature branch first.\n' >&2
    exit 1
  fi
fi

if [[ -f .venv/Scripts/activate ]]; then
  # Git Bash on Windows.
  source .venv/Scripts/activate
elif [[ -f .venv/bin/activate ]]; then
  source .venv/bin/activate
fi

command -v npm >/dev/null 2>&1 || {
  printf 'npm is required but was not found on PATH.\n' >&2
  exit 1
}
command -v python >/dev/null 2>&1 || {
  printf 'Python is required but was not found on PATH.\n' >&2
  exit 1
}

npm run check
npm test
python -m unittest discover -s tests -p 'test_*.py'

if ((login)); then
  npm run collect -- --login
fi

if ((publish)); then
  npm run collect -- --publish
else
  npm run collect
fi
