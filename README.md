# asingh072318.github.io

One static page, built from two content files. No framework, no dependencies.

## Updating it

| To change | Edit |
|---|---|
| Intro, "Currently" line, stories, work, side projects, contact | `content/site.json` |
| Which post is featured, a post's one-line summary, a post from another site | `content/posts.json` |
| Look | `src/style.css` |
| The camera-roll example | `src/demo.js` |
| Photo, share card, icons | `assets/` (served from the site root; `photo` in site.json names the file) |

New posts on blog.aermes.ai appear on their own: the deploy workflow runs daily and reads the RSS feed. If the feed is down, the build uses `content/posts.cache.json`.

Push to `master` and the site rebuilds. To preview locally: `node build.mjs && open dist/index.html`.

## One-time setup

Repo Settings, Pages, Source: **GitHub Actions**.

Keep the "Currently" line fresh: update it when you publish or start something.
