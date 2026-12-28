# GitHub App Companion

Work with Git as a GitHub App, in repositories that require signed commits.

> [!WARNING]
> Nothing to install yet: the first version is being designed.

## Why

A GitHub App that commits with `git push` cannot sign its commits: GitHub documents [signature verification for bots](https://docs.github.com/en/authentication/managing-commit-signature-verification/about-commit-signature-verification) only for commits created through its API. Where a rule requires signed commits, the push of an App is refused.

This tool publishes local commits through GitHub's API, so that GitHub signs them as the App. You keep working with Git as usual, and replace only the push:

```bash
git as-app push
git as-app push --force-with-lease
```

The second form publishes a branch after a rebase, or after a commit was amended. It replaces the branch only when nobody has changed it in the meantime.

## Development

Node is the only thing to install. The checks run before every commit, through [Lefthook](https://lefthook.dev), and again in CI:

```bash
npm ci
npx lefthook install
npm run check
```

## Independence

This is an independent project: it is not made, sponsored or endorsed by GitHub.

## License

[MIT](LICENSE)
