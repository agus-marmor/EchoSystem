# Contributing

## Branches
Start from the latest master and create a branch for one task:

```bash
git switch master
git pull --ff-only origin master
git switch -c feat/short-description
```

Use feat/, fix/, docs/, or chore/ prefixes.

## Pull requests
- Target master.
- Keep each PR focused on one coherent change.
- Use a descriptive title, such as "feat: add user registration".
- Complete the PR template and link the related issue.
- Include screenshots or recordings for UI changes.
- Document API changes affecting web or mobile.
- Never commit credentials or real environment files.

## Testing and review
Document manual testing until automated checks are available.
Request one teammate's approval and resolve review conversations.
Request another review after pushing changes that dismiss approval.

## Merging
Use Squash and merge after review requirements are satisfied.
Merged branches are automatically deleted on GitHub.