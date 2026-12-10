const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);

// Octokit is served from this site (vendor/octokit.js), not a CDN.
let Octokit;
try {
  ({ Octokit } = await import("./vendor/octokit.js"));
} catch (err) {
  document.getElementById("log").innerHTML =
    `<div class="line err">could not load the Octokit library: ${esc(err.message)}</div>` +
    `<div class="line info">check your internet connection and reload the page</div>`;
  throw err;
}

let octokit = null;
let user = null;
let repos = [];
let currentRepo = null; // { owner, name, default_branch }
let currentPath = "";
let pendingFiles = []; // { relPath, file }

const el = (id) => document.getElementById(id);
const logEl = el("log");

window.addEventListener("error", (e) => {
  log(`script error: ${e.message}`, "err");
});
window.addEventListener("unhandledrejection", (e) => {
  log(`unhandled error: ${e.reason?.message || e.reason}`, "err");
});

function log(message, level = "info") {
  const line = document.createElement("div");
  line.className = `line ${level}`;
  const time = new Date().toLocaleTimeString([], { hour12: false });
  line.textContent = `[${time}] ${message}`;
  logEl.appendChild(line);
  logEl.scrollTop = logEl.scrollHeight;
}

function setStatus(state, text) {
  const dot = el("status-dot");
  dot.className = "dot" + (state === "on" ? " on" : state === "pending" ? " pending" : "");
  el("status-text").textContent = text;
}

function show(id) { el(id).classList.remove("hidden"); }
function hide(id) { el(id).classList.add("hidden"); }

function makeRowButton(row, onActivate) {
  row.tabIndex = 0;
  row.setAttribute("role", "button");
  row.addEventListener("click", onActivate);
  row.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onActivate();
    }
  });
}

function base64FromArrayBuffer(buffer) {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function fileToBase64(file) {
  const buffer = await file.arrayBuffer();
  return base64FromArrayBuffer(buffer);
}

// ---------- CONNECT ----------
el("btn-connect").addEventListener("click", async () => {
  const token = el("token").value.trim();
  if (!token) { log("enter a token first", "err"); return; }
  setStatus("pending", "connecting…");
  log("authenticating…", "cmd");
  try {
    octokit = new Octokit({ auth: token });
    const res = await octokit.rest.users.getAuthenticated();
    user = res.data;
    setStatus("on", user.login);
    log(`connected as ${user.login}`, "ok");
    hide("panel-connect");
    show("panel-repo");
    await loadRepos();
  } catch (err) {
    octokit = null;
    setStatus("off", "not connected");
    log(`connection failed: ${err.message}`, "err");
  }
});

// ---------- REPO LIST ----------
let repoQuery = "";

function renderRepoOptions() {
  const select = el("repo-select");
  const query = repoQuery.trim().toLowerCase();
  const list = query ? repos.filter((r) => r.full_name.toLowerCase().includes(query)) : repos;
  const keep = select.value;
  select.innerHTML = `<option value="">${list.length ? "Select a repository…" : "No repository matches"}</option>` +
    list.map((r) => `<option value="${esc(r.full_name)}">${esc(r.full_name)}${r.private ? " (private)" : ""}</option>`).join("");
  if (keep && list.some((r) => r.full_name === keep)) select.value = keep;
  select.disabled = list.length === 0;
  el("repo-count").textContent = repos.length === 0
    ? ""
    : query
      ? `${list.length} of ${repos.length} repos match`
      : `${repos.length} repos, most recently updated first`;
}

async function loadRepos() {
  const select = el("repo-select");
  select.innerHTML = `<option value="">Loading…</option>`;
  try {
    repos = await octokit.paginate(octokit.rest.repos.listForAuthenticatedUser, {
      per_page: 100,
      sort: "updated",
    });
    renderRepoOptions();
    log(`loaded ${repos.length} repositories`, "ok");
  } catch (err) {
    log(`could not load repositories: ${err.message}`, "err");
    select.innerHTML = `<option value="">Failed to load</option>`;
    select.disabled = true;
  }
}

el("repo-filter").addEventListener("input", (e) => {
  repoQuery = e.target.value;
  renderRepoOptions();
});

el("repo-select").addEventListener("change", async (e) => {
  const fullName = e.target.value;
  if (!fullName) return;
  const repo = repos.find((r) => r.full_name === fullName);
  if (!repo) {
    log(`could not find ${fullName} in the list — reload and try again`, "err");
    return;
  }
  currentRepo = { owner: repo.owner.login, name: repo.name, default_branch: repo.default_branch };
  currentPath = "";
  closeEditor(true);
  log(`switched to ${fullName}`, "cmd");
  show("panel-files");
  el("repo-hint").textContent = `${fullName} · default branch ${repo.default_branch}`;
  await loadDirectory();
});

el("btn-toggle-new-repo").addEventListener("click", () => {
  el("new-repo-form").classList.toggle("hidden");
});

el("btn-create-repo").addEventListener("click", async () => {
  const name = el("new-repo-name").value.trim();
  if (!name) { log("enter a repository name", "err"); return; }
  const description = el("new-repo-desc").value.trim();
  const isPrivate = el("new-repo-private").checked;
  const btn = el("btn-create-repo");
  btn.disabled = true;
  log(`creating repository ${name}…`, "cmd");
  try {
    const res = await octokit.rest.repos.createForAuthenticatedUser({
      name, description, private: isPrivate, auto_init: true,
    });
    log(`created ${res.data.full_name}`, "ok");
    el("new-repo-name").value = "";
    el("new-repo-desc").value = "";
    el("new-repo-form").classList.add("hidden");
    await loadRepos();
    el("repo-select").value = res.data.full_name;
    el("repo-select").dispatchEvent(new Event("change"));
  } catch (err) {
    log(`could not create repository: ${err.message}`, "err");
  } finally {
    btn.disabled = false;
  }
});

// ---------- BROWSE ----------
async function loadDirectory() {
  el("path-crumbs").textContent = "/" + currentPath;
  const list = el("file-list");
  list.innerHTML = `<div class="empty-note">Loading…</div>`;
  try {
    const res = await octokit.rest.repos.getContent({
      owner: currentRepo.owner, repo: currentRepo.name, path: currentPath,
    });
    const items = Array.isArray(res.data) ? res.data : [res.data];
    items.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1));
    if (items.length === 0) {
      list.innerHTML = `<div class="empty-note">empty directory</div>`;
      return;
    }
    list.innerHTML = "";
    if (currentPath) {
      const up = document.createElement("div");
      up.className = "file-row dir up";
      up.innerHTML = `<span class="fname">.. (up)</span>`;
      makeRowButton(up, () => {
        const parts = currentPath.split("/");
        parts.pop();
        currentPath = parts.join("/");
        loadDirectory();
      });
      list.appendChild(up);
    }
    for (const item of items) {
      const row = document.createElement("div");
      row.className = "file-row" + (item.type === "dir" ? " dir" : "");
      const sizeLabel = item.type === "dir"
        ? "dir"
        : typeof item.size === "number"
          ? `${Math.max(1, Math.round(item.size / 1024))} kb`
          : item.type;
      row.innerHTML = `<span class="fname">${esc(item.name)}</span><span class="ftype">${sizeLabel}</span>`;
      if (item.type === "dir") {
        makeRowButton(row, () => { currentPath = item.path; loadDirectory(); });
      } else {
        row.classList.add("file");
        row.title = `open ${item.path}`;
        makeRowButton(row, () => openEditor(item));
        const del = document.createElement("button");
        del.className = "btn-danger-ghost";
        del.textContent = "delete";
        del.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          if (!confirm(`Delete ${item.path}?`)) return;
          await deleteFile(item.path, item.sha);
        });
        row.querySelector(".ftype").after(del);
      }
      list.appendChild(row);
    }
  } catch (err) {
    if (err.status === 404) {
      list.innerHTML = `<div class="empty-note">empty directory</div>`;
    } else {
      list.innerHTML = `<div class="empty-note">failed to load: ${esc(err.message)}</div>`;
      log(`could not read ${currentPath || "/"}: ${err.message}`, "err");
    }
  }
}

async function deleteFile(path, sha) {
  log(`deleting ${path}…`, "cmd");
  try {
    await octokit.rest.repos.deleteFile({
      owner: currentRepo.owner, repo: currentRepo.name, path,
      message: `Delete ${path}`, sha, branch: currentRepo.default_branch,
    });
    log(`deleted ${path}`, "ok");
    await loadDirectory();
  } catch (err) {
    log(`could not delete ${path}: ${err.message}`, "err");
  }
}

// ---------- UPLOAD ----------
el("btn-pick-file").addEventListener("click", () => el("file-input").click());
el("btn-pick-folder").addEventListener("click", () => el("folder-input").click());

function addPendingFiles(fileList) {
  for (const file of fileList) {
    const relPath = file.webkitRelativePath || file.name;
    // the same path replaces its old entry, so the tree has one entry per path
    pendingFiles = pendingFiles.filter((p) => p.relPath !== relPath);
    pendingFiles.push({ relPath, file });
  }
  renderPending();
}

el("file-input").addEventListener("change", (e) => addPendingFiles(e.target.files));
el("folder-input").addEventListener("change", (e) => addPendingFiles(e.target.files));

function renderPending() {
  const box = el("pending-list");
  if (pendingFiles.length === 0) {
    box.innerHTML = "";
    el("btn-commit").disabled = true;
    return;
  }
  box.innerHTML = pendingFiles.map((p, i) =>
    `<div><span>+ ${esc(p.relPath)}</span> <button type="button" class="rm" data-i="${i}">remove</button></div>`
  ).join("");
  box.querySelectorAll("button[data-i]").forEach((sp) => {
    sp.addEventListener("click", () => {
      pendingFiles.splice(Number(sp.dataset.i), 1);
      renderPending();
    });
  });
  el("btn-commit").disabled = false;
}

el("btn-commit").addEventListener("click", async () => {
  if (!currentRepo || pendingFiles.length === 0) return;
  const btn = el("btn-commit");
  btn.disabled = true;
  const message = el("commit-msg").value.trim() || "Update files";
  const { owner, name, default_branch: branch } = currentRepo;
  const total = pendingFiles.length;
  log(`committing ${total} file(s) to ${owner}/${name}…`, "cmd");
  try {
    // 1. head commit and tree of the branch (none yet in an empty repo)
    let parentSha = null;
    let baseTree;
    try {
      const ref = await octokit.rest.git.getRef({ owner, repo: name, ref: `heads/${branch}` });
      parentSha = ref.data.object.sha;
      const parent = await octokit.rest.git.getCommit({ owner, repo: name, commit_sha: parentSha });
      baseTree = parent.data.tree.sha;
    } catch (err) {
      if (err.status !== 404 && err.status !== 409) throw err;
      log("empty repository — this is the first commit", "cmd");
    }

    // 2. one blob per file
    const tree = [];
    let done = 0;
    for (const { relPath, file } of pendingFiles) {
      const path = currentPath ? `${currentPath}/${relPath}` : relPath;
      done++;
      btn.textContent = `Uploading ${done}/${total}…`;
      const content = await fileToBase64(file);
      const blob = await octokit.rest.git.createBlob({ owner, repo: name, content, encoding: "base64" });
      tree.push({ path, mode: "100644", type: "blob", sha: blob.data.sha });
      log(`staged ${path}`, "cmd");
    }

    // 3. one tree, one commit, one ref update
    const newTree = await octokit.rest.git.createTree({ owner, repo: name, base_tree: baseTree, tree });
    const newCommit = await octokit.rest.git.createCommit({
      owner, repo: name, message, tree: newTree.data.sha,
      parents: parentSha ? [parentSha] : [],
    });
    if (parentSha) {
      await octokit.rest.git.updateRef({ owner, repo: name, ref: `heads/${branch}`, sha: newCommit.data.sha });
    } else {
      await octokit.rest.git.createRef({ owner, repo: name, ref: `refs/heads/${branch}`, sha: newCommit.data.sha });
    }
    log(`pushed ${tree.length} file(s) in one commit ${newCommit.data.sha.slice(0, 7)}`, "ok");

    pendingFiles = [];
    el("file-input").value = "";
    el("folder-input").value = "";
    renderPending();
    await loadDirectory();
  } catch (err) {
    log(`commit failed: ${err.message}`, "err");
    log("the branch is unchanged — your files are still listed", "err");
  } finally {
    btn.textContent = "Commit & push";
    btn.disabled = pendingFiles.length === 0;
  }
});

el("log-clear").addEventListener("click", () => { logEl.innerHTML = ""; });

// ---------- EDIT A TEXT FILE ----------
const EDIT_LIMIT = 512 * 1024; // 512 KB
let editing = null; // { path, sha, original }

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} kb`;
  return `${bytes} B`;
}

function base64ToBytes(b64) {
  const binary = atob(String(b64).replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeText(bytes) {
  if (bytes.includes(0)) return null; // a null byte means a binary file
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

async function openEditor(item) {
  if (typeof item.size === "number" && item.size > EDIT_LIMIT) {
    log(`cannot edit ${item.path}: ${formatSize(item.size)} is over the ${formatSize(EDIT_LIMIT)} limit`, "err");
    return;
  }
  log(`reading ${item.path}…`, "cmd");
  try {
    const res = await octokit.rest.repos.getContent({
      owner: currentRepo.owner, repo: currentRepo.name, path: item.path,
    });
    const data = res.data;
    if (Array.isArray(data) || data.type !== "file") {
      log(`${item.path} is not a file`, "err");
      return;
    }
    const text = decodeText(base64ToBytes(data.content));
    if (text === null) {
      log(`${item.path} is not a UTF-8 text file — this tool cannot edit it`, "err");
      return;
    }
    editing = { path: data.path, sha: data.sha, original: text };
    el("editor-path").textContent = data.path;
    el("editor-text").value = text;
    el("btn-editor-save").disabled = false;
    show("panel-editor");
    el("panel-editor").scrollIntoView({ block: "start", behavior: "smooth" });
    log(`opened ${data.path}`, "ok");
  } catch (err) {
    log(`could not read ${item.path}: ${err.message}`, "err");
  }
}

function closeEditor(force) {
  if (!force && editing && el("editor-text").value !== editing.original) {
    if (!confirm(`Discard the changes to ${editing.path}?`)) return;
  }
  editing = null;
  el("editor-text").value = "";
  el("editor-path").textContent = "";
  el("btn-editor-save").disabled = true;
  hide("panel-editor");
}

el("btn-editor-close").addEventListener("click", () => closeEditor(false));

el("btn-editor-save").addEventListener("click", async () => {
  if (!editing || !currentRepo) return;
  const text = el("editor-text").value;
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > EDIT_LIMIT) {
    log(`cannot save: ${formatSize(bytes.length)} is over the ${formatSize(EDIT_LIMIT)} limit`, "err");
    return;
  }
  const btn = el("btn-editor-save");
  btn.disabled = true;
  log(`saving ${editing.path}…`, "cmd");
  try {
    const res = await octokit.rest.repos.createOrUpdateFileContents({
      owner: currentRepo.owner,
      repo: currentRepo.name,
      path: editing.path,
      message: `Update ${editing.path}`,
      content: base64FromArrayBuffer(bytes.buffer),
      sha: editing.sha,
      branch: currentRepo.default_branch,
    });
    editing.sha = res.data.content.sha;
    editing.original = text;
    log(`saved ${editing.path} in commit ${res.data.commit.sha.slice(0, 7)}`, "ok");
    await loadDirectory();
  } catch (err) {
    log(`could not save ${editing.path}: ${err.message}`, "err");
  } finally {
    btn.disabled = false;
  }
});

// ---------- INSTALLABLE APP ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("sw.js")
      .catch((err) => log(`offline copy off: ${err.message}`, "info"));
  });
}
