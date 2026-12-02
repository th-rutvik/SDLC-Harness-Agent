#!/usr/bin/env bash
# Scaffold the Express API from this pack into a target folder.
# Usage: scaffold.sh <target-dir>   (default: apps/api)
set -euo pipefail

PACK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${1:-apps/api}"

if [ -e "$TARGET" ] && [ -n "$(ls -A "$TARGET" 2>/dev/null)" ]; then
  echo "scaffold: $TARGET exists and is not empty; refusing to overwrite." >&2
  exit 1
fi

mkdir -p "$TARGET"
cp -R "$PACK_DIR/scaffold/template/." "$TARGET/"
cp "$PACK_DIR/config/eslint.config.js" "$TARGET/eslint.config.js"
cp "$PACK_DIR/config/.dependency-cruiser.cjs" "$TARGET/.dependency-cruiser.cjs"

echo "scaffold: Express API created in $TARGET"
echo "next: cd $TARGET && pnpm install && pnpm test"
