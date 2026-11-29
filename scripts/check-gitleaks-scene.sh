#!/usr/bin/env bash
set -euo pipefail

# Exercise the real scanner with the same relative paths as the repository.
root=$(git rev-parse --show-toplevel)
fixture=skills/locus-draw/assets/types/sequence/plantuml.excalidraw
probe=$(mktemp -d)
trap 'rm -rf "$probe"' EXIT
cd "$probe"
mkdir -p "$(dirname "$fixture")"
cp "$root/$fixture" "$fixture"

scan() {
  gitleaks dir --config "$root/.gitleaks.toml" --redact --no-banner --exit-code 13 .
}
expect_finding() {
  local status=0
  scan || status=$?
  if [[ $status != 13 ]]; then
    echo "Expected a Gitleaks finding for $1, got exit $status." >&2
    exit 1
  fi
}

scan
sed 's@inventory/label"@inventory/labels"@g' "$root/$fixture" > "$fixture"
expect_finding "a different message ID"
cp "$root/$fixture" "$fixture"
mv "$fixture" other.excalidraw
expect_finding "the original message ID in another file"
