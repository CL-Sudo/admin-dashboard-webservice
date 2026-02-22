# Contributing

## Workflow

1. Create a branch from `main`.
2. Make focused changes (small PRs are preferred).
3. Run lint/tests locally.
4. Open a PR with a clear summary and test notes.

## Branch Naming

Use one of these patterns:

- `feat/<short-description>`
- `fix/<short-description>`
- `docs/<short-description>`
- `test/<short-description>`
- `chore/<short-description>`

Examples:

- `feat/add-user-status-filter`
- `fix/auth-refresh-token-rotation`
- `docs/update-readme-quickstart`

## Commit Style

Use Conventional Commits:

- `feat: add product image commit endpoint`
- `fix: prevent disabling last active admin`
- `docs: add architecture and decisions docs`
- `test: cover auth reset password flow`
- `chore: update dependencies`

## Pull Request Checklist

- [ ] Scope is focused and relevant.
- [ ] Code follows existing patterns and naming.
- [ ] `yarn lint` passes.
- [ ] `yarn test` passes.
- [ ] If API behavior changed, docs are updated (`README.md` and/or `docs/*`).
- [ ] Include brief testing notes in the PR description.

## Local Commands

```bash
yarn lint
yarn test
yarn test:e2e
```

## Notes

- Do not commit secrets. Keep real credentials in local `.env` only.
- Keep business rules in services and keep controllers thin.
