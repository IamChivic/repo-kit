# Repo Kit

A small web page that manages GitHub repositories from a phone.
Browse a repo, add files, delete files, and push one commit.

## Run it

The page is three static files. Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 3002
```

Then open <http://localhost:3002>.

There is no build step and no server code.

## Use it

1. Make a fine-grained personal access token on GitHub.
   Give it **Contents: read and write** and **Administration: read and write** on the repos you want to manage.
2. Paste the token into the **Connect** field and press **Connect**.
3. Choose a repository, or create a new one.
4. Open a folder, choose files, write a commit message, and press **Commit & push**.

The token stays in the page memory. It is not saved and not sent anywhere except `api.github.com`.
A reload clears it.

## How the upload works

The page makes **one commit for all chosen files**, with the Git Data API:

1. `git.getRef` and `git.getCommit` read the head commit and its tree.
2. `git.createBlob` stores each file.
3. `git.createTree` builds one tree on top of the branch tree.
4. `git.createCommit` makes one commit.
5. `git.updateRef` moves the branch.

The branch moves only at the last step. If any step fails, the branch does not change.
The move is fast-forward only. If someone else pushes first, GitHub rejects the move and you can retry.

## Limits

- A blob can be at most 100 MB. GitHub rejects larger files.
- The Octokit library loads from a CDN (`jsdelivr`, with `esm.sh` as a fallback). Internet access is needed.
- Only the default branch is used.

## Files

| File | Contents |
| --- | --- |
| `index.html` | Markup only |
| `styles.css` | All CSS |
| `app.js` | All logic, ES module |
| `share.js` | Builds the share bar with [Socializer](https://github.com/vaakash/socializer) |
| `privacy.html` | Privacy policy |
| `sitemap.xml` | Sitemap for search engines |
| `robots.txt` | Crawl rules, points to the sitemap |

Live at <https://iamchivic.github.io/repo-kit/>.
