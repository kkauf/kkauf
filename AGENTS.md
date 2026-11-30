# kkauf

kkauf.com: Eleventy site on git-connected Cloudflare Pages. Delivery rules: `~/.agents/skills/delivery/SKILL.md`. This file adds only what is special here.

- Deploy: push `main` (Pages builds it).
- Commit hook (`.githooks/pre-commit`, `git config core.hooksPath .githooks`): `~/github/Kaufmann.Earth/scripts/canon-check.py --surfaces kkauf,cv-fulltime` blocks a commit when the site copy or the full-time CV source drifts from `public-profile/canon.md`.
- After every publish: `python3 ~/github/Kaufmann.Earth/scripts/canon-check.py --live --linkedin <snapshot.md>` (see Kaufmann.Earth AGENTS.md).
- CV PDF: `files/konstantin-kaufmann-cv.pdf` = the full-time CV (AI Product Lead).
- Writing (`/writing/`): one folder per article, `writing/<slug>/index.njk` plus its images. Copy the front matter of an existing article (`title`, `description` from the article's first sentences at most 155 characters, `date`, `permalink`, `linkedin` once the LinkedIn article is live, `cover`). The body is the article's exact words as HTML. The index, feed and sitemap update by themselves. The folder `blog/` stays unpublished. Process: `~/.agents/playbooks/linkedin-edition/SKILL.md` § 6.
