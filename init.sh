#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

echo "=== Harness Initialization ==="
echo ""

# --- Toolchain ---
echo "=== toolchain: Node.js ==="
node_major=$(node -p "process.versions.node.split('.')[0]")
if [ "$node_major" -lt 22 ]; then
  echo "FAIL Node $(node --version) — need Node 22+ to run the tests (the CLI itself runs on 18+)"
  exit 1
fi
echo "Node $(node --version)"

# --- Static / lint ---
echo "=== lint: SKILL.md line counts (max 500) ==="
violations=0
while IFS= read -r -d '' file; do
  lines=$(wc -l < "$file")
  if [ "$lines" -gt 500 ]; then
    echo "FAIL $file ($lines lines)"
    violations=$((violations + 1))
  fi
done < <(find skills -name SKILL.md -print0)
if [ "$violations" -gt 0 ]; then
  echo "SKILL.md files exceed 500 lines"
  exit 1
fi
echo "All SKILL.md files within limit"

# Only the skill's own folder is installed, so anything outside it is a dead link for users.
echo "=== lint: skills are self-contained ==="
if grep -nE '\]\(\.\./|node scripts/' skills/*/SKILL.md; then
  echo "FAIL the lines above point outside the skill folder. Inline the content or use: npx harness-skills"
  exit 1
fi
echo "All skills are self-contained"

# --- Tests ---
echo "=== tests ==="
node --test "test/*.test.mjs"

# --- Smoke: CLI ---
echo "=== smoke: CLI help ==="
node scripts/cli.mjs help > /dev/null

echo "=== smoke: list skills ==="
node scripts/cli.mjs list > /dev/null

# --- Integration: install + create harness ---
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

echo "=== integration: install skills to temp dir ==="
node scripts/cli.mjs install --yes --force --ide cursor --dest "$TMP/skills"
test -f "$TMP/skills/harness-scaffold/SKILL.md"
test -f "$TMP/skills/harness-verification/SKILL.md"
test -f "$TMP/skills/harness-environment/SKILL.md"
test -f "$TMP/skills/harness-repo-knowledge/SKILL.md"
test -f "$TMP/skills/harness-state/.harness-skills.json"

echo "=== integration: update and status ==="
node scripts/cli.mjs update --dest "$TMP/skills" > /dev/null
node scripts/cli.mjs status --json --dest "$TMP/skills" > "$TMP/status.json"
node -e "const s=require('$TMP/status.json'); if (!s.destinations[0].skills.every((x) => x.state === 'up to date')) { console.error('FAIL not every skill up to date after update'); process.exit(1); }"

echo "=== integration: multi-IDE project install ==="
mkdir -p "$TMP/project" && cd "$TMP/project"
node "$ROOT/scripts/cli.mjs" install --yes --force --ide all --project
test -f .cursor/skills/harness-scaffold/SKILL.md
test -f .claude/skills/harness-scaffold/SKILL.md
test -f .agents/skills/harness-scaffold/SKILL.md
cd "$ROOT"

echo "=== integration: create, then validate and run the check ==="
cp -R test/fixtures/node-app "$TMP/node-app"
node scripts/cli.mjs create --target "$TMP/node-app" > /dev/null
node scripts/cli.mjs validate --target "$TMP/node-app" --run --min-score 100

# --- Self: this repo must pass audit ---
echo "=== validate: this repo harness (min 70) ==="
node scripts/validate-harness.mjs --target . --min-score 70

# --- Package smoke ---
echo "=== smoke: npm pack dry-run ==="
npm pack --dry-run > /dev/null

echo ""
echo "=== Verification Complete ==="
echo ""
echo "Next steps:"
echo "1. Read feature_list.json to see current feature state"
echo "2. Pick ONE unfinished feature to work on"
echo "3. Implement only that feature"
echo "4. Re-run ./init.sh before claiming done"
echo "5. Record evidence in feature_list.json or progress.md"
