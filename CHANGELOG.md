# Changelog

All notable changes to Repo Kit. Dates are the day of the push to `main`.

## 1.5.0 — 9 December 2026

- Filter the repository list by name. The list starts with the most recent repos.
- Installable app: web app manifest, icons and a service worker. The app opens offline.
- Open a text file, edit it and save it as one commit.
- Octokit is served from this site, not a CDN. The two CDN files carry integrity
  hashes. Both pages send a Content-Security-Policy.
- New `404.html`, MIT `LICENSE` and this changelog.

## 1.4.0 — 9 December 2026

- `sitemap.xml` and `robots.txt` for search engines.
- The repository homepage field points at the live site.

## 1.3.0 — 9 December 2026

- Open Graph image and Twitter image for link previews on both pages.

## 1.2.0 — 9 December 2026

- Share bar under the hero: X, LinkedIn, WhatsApp, Telegram and email.
- Removed the guessed `twitter:creator` tag.

## 1.1.0 — 9 December 2026

- SEO tags, Open Graph tags and JSON-LD schema.
- Privacy policy page, footer links and the "Made with love by Chivic" credit.

## 1.0.0 — 9 December 2026

- First release: connect with a token, browse a repo, upload many files in one
  commit, delete a file, create a repository.
