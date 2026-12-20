# Contributing

Verasic repos use **feature branches + pull requests**. Do not push directly to `main` (or the repo default branch).

## Workflow

1. **An episode**: one branch from `main` (`feat/<NNN>-<NN>-<slug>`, e.g. `feat/001-04-gears`) and one draft PR for the whole episode. Each review
   round is a commit; each approval is a commit adding the episode's `status_log` line. Merged (merge commit) by the
   owner when the final cut is approved.
2. **Anything else** (fix, docs, tooling): a short branch (`fix/...`, `docs/...`, `chore/...`) and a small PR,
   squash-merged once `ci` is green.
3. Commit messages follow the verasic-git-commits-convention skill (`type: summary`, lowercase, no trailing period,
   blank line, body says why). This repo keeps Co-Authored-By / Claude-Session trailers.
4. The **`ci`** check must pass before any merge.

## Local hooks

This repo uses [lefthook](https://github.com/evilmartians/lefthook) to block direct pushes to the default branch. Break-glass only:

```bash
VERASIC_GOVERNANCE_BYPASS=1 git push origin main
```

## CI

The required status check name is **`ci`**. Do not rename the job without updating governance docs and OpenTofu.

## Hard protection

Active since 2026-12-20: the repository ruleset **protect main** (Settings → Rules → Rulesets) requires a PR (0 approvals: Claude opens the PRs through the owner's GitHub login, so GitHub counts the owner as author and will not let them press Approve; the owner approves in chat, Claude records it as an approval commit, and the owner merges episode PRs), the `ci` check, and blocks force pushes and deletion, with no bypass. Merge commit and squash are allowed, rebase is off; merged branches are deleted automatically.
