# Publishing to npm

This repo publishes automatically when a new version lands on `master`.

## Package name

The npm package is **`harness-skills`**.

```bash
npx harness-skills install
```

The legacy name `harness-engineering-skills` still works for older installs. It is already deprecated on npm, pointing to `harness-skills`.

The name `harness-engineering` is owned by another project on npm and cannot be used.

## One-time setup: trusted publishing

The workflow publishes with npm trusted publishing (OIDC), so no npm token is stored and none expires. On npmjs.com, open the `harness-skills` package → **Settings** → **Trusted Publisher** → **GitHub Actions**, and enter:

| Field | Value |
|-------|-------|
| Organization or user | `solanodz` |
| Repository | `harness-engineering-skills` |
| Workflow filename | `publish-npm.yml` |
| Environment name | leave empty |
| Allowed actions | include `npm publish` |

Requirements, handled in the workflow: npm 11.5.1+ (it runs `npm install -g npm@latest`), Node 22.14+, and `id-token: write`.

GitHub Releases use the built-in `GITHUB_TOKEN`. Once a publish works this way, the old `NPM_TOKEN` secret can be deleted, and on npmjs.com the package can be set to disallow token publishing.

If a publish fails with `E404 Not Found - PUT`, npm rejected the credentials: check the trusted publisher fields above match the repository and workflow file exactly.

## Release flow

1. Bump `version` in `package.json` (semver).
2. Merge to `master`.
3. GitHub Actions runs **Publish npm**:
   - Skips if that version already exists on npm
   - Runs smoke tests
   - Publishes to npm with provenance
   - Creates git tag `v{version}` and a GitHub Release with auto-generated notes

## Manual publish trigger

Actions → **Publish npm** → **Run workflow**

## GitHub repo settings (manual)

Cloud agents may not have permission to edit repository metadata. Run locally as maintainer:

```bash
gh repo edit solanodz/harness-engineering-skills \
  --description "Agent skills for Cursor, Claude Code, and Codex — reliable agent loops with scope, verify, and resume" \
  --add-topic harness-engineering \
  --add-topic agent-skills \
  --add-topic cursor \
  --add-topic claude-code \
  --add-topic codex \
  --add-topic ai-coding-agents \
  --add-topic npm-package
```

Or set the same in **GitHub → Settings → General** (description) and **Topics**.

## Verify after publish

```bash
npx harness-skills@latest update
npx harness-skills@latest status
```

`install` keeps skills that are already there, so after a release it changes nothing for people who installed before. Tell them to run `update` in the release notes.
