# Fix specs

Five fixes to the CLI and the package, found on 2026-12-17 by running every command end to end. Each spec says what is wrong, what changes, and the tests that prove it.

## Order

Do them one at a time, in this order. Each row is one feature in `feature_list.json`.

| # | Spec | Feature | Depends on |
|---|------|---------|------------|
| 1 | [validate reports facts](01-validate.md) | feat-009 | — |
| 2 | [create writes only true things](02-create.md) | feat-010 | 1 |
| 3 | [update installed skills](03-update.md) | feat-011 | — |
| 4 | [remove unused files](04-unused-files.md) | feat-012 | 2 |
| 5 | [README and catalog match the skills](05-readme-catalog.md) | feat-013 | 1–4 |

## How every fix is tested

- Tests live in `test/*.test.mjs` and run with `node --test "test/*.test.mjs"`. Node 22 includes the test runner, so the package stays free of dependencies. The quoted pattern keeps the runner out of the test projects under `test/fixtures/`, which have tests of their own.
- Spec 1 adds that command to `init.sh`. From then on `./init.sh` runs every test.
- Each test builds its project in a temp folder, or copies one from `test/fixtures/`. No test touches the real skills folders in the home directory.
- Write the tests of a spec first and watch them fail. A fix is done when its tests pass, `./init.sh` passes, and the evidence is in `feature_list.json`.
- `test/` is not in the `files` list of `package.json`, so it is not published.

## Not covered here

- Tests that run a real agent to see whether a skill loads and changes the result. Those need their own spec.
- Merging or removing skills.
- Version bump and publish. Specs 1 to 3 change what commands print and write, so the release that carries them is 2.0.0.
