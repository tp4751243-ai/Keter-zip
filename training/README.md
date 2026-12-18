# Layout training

"Training" in Keter means turning real reference pages into **rules,
reference text and automatic checks**. Every layout change is measured
against a real page. Nothing in the app learns from images.

## Vilna Shas

| Path | What it is |
|---|---|
| `vilna/<tractate>/corpus.json` | Reference text fetched from Sefaria (Gemara, Rashi, Tosafot, Gilyon HaShas, plus Ein Mishpat / Torah Or refs derived from Sefaria links). See `licenses` inside the file. |
| `vilna/<tractate>/baseline-<profile>.md` | Scorecard committed as a reference point. Compare new runs against it. |
| `out/` | Harness output: rendered pages + scorecards. Git-ignored. |

### Fetch a corpus (needs network access to www.sefaria.org)

```bash
NODE_USE_ENV_PROXY=1 npx tsx scripts/training/fetch-sefaria-vilna.ts Berakhot 2a 3b
```

### Score the engine

```bash
npx tsx scripts/training/vilna-harness.ts berakhot
```

Options:
- `--profile recipe|rav_text|all`
  - `recipe` is what the Shas wizard and DOCX import produce.
  - `rav_text` is the built-in sample path.
- `--ref <dir>` puts reference scans (`2a.png`, `2b.png` …) next to each rendered page.
- `--min-score N` exits 1 below N, so the harness can act as a CI gate.

### Rules scored

Rules come from the annotated Vilna pages:

| Rule | What is checked |
|---|---|
| D1 | Density: page count compared with the Vilna page count |
| H1 | Running head: perek name + `פרק N` + masechta |
| H2 | Folio (`ב.` / `ב:`) on the outer corner |
| F1 / F2 | Opening-word frame on the first daf only: correct word, tall enough, centred, word not repeated, no overlap |
| R1 | Rashi inner, Tosafot outer, mirrored per amud |
| M1 | Marginal apparatus drawn as side columns |
| L1 | Gemara / commentary size ratio |
| L2 | Even justification |
| P1 | Page filled to the bottom margin |
| P2 | No overlapping lines, nothing off the page |
| T1 / A1 | Info only: `גמ׳` markers, amud alignment |

## T15 — the Shulchan Aruch / Mishnah Berurah page

Reported: "the Shulchan Aruch is not so good". The recipes laid a halacha
book out as fixed boxes, so pages were half empty and every commentary
landed far from its se'if. The user's reference prints (train.zip: the
Mishnah Berurah volume, siman א, and the Shulchan Aruch screenshots) show
a stack of titled bands under the text. The engine is
`src/engine/halacha-page.ts`. The `shulchan-aruch` and `mishnah-berurah`
recipes select it with `engine(source_top_commentary_bottom)`, and so does
any book whose commentaries are halacha commentaries.

| File | What it holds |
|---|---|
| `halacha/shulchan-aruch/corpus.json` | Orach Chayim simanim 1–6 from Sefaria: the Shulchan Aruch (Maginei Eretz, Lemberg 1893, public domain) with the inline commentary anchors, plus Mishnah Berurah, Biur Halacha, Ba'er Hetev, Sha'arei Teshuvah, Be'er HaGolah, Magen Avraham and Turei Zahav. Each stream records its version and license. |
| `halacha/shulchan-aruch/scorecard-<mb\|sa>.json` | The latest scorecard, committed as a reference point. |

### Fetch the corpus and score the engine

```bash
NODE_USE_ENV_PROXY=1 npx tsx scripts/training/fetch-sefaria-shulchan-aruch.ts 1 6
```

```bash
npx tsx scripts/training/shulchan-aruch-harness.ts mb sa --render 9
```

- `mb` is the Mishnah Berurah edition: Be'er HaGolah, Ba'er Hetev | Sha'arei Teshuvah, Mishnah Berurah | Biur Halacha.
- `sa` is the plain edition: Be'er HaGolah, Turei Zahav | Magen Avraham, Ba'er Hetev | Sha'arei Teshuvah.
- The command exits 1 when a rule fails.

### Rules scored

| Rule | What is checked | First run |
|---|---|---|
| H1 | Every word of every stream printed exactly once | mb, sa: 0 lost |
| H2 | A note never starts before its anchor's page; share that starts on the same page | 0 before; 88% same page (the rest continue one or two pages later, as in print) |
| H3 | Pages filled to the bottom (pages before the last) | mean 99% |
| H4 | No page ends on a siman title, or on a title and one line | 0 |
| H5 | No two lines overlap | 0 |

### The page

- Siman title and its heading centred. The se'if letter is bold. The Rema (`הגה` up to the citation that ends its sentence) is set in Rashi script.
- Be'er HaGolah sits in the outer margin beside its line.
- Each commentary is its own titled column. The Mishnah Berurah sits beside the Biur Halacha and widens to the full width when the Biur Halacha ends. A stream alone in its band runs in two balanced columns.
- A page takes the largest run of text lines whose commentaries all fit. It then adds lines while each new note can still open on the page. The commentaries fill the page to the bottom, and the rest continues at the top of its band on the next page.
- No rules are drawn between bands; the titles mark them.
