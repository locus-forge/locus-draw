# Working branches and releases

## locus-dev

<!-- locus:locus-dev:begin -->
Start a short-lived `feature/<topic>` or `fix/<topic>` branch from current
`origin/dev`. Keep each branch focused on one reviewable change. Run the
checks in AGENTS.md and open a pull request against `dev`. A stacked change
names its base explicitly and is retargeted after the prerequisite merges.
<!-- locus:locus-dev:end -->

## locus-ship

<!-- locus:locus-ship:begin -->
Write GitHub titles, descriptions, comments and reviews in English.

- Commit diagram sources and their PNGs. Keep generated `.excalidraw` scenes
  local by default. Use `git add -f -- <path>` for an individual scene required
  by a shipped example, test fixture, or explicit editable deliverable.
- Integrate feature and fix branches into `dev` by squash-merging their pull
  requests after independent review, QA and successful CI on the final head.
  Confirm the task authorizes the merge.
- Promote `dev` into `main` by a merge pull request for an approved release.
  Preserve shared ancestry between the two long-lived branches. For an urgent
  release fix, branch `hotfix/<topic>` from `main`, review it by PR, then
  merge `main` back into `dev`. Tag an approved release with its npm version
  prefixed by `v`. Publishing to npm requires release authorization.
- After merging, remove the merged topic branch when its tip still matches
  the merged PR head and no open PR or active worktree depends on it. At
  each release, check for previously merged topic branches under the same
  rule. Preserve `main`, `dev`, moved branch tips and unmerged work. Use the
  provider's merged PR record to verify squash-merged branches. Use ordinary
  pushes on shared branches and verify the remote result.
<!-- locus:locus-ship:end -->
