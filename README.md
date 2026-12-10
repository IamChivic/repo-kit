# Repo Kit

A small web page that manages GitHub repositories from a phone.
Browse a repo, filter your repo list, open and edit a text file, add files,
delete files, and push one commit.

Live at <https://iamchivic.github.io/repo-kit/>.

## Run it

The page is static files. Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 3002
```

Then open <http://localhost:3002>.

There is no build step and no server code. The service worker needs `http://localhost` or HTTPS, so it stays off if you open the file directly.

## Use it

1. Make a fine-grained personal access token on GitHub.
   Give it **Contents: read and write** and **Administration: read and write** on the repos you want to manage.
2. Paste the token into the **Connect** field and press **Connect**.
3. Filter the list if it is long, then choose a repository, or create a new one.
4. Open a folder, choose files, write a commit message, and press **Commit & push**.
5. Tap a file to open it in the editor. **Save & commit** writes one commit.

The token stays in the page memory. It is not saved and not sent anywhere except `api.github.com`.
A reload clears it.

## Install it on the phone

The page is a web app. Open the live URL in Chrome or Safari, then use
"Add to Home screen". The app opens full screen, and the shell opens without a
network. All GitHub calls still need a network.

## How the upload works

The page makes **one commit for all chosen files**, with the Git Data API:

1. `git.getRef` and `git.getCommit` read the head commit and its tree.
2. `git.createBlob` stores each file.
3. `git.createTree` builds one tree on top of the branch tree.
4. `git.createCommit` makes one commit.
5. `git.updateRef` moves the branch.

The branch moves only at the last step. If any step fails, the branch does not change.
The move is fast-forward only. If someone else pushes first, GitHub rejects the move and you can retry.

The editor is different: it writes one file with `repos.createOrUpdateFileContents`,
which is also one commit.

## Limits

- A blob can be at most 100 MB. GitHub rejects larger files.
- The editor opens UTF-8 text files up to 512 KB. Other files are read-only.
- Only the default branch is used.
- Internet access is needed for every GitHub call.

## Security

- `vendor/octokit.js` is built from `@octokit/rest@20.1.2` with esbuild, so the page has no third-party script for the GitHub calls.
- The two CDN files (Socializer and Font Awesome) carry `integrity` hashes.
- Both pages send a Content-Security-Policy: scripts only from this site and those two CDNs, network calls only to `api.github.com`.

To rebuild the vendor file:

```sh
npm install @octokit/rest@20.1.2 esbuild
echo 'export { Octokit } from "@octokit/rest";' > entry.js
./node_modules/.bin/esbuild entry.js --bundle --format=esm --minify --target=es2022 --outfile=vendor/octokit.js
```

## Files

| File | Contents |
| --- | --- |
| `index.html` | Markup only |
| `styles.css` | All CSS |
| `app.js` | All logic, ES module |
| `share.js` | Builds the share bar with [Socializer](https://github.com/vaakash/socializer) |
| `sw.js` | Service worker: offline copy of the page |
| `manifest.webmanifest` | App name, colours and icons for the home screen |
| `icons/` | Home screen icons (192, 512, maskable, Apple touch) |
| `vendor/octokit.js` | Octokit bundle, built with esbuild |
| `privacy.html` | Privacy policy |
| `404.html` | Page for a wrong link |
| `og-image.png` | Preview image for shared links |
| `sitemap.xml` | Sitemap for search engines |
| `robots.txt` | Crawl rules, points to the sitemap |
| `LICENSE` | MIT licence |
| `CHANGELOG.md` | Version history |

## Licence

MIT. See `LICENSE`.
