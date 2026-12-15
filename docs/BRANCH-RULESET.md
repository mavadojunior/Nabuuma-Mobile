# GitHub branch ruleset

Repository: [mavadojunior/Nabuuma-Mobile](https://github.com/mavadojunior/Nabuuma-Mobile)

## Active ruleset

- Name: **Protect mobile integration branches**
- Ruleset ID: `29394859`
- Enforcement: `active`
- Created: 2026-12-13
- Bypass actors: none
- Current administrator bypass: `never`

The ruleset applies to:

- `feat/mobile-android-ci` (the repository's current default branch at creation time)
- `main`
- `master`

## Enforced rules

1. **Pull request required** before changes are merged into a matching branch.
2. **Zero mandatory approvals.** The repository currently has one visible contributor; requiring an independent approval would prevent that maintainer from merging their own work. This is a PR workflow gate, not a claim of independent review.
3. **Review-thread resolution required.**
4. **Stale approvals are dismissed on new pushes.**
5. **Linear history required.**
6. **Branch deletion blocked.**
7. **Force pushes blocked.**
8. **No bypass actors configured.**

The ruleset currently does not require a named status check. The Android debug workflow must first demonstrate a stable, consistently reported check context and the required GitHub Actions variables must be available before CI is made a merge-blocking status requirement.

## Scope and operating notes

- This is a repository ruleset, not a legacy branch-protection rule. Verify it under **Settings → Rules → Rulesets**.
- The branch API's effective-rules endpoint confirmed all configured rules are applied to `feat/mobile-android-ci`.
- Other branches, including publication-specific branches, are intentionally outside this ruleset's scope.
- To change branch coverage or approval requirements, update the existing ruleset after reviewing its effect on the active development and publication workflows.
- A pull request is still expected to receive human review as a project practice even though GitHub is not enforcing a minimum approval count.

GitHub ruleset URL: https://github.com/mavadojunior/Nabuuma-Mobile/rules/29394859
