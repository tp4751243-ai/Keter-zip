# Family tree website

A static website for the family tree, from אדם הראשון down to today, with an
admin page for adding people.

- `index.html` — the public tree. Squares are men, circles women; the fill
  colour is the person's colour code; the gold line is the line from “me” up
  to the top of the tree. Click anyone for parents, spouses, children and
  their full line back to Adam. Search works in Hebrew and English.
- `admin.html` — log in with a GitHub token, add/edit/delete people, connect
  existing people, rename the colour codes, import a GEDCOM file, and
  **Save & publish** (commits `data/family.json`; the site redeploys itself).
- `data/family.json` — all the data. The admin page also downloads it as a backup.

## Publishing (one time)

1. GitHub → repository **Settings → Pages → Source: GitHub Actions**.
2. Run the **Family tree site** workflow (Actions tab), or push any change
   under `family-tree/`. The site appears at
   `https://<owner>.github.io/<repo>/`.

The branch the admin saves to is set in `config.js`; the workflow in
`.github/workflows/family-tree-pages.yml` must publish from the same branch.

## Getting the whole tree in

The chart image is too small to read every name from, so the data starts with
the Biblical line only (Adam → Zerubavel). To load everyone, export a
**GEDCOM (.ged)** file from the program the chart was made in (MyHeritage,
Geni, Ancestry, Gramps, FamilySearch …) and use *Import GEDCOM* on the admin page.
