# GitHub App Companion

Work with Git as a GitHub App, in repositories that require signed commits.

## Why

A GitHub App that commits with `git push` cannot sign its commits: GitHub documents [signature verification for bots](https://docs.github.com/en/authentication/managing-commit-signature-verification/about-commit-signature-verification) only for commits created through its API. Where a rule requires signed commits, the push of an App is refused.

This tool publishes local commits through GitHub's API, so that GitHub signs them as the App. You commit, amend and rebase with Git as usual, and replace only the push.

## Install

It needs Git and Node 22.12 or later.

```bash
npm install --global github-app-companion
```

The package installs `git-as-app`, which Git runs as `git as-app`.

## Usage

```bash
git as-app push                      # publish the branch checked out on origin
git as-app push origin my-branch     # name the remote and the branch
git as-app push --force-with-lease   # after a rebase or an amend
git as-app push --force              # replace the branch, whoever changed it
git as-app push --dry-run            # say what would be done, and publish nothing
```

`git as-app -h` prints every option. `git as-app --help` does not: Git keeps `--help` for itself and looks for a manual page.

### What it guarantees

- The branch on GitHub moves once, at the end, when every commit is created, signed and equal to the local one. Whatever goes wrong earlier leaves it as it was.
- A branch never loses commits unless you ask for it. With `--force-with-lease`, it is replaced only if it is still where you last fetched it, also if somebody changes it while the push is running.
- The default branch is replaced with `--force` only.
- A merge commit is never published: bring a branch up to date with a rebase.
- Your local branch follows the signed commits. Your files, and what you have not committed yet, are not touched.

### What changes in the commits

GitHub signs a commit only when it writes the author and the date itself. The published commits therefore have the App as their author, whoever wrote the local ones, and a new id. Messages and files stay the same.

### Token

The command uses the installation token of the App, from the first of these that has one:

1. the variable `GH_TOKEN`, then `GITHUB_TOKEN`;
2. the credential helper Git is configured with.

The App needs the permission to write **Contents**, and **Workflows** too when it changes a workflow. With the token of a person the commits would not be signed, so the push stops.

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
