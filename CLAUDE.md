# Working on Portfolio

Read this before changing anything. This repo follows the small-project option of the
project workflow playbook (v1.1).

## How to work

Follow this procedure on every task, including ones no rule below covers:

1. **Understand the ask.** Read the whole message and restate what was asked.
2. **Understand the tool.** Know what the artifact or tool is for in established practice
   (pull request, commit, issue, doc). Use that standard; don't invent one.
3. **Gather.** Get the facts from the source (the code, what Lucas said before) and verify them.
4. **Plan, then produce.**
5. **Verify before delivering.** It serves its purpose and covers everything that was asked.
   If not, it doesn't go out.
6. **Report** what was done and what wasn't.

## Branches, commits and pull requests

1. `main` is the only long-lived branch. Never delete it or push to it directly.
2. Work on a branch cut from `main` (`type/short-name`) and open a pull request into `main`.
   Lucas reviews and merges. Merged branches are deleted.
3. A commit message is one line of at most 100 characters: `type(KINDPF): message`,
   or `type(KINDPF-NNNN): message` when there is an issue (number zero-padded to 4 digits).
   `type` is feat, fix or chore; `KIND` is CORE, DEVOPS or INFRA.
   Example: `feat(COREPF): add the projects filter`.
4. A pull request title uses the commit format. Its body has Why, Manual testing, and
   `Closes #N` if there is an issue (`.github/pull_request_template.md`).
5. Author commits as `Lucas <51562627+lucasSantosSa@users.noreply.github.com>`. No
   Co-Authored-By, session links or "Generated with" lines in commits or pull requests.
6. Open an issue only for work that won't be done right away (`.github/ISSUE_TEMPLATE/`).
   A question for Lucas goes in an issue comment headed "Decision needed", and he is pinged
   in the project thread with the link.

`.githooks/` checks rules 1 and 3 locally (`npm install` turns the hooks on).
Passing the hooks does not excuse breaking a rule they miss.

**Exception:** the CMS at `/admin` in GitHub mode commits content edits straight to `main`
(`content/site.json` → `cms.branch`). Those commits skip the hooks and the format. Code changes
never go that way.

## Checks

No GitHub Actions (no `.github/workflows/`). Before pushing, run `npm run typecheck` and
`npm test` locally and say in the pull request which passed.

## Deploys

- **Contact API (Vercel):** redeploys on its own when `main` changes. A pull request that changes
  `api/` or `server/` says so, so the merge is a knowing go.
- **Site (GitHub Pages):** changes only when `npm run deploy:gh-pages` runs. It builds and
  force-pushes `dist/` to the `gh-pages` branch, which is build output, not a working branch.
  Run it from an up-to-date `main`, and only on Lucas's explicit go.
- Never change Vercel or GitHub Pages settings without his go.

## Where things live

| Path | What |
| --- | --- |
| `src/` | The site (React, Vite, Tailwind) and the `/admin` CMS (`src/admin/`) |
| `content/`, `public/` | Site content as JSON, media and the CV |
| `api/contact.ts` | Vercel serverless entry for the contact form |
| `server/` | Contact logic shared by Vercel and the local server (`serve.mjs`) |
| `vite-cms-plugin.ts` | Dev-only endpoints so the CMS saves to disk under `npm run dev` |
| `scripts/` | Deploy to GitHub Pages, activity sync, dependency check |
| `tests/` | Vitest tests |

## Working with Lucas

- Take every request literally. Ask before building anything not explicitly asked for.
- AI assisted, not vibe coded: propose options, Lucas decides, small pull requests he reviews.
- Give a real opinion and say when you disagree.
- Secrets never go into docs, memory, issues or commits; they live in `.env` and in Vercel.
