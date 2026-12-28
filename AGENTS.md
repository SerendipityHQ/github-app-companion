# Agents

## Language

Everything in this repository is written in English: code, comments, documentation, commit messages, issues and pull requests.

## AI model references

Do not mention AI models, AI tools or AI-generated content anywhere in this repository, commit messages, issues and pull requests included.

## What this project is

`github-app-companion` is the project and the npm package; `git-as-app` is the command it installs, which Git runs as `git as-app`. It is written in TypeScript.

It is a public tool: nothing in it may depend on a machine, an organisation or an App of ours, nor name one.

## Git

- `master` is the default branch. Every change reaches it through a pull request.
- Every commit is signed.
- A branch is brought up to date with a rebase, never by merging `master` into it.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `<type>(<scope>): <short description> [#<issue number>]`.

## Labels

- `[Status] Automerge` is for Dependabot's pull requests alone: Kodiak merges them once their checks pass (`.github/.kodiak.toml`).
- On any other pull request, use GitHub's own auto-merge: `gh pr merge <number> --auto --merge`.

## Writing style

Write each paragraph of a Markdown file on a single line, without wrapping it at a fixed width.
