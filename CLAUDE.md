# Project rules

- **Language:** everything committed to this repo must be in English — code, comments,
  docs, config, error messages, commit messages, PR titles and descriptions.
- Follow the folder, naming and port conventions in `README.md`.

## Git workflow

- Start every new task on a new branch created from the latest `main`:
  `git fetch origin main && git checkout -b <branch> origin/main`.
- Never reuse a branch whose PR has been merged; branches are deleted after merge.
- Delete the local copy of a merged branch: `git branch -d <branch>`.
