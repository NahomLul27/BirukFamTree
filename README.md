# የአበጋዝ ደመቀ ቤተሰብ — Family tree website

This is a static website, so it needs no server or database. It works on any static host (GitHub Pages, Netlify, Cloudflare Pages, Vercel…).

| Page | What it does |
|---|---|
| `index.html` | Home page. Scroll down to the **Click here to see family tree** button. |
| `tree.html` | The tree. It starts with the first 2 generations, and each press of **More** adds 2 more. The search bar at the top finds a name and shows that person's full line back to the root. |
| `admin.html` | The admin editor. You can edit names, add children, move people, delete people and reorder them. **Save & publish** writes the changes to GitHub, and your host then redeploys the site. |

All names live in one file: `data/family_tree.json`.

---

## 1. Put it on GitHub

1. Go to github.com → **New repository** and give it a name, e.g. `family-tree`. It can be public or private (private works with Netlify, Cloudflare and Vercel; GitHub Pages on a private repo needs a paid plan).
2. On the new repository page, click **uploading an existing file**. Drag in **everything inside this folder** (`index.html`, `tree.html`, `admin.html`, `css/`, `js/`, `data/`, `README.md`, `.nojekyll`). Then click **Commit changes**.
   Make sure `index.html` is at the top level of the repository, not inside another folder.

## 2. Connect a host

**GitHub Pages (simplest):** in the repository, go to **Settings → Pages → Build and deployment**. Set Source to *Deploy from a branch*, Branch to `main`, folder `/ (root)`, then click Save. After about a minute the site is live at `https://YOUR-USERNAME.github.io/family-tree/`.

**Netlify / Cloudflare Pages / Vercel:** choose *Import from GitHub*, pick the repository, leave the build command **empty** and set the output/publish directory to `/` (root). Every change to the repository redeploys the site automatically.

**Your own domain:** in your host's domain settings, add the domain and copy the DNS records it shows into your domain registrar. HTTPS is turned on automatically.

## 3. Set up admin access (one time)

The admin page saves through GitHub, so you need a GitHub **access token** that can write to this one repository:

1. GitHub → your profile picture → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Name: `family tree admin`. Expiration: your choice (e.g. 1 year).
3. **Repository access → Only select repositories →** pick `family-tree`.
4. **Permissions → Repository permissions → Contents → Read and write.** Nothing else is needed.
5. Generate it and copy the token (it starts with `github_pat_`).

Then open `https://your-site/admin.html` and enter your GitHub username, the repository name and the token. Tick *Remember me* if it's your own device.

**Security notes**
- The token is stored only in your browser and is never put in the website files. Anyone can open `admin.html`, but nobody can save anything without a valid token.
- To give another family member admin rights, either add them as a collaborator on the repository so they can make their own token, or create a separate token for them. You can revoke any token at any time in GitHub settings.
- Every save is a commit, so GitHub keeps the full history. A mistake can always be undone from the repository's history.

## 4. Using the admin page

- **Find a name** with the search box, or browse the tree on the left. Click a name to select it.
- Change the **Name**, add an **English spelling** (the public search then works in English too), a **Note**, or clear the **Uncertain reading** tick once a name has been checked.
- **Add a child:** type one name, or several separated by commas, and press Add.
- **Move under a different parent:** use this to fix someone placed under the wrong parent. Everyone below them moves too.
- **Delete this person:** this also removes everyone listed below them, and asks you to confirm first.
- Press **Save & publish** when you're done. The public site updates once the host redeploys, usually within 1–2 minutes.
- **Edit offline / Download JSON:** you can also edit without signing in, download the file, and replace `data/family_tree.json` on GitHub yourself.

## 5. Try it on your computer first (optional)

Browsers block loading the data file from a page opened by double-click, so run a tiny local server from this folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Data format

```json
{
  "title": "የአበጋዝ ደመቀ ቤተሰብ",
  "subtitle": "The family of Abegaz Demeke",
  "root": {
    "id": "p001", "name": "አበጋዝ ደመቀ",
    "children": [
      { "id": "p002", "name": "ደጋጋ", "latin": "Degaga", "uncertain_reading": true, "note": "…", "children": [] }
    ]
  }
}
```

`latin`, `note` and `uncertain_reading` are optional. Search ignores titles (ወ/ሮ, አቶ, ወ/ት, ዶ/ር) and treats same-sounding letters as equal (ሰ/ሠ, ሀ/ሐ/ኀ, አ/ዐ, ጸ/ፀ).
