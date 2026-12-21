# Keter — features, editors and feature strings

This is the map of what Keter can do, and how every layout rule is now a
**feature string**: a short, named rule such as `chalon(pt=18)` or
`split-title-head(scale=1.6)` that works on any book.

- A **trained sefer type** (Vilna Shas, Mikraot Gedolot, the two-column
  Chassidic sefer, …) is just a list of feature strings
  (`src/engine/sefer-profiles.ts`). There is no per-type code any more.
- The **same string works on any book**: a chalon on a Siddur, a split
  title head on a one-column sefer, Vilna's bold dibbur on a Mishnah Berurah.
- A **layout that is not one of the trained types** is simply its own list.
  The Design panel's **Features** tab (תכונות הספר) shows the list for the
  open book. There you can remove a feature, add any feature with its
  values, type or paste strings, or copy every feature of a trained type.
- A **template saved from any book** carries its feature strings
  (`features` in the `.keter-template.json`), so it opens the same way.

The strings live in `src/engine/feature-strings.ts`. The gate
`scripts/training/feature-strings-equivalence.ts` proves that every trained
sefer type gives exactly the settings it gave before this change: 434
snapshots, every design over every starting layout. It runs in CI with all
the other training tests.

## String syntax

```
name
name(key=value, key=value)
name(value)                          a lone value fills the first parameter
hanging-indent(roles=primary_comment+secondary_comment)   several styles join with +
```

Values are numbers, `true` / `false`, or text (quotes are optional). A
string with an unknown name, an unknown parameter or a bad value is refused
with the reason. It is never half-applied, and the strings next to it still
apply.

## The editors and tools in Keter (inventory)

| Where | Editor / tool | What it edits |
|---|---|---|
| Home | New book form (`NewProjectForm`) | Name, book type (the 10 types), starter text, custom boxes |
| Home | Word import hub (`DocxImportHub`) | Source files per slot, automatic sefer-type detection |
| Header | Layout menu (`EditorialStudioHeader`) | Switch the book to any of the 10 types |
| Editor | Import banner | The detected layout and a change-layout menu |
| Design panel | Quick tune (כוונון מהיר) | Page size, margins, fonts, running head, all on one screen |
| Design panel | Letters and font (אותיות וגופן) | Font, size, weight, word and letter spacing, per style / paragraph / word |
| Design panel | Paragraph (פסקה ויישור) | Alignment, last line, line spacing, space before and after, indent / chalon, opening words |
| Design panel | Page and margins (עמוד ושוליים) | Page size, margins, columns, gutter, column rule, headings in the column, split title head, catchword, head size, running head, folios |
| Design panel | Gemara and commentaries (גמרא ומפרשים) | Knee shape, tiers, Rashi / Tosafot, dibbur, chalon by stream, Michtav, opening frame, transition marker, marginal columns |
| Design panel | Footnotes (הערות שוליים) | Footnote font, size, separator, peripheral streams |
| Design panel | Title page (עמוד שער) | Title page text, frame and border |
| Design panel | **Features (תכונות הספר)** | **The book's feature strings: see, add, remove, type, copy a sefer type** |
| Canvas | Floating toolbar (`FloatingContextToolbar`) | Font, size, leading, alignment, bold, push / pull a line |
| Canvas | On-page text editing (`InlineTextEditor`) | The text itself, in place |
| Canvas | Frame tools and frame menu | Custom-layout frames: draw, move, shape |
| Panel | Custom layout designer | Boxes of a custom page and their roles |
| Panel | Pages, thumbnails, navigator | Page order, overview, jumping |
| Panel | Story editor, content editor | Text only, by unit |
| Panel | Search and replace | Text across the book |
| Panel | Document hierarchy inspector | Roles and heading levels of the units |
| Panel | Dynamic knee and glyph inspectors | The knee solver and glyph shaping, for checking |
| Panel | QA fix list, proofreading, Shas QA | Layout problems, proofreading, Vilna checks |
| Panel | Typesetting rules | Local rule overrides |
| Panel | AI assistant, command palette | Commands in words, and quick actions |
| Panel | Suggestion review | Approve suggested changes from a shared `.keter` |
| Export | Export workspace | PDF (book / range), IDML, Word, `.keter`, templates |
| Tools | Font scanner | Fonts on the machine |

### The page engines

| Engine | Used for |
|---|---|
| `rav_text`: Vilna Tzuras HaDaf with dynamic knees | Gemara, with one amud a page and Rashi / Tosafot mirrored per amud |
| `mikraot_gedolot` | Chumash: pasuk and Onkelos, titled commentary bands |
| `source_top_commentary_bottom` | Mishnah Berurah, Rambam |
| `two_column`: prose columns | The two-column sefer (Chassidus, Mussar), its front matter on one-column pages |
| `single_column` | Running text, Siddur, Mishnayot, classic sefer |
| `yiddish_sefer` | Hebrew facing Yiddish |
| `custom_layout` | Boxes the user draws |

### Not strings yet

These are still edited in their own panels. They are candidates for the
next strings:
- the knee shape and tiers of a Gemara page;
- footnote styles and separators;
- peripheral streams;
- the paragraph separator;
- the transition marker (גמ׳);
- marginal columns (Ein Mishpat);
- the Michtav strip;
- title-page design;
- custom-layout boxes.

Their values still travel in a saved project and in a template as before.

## The catalogue

The part below is generated from the code. Rewrite it with
`npx tsx scripts/feature-catalog.ts`.

<!-- generated:start -->
### All feature strings (39)

#### Letters

| String | Hebrew name | What it does | Parameters |
|---|---|---|---|
| `body-font(family=…, size=…, role=main_source)` | גופן וגודל | הגופן והגודל של סגנון (גוף הטקסט כברירת מחדל). *(cannot be removed, only replaced)* | `family`, `size`, `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `leading(pt=16.5, role=main_source)` | ריווח שורות | המרחק בין שורה לשורה בנקודות. *(cannot be removed, only replaced)* | `pt` = 16.5, `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `kashya(ratio=1.15)` | יישור במרווחי מילים (כשיא) | שורה מלאה מושגת בהרחבת הרווחים בין המילים — הספר הקלאסי. | `ratio` = 1.15 |
| `tracking(em=0.02)` | ריווח אותיות | ריווח קבוע בין האותיות — מהדורה מודרנית. | `em` = 0.02 |

#### Paragraph

| String | Hebrew name | What it does | Parameters |
|---|---|---|---|
| `justify(role=main_source)` | יישור לשני הצדדים | בלוק מלא — השורות מגיעות לשני השוליים. | `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `solid-block(role=main_source)` | בלוק אחיד | בלוק מיושר אחד בלי הזחה, שורה אחרונה לימין (גוף הגמרא בווילנא). *(cannot be removed, only replaced)* | `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `no-indent(role=main_source)` | ללא הזחה | אין הזחה בשורה הראשונה ולא בשורות שאחריה. *(cannot be removed, only replaced)* | `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `first-line-indent(pt=12, role=main_source)` | הזחת שורה ראשונה | השורה הראשונה של כל פסקה פנימה (שו״ת, מוסר). | `pt` = 12, `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)` | הזחה מהשורה השנייה | כל השורות אחרי הראשונה פנימה (המפרשים; פסוק במקראות גדולות). | `pt` = 12, `roles` = primary_comment+secondary_comment+tertiary_comment |
| `second-line-indent(role=main_source)` | הזחת שורה שנייה (12pt) | כלל הטיפוגרפיה הקבוע: הזחה תלויה של 12 נקודות. *(cannot be removed, only replaced)* | `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `chalon(pt=18, mode=opening-word, lines=2, role=main_source)` | חלון | השורה השנייה של הפסקה מתחילה מתחת למילה השנייה של השורה הראשונה — החלון ברוחב מילת הפתיחה, כמו בספרים (או הזחה קבועה, מספר שורות, או כולן). | `pt` = 18, `mode` = opening-word (second-line / window / all / opening-word), `lines` = 2, `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `opening-words(count=1, scale=…, font=…, role=main_source)` | מילות פתיחה | המילים הראשונות של כל פסקה מודגשות, ואפשר גם גדולות יותר ובגופן אחר. | `count` = 1, `scale`, `font`, `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `paragraph-space(before=…, after=…, role=main_source)` | רווח בין פסקאות | רווח לפני ואחרי כל פסקה בנקודות (שורה ריקה = מרחק שורה). | `before`, `after`, `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `last-line(align=center, role=main_source)` | שורה אחרונה | יישור השורה האחרונה הקצרה של פסקה (ממורכזת תחת הפסקה). | `align` = center (right / center / justify), `role` = main_source (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `line-fill(on=true, min=0)` | מילוי שורה | השורה האחרונה של טור בעמוד, כשהטקסט ממשיך בעמוד הבא, נפרסת עד סוף השורה (כמו בגמרא ובמקראות גדולות). | `on` = true, `min` = 0 |

#### Headings

| String | Hebrew name | What it does | Parameters |
|---|---|---|---|
| `center-title(role=chapter)` | כותרת ממורכזת | כותרת הפרק / הפרשה באמצע. | `role` = chapter (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `heading-style(role=heading, font=…, size=…, bold=…, color=…, align=…, before=…, after=…)` | סגנון כותרת | גופן, גודל, הדגשה, צבע, יישור ורווחים של כותרת. *(cannot be removed, only replaced)* | `role` = heading (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote), `font`, `size`, `bold`, `color`, `align` (right / center / justify), `before`, `after` |
| `heading-plaque(role=main_title, on=true, style=rounded, frame=…)` | לוח מעוגל סביב הכותרת | מסגרת מעוגלת ומוצללת קלות סביב הכותרת (כמו שם הספר בעמוד הראשון). | `role` = main_title (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote), `on` = true, `style` = rounded (rounded / tab / frame), `frame` (simple_frame / double_ornate / crown_panel / chumash_cartouche / patterned_rect / stepped_frame / corner_ornament / swirl_scroll / filigree_corners / lace_band / oval_cartouche / scroll_corners) |
| `section-divider(ornament=orn-tp-pearl-curl, width=86)` | עיטור בין פרקים | עיטור קטן ברווח שלפני כל פרק או חלק חדש (לא בראש עמוד). | `ornament` = orn-tp-pearl-curl (orn-tp-pearl-curl / orn-tp-knot-curl / orn-tp-leaf-divider / orn-tp-ring-divider), `width` = 86 |

#### Columns

| String | Hebrew name | What it does | Parameters |
|---|---|---|---|
| `columns(count=2, gap=…)` | טורים | מספר הטורים והמרווח ביניהם. *(cannot be removed, only replaced)* | `count` = 2, `gap` |
| `headings-in-column(on=true)` | כותרות בתוך הטור | כותרת פרשה / סימן יושבת בתוך הטור והטקסט ממשיך, לא על פני שני הטורים. | `on` = true |
| `column-rule(on=true)` | קו בין הטורים | קו דק בין שני הטורים. | `on` = true |

#### Running head and foot

| String | Hebrew name | What it does | Parameters |
|---|---|---|---|
| `head-band(on=true)` | רצועה אפורה מאחורי הכותרת העליונה | רצועה אפורה בהירה מאחורי הכותרת העליונה, עם קו דק מתחתיה. | `on` = true |
| `running-head(on=true, font=…, chapter=…)` | כותרת עליונה | שורת כותרת בראש כל עמוד, ואפשר בגופן משלה. | `on` = true, `font`, `chapter` |
| `split-title-head(scale=1.3, topic=1)` | שם הספר מחולק מעל הטורים | חצי שם הספר מעל כל טור, הנושא (פרשה / יום טוב) באמצע, מספר הדף בפינה. | `scale` = 1.3, `topic` = 1 |
| `head-rule(style=diamond)` | קו מתחת לכותרת | קו דק לרוחב הטקסט מתחת לכותרת העליונה, עם מעוין קטן באמצע או בלי. | `style` = diamond (diamond / plain) |
| `book-toc(position=start, columns=2, levels=2)` | תוכן העניינים בספר | עמודי תוכן העניינים נוספים לספר אוטומטית ומסודרים: שני טורים, נקודות מוליכות, ראשי פרקים מודגשים. | `position` = start (start / end), `columns` = 2, `levels` = 2 |
| `catchword(on=true)` | מילת קישור (השומר) | המילה הראשונה של העמוד הבא בתחתית העמוד, כבדפוסים הישנים. | `on` = true |
| `vilna-running-head` | כותרת וילנא | שם הפרק, מספר הפרק ושם המסכת בראש הדף, הדף בפינה החיצונית. | — |

#### Page numbers

| String | Hebrew name | What it does | Parameters |
|---|---|---|---|
| `folio(style=hebrew, position=…)` | מספרי עמודים | אותיות (א, ב…), דף ועמוד (ב. / ב:) או ספרות; ומיקום. | `style` = hebrew (hebrew / daf-amud / numbers), `position` (top_outside / top_inside / top_center / bottom_outside / bottom_center) |

#### Gemara page

| String | Hebrew name | What it does | Parameters |
|---|---|---|---|
| `dibbur-bold(on=true)` | דיבור המתחיל מודגש | מילות הדיבור המתחיל במפרשים מודגשות. | `on` = true |
| `vilna-proportions` | פרופורציות וילנא | גודלי הגמרא והמפרשים וריווח השורות כפי שנמדדו בש״ס וילנא, לפי רוחב הדף. *(cannot be removed, only replaced)* | — |
| `commentary-script-like(role=secondary_comment, like=primary_comment)` | מפרש בכתב של מפרש אחר | תוספות באותיות רש״י כמו רש״י (בש״ס וילנא). *(cannot be removed, only replaced)* | `role` = secondary_comment (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote), `like` = primary_comment (main_source / primary_comment / secondary_comment / tertiary_comment / chapter / heading / subtitle / main_title / verse / footnote) |
| `opening-frame(scope=masechet_start, style=…)` | מסגרת למילה הפותחת | המילה הראשונה בתחילת המסכת בתוך מסגרת מעוטרת (בלי רצועת המכתב). | `scope` = masechet_start (masechet_start / chapter_start), `style` (simple_frame / double_ornate / crown_panel / chumash_cartouche / patterned_rect / stepped_frame / corner_ornament / swirl_scroll / filigree_corners / lace_band / oval_cartouche / scroll_corners) |

#### Page and margins

| String | Hebrew name | What it does | Parameters |
|---|---|---|---|
| `page-size(width=…, height=…)` | גודל הדף | רוחב וגובה הדף במילימטרים. *(cannot be removed, only replaced)* | `width`, `height` |
| `margins(top=…, bottom=…, inside=…, outside=…)` | שוליים | השוליים העליונים, התחתונים, הפנימיים והחיצוניים במילימטרים. *(cannot be removed, only replaced)* | `top`, `bottom`, `inside`, `outside` |
| `margin-ratios(top=…, bottom=…, inside=…, outside=…)` | שוליים ביחס לעמוד | השוליים באחוזים מגובה העמוד (עליון, תחתון) ומרוחבו (פנימי, חיצוני) — יחסי הספר לדוגמה בכל גודל עמוד. *(cannot be removed, only replaced)* | `top`, `bottom`, `inside`, `outside` |

#### Engine and sefer type

| String | Hebrew name | What it does | Parameters |
|---|---|---|---|
| `engine(name=single_column)` | מנוע עימוד | איזה מנוע מסדר את הדף: גמרא עם ברכיים, מקראות גדולות, טור אחד, שני טורים… *(cannot be removed, only replaced)* | `name` = single_column (rav_text / mikraot_gedolot / source_top_commentary_bottom / two_column / single_column / yiddish_sefer / custom_layout) |
| `sefer-type(type=prose)` | סוג ספר | כללי הסוג: בגמרא — כותרת וילנא, דף ועמוד, מסגרת פתיחה, גמ׳, עין משפט; בספר בטור אחד — מילת פתיחה מודגשת. *(cannot be removed, only replaced)* | `type` = prose (talmud / chumash / mishnah / halacha / siddur / yiddish / prose) |

### Every trained sefer type as strings (28)

**ש״ס וילנא — דף — Talmud Bavli — Vilna folio** (`talmud-bavli`)

```
vilna-proportions
center-title(role=chapter)
solid-block(role=main_source)
commentary-script-like(role=secondary_comment, like=primary_comment)
dibbur-bold
opening-frame(scope=masechet_start)
vilna-running-head
kashya
```

**vilna-shas** (`vilna-shas`)

```
vilna-proportions
center-title(role=chapter)
solid-block(role=main_source)
commentary-script-like(role=secondary_comment, like=primary_comment)
dibbur-bold
opening-frame(scope=masechet_start)
vilna-running-head
kashya
```

**ש״ס עוז והדר — Oz VeHadar Shas** (`shas-oz-vehadar`)

```
vilna-proportions
center-title(role=chapter)
solid-block(role=main_source)
commentary-script-like(role=secondary_comment, like=primary_comment)
dibbur-bold
opening-frame(scope=masechet_start)
vilna-running-head
kashya
folio(style=daf-amud)
```

**ש״ס ארטסקרול — שוטנשטיין — ArtScroll Schottenstein Shas (Hebrew page)** (`shas-artscroll`)

```
vilna-proportions
center-title(role=chapter)
solid-block(role=main_source)
commentary-script-like(role=secondary_comment, like=primary_comment)
dibbur-bold
opening-frame(scope=masechet_start)
vilna-running-head
kashya
folio(style=daf-amud)
```

**ש״ס שטיינזלץ — Steinsaltz Talmud** (`shas-steinzaltz`)

```
vilna-proportions
center-title(role=chapter)
solid-block(role=main_source)
commentary-script-like(role=secondary_comment, like=primary_comment)
dibbur-bold
opening-frame(scope=masechet_start)
vilna-running-head
kashya
folio(style=daf-amud)
```

**תלמוד ירושלמי — Talmud Yerushalmi** (`yerushalmi`)

```
justify
center-title
second-line-indent
hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)
dibbur-bold
kashya
folio(style=hebrew)
```

**מקראות גדולות — Mikraot Gedolot** (`mikraot-gedolot`)

```
justify
center-title
second-line-indent
kashya
```

**חומש עם תרגום ורש״י — Chumash with Targum and Rashi** (`chumash`)

```
justify
center-title
second-line-indent
hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)
kashya
folio(style=hebrew)
```

**נביאים וכתובים עם מפרשים — Nevi’im / Ketuvim with Commentaries** (`tanach-commentary`)

```
justify
center-title
second-line-indent
hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)
kashya
folio(style=hebrew)
```

**משנה עם ברטנורא — Mishnah with Bartenura** (`mishnah-classic`)

```
no-indent
justify
kashya
hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)
dibbur-bold(on=false)
center-title
folio(style=hebrew)
```

**משנה קהתי — Mishnah Kehati** (`mishnah-kehati`)

```
no-indent
justify
kashya
hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)
dibbur-bold(on=false)
center-title
folio(style=hebrew)
```

**משנה תורה — רמב״ם — Rambam — Mishneh Torah** (`mishneh-torah`)

```
no-indent
justify
kashya
hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)
dibbur-bold(on=false)
center-title
folio(style=hebrew)
```

**משנה ברורה — Mishnah Berurah** (`mishnah-berurah`)

```
no-indent
justify
kashya
hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)
dibbur-bold
center-title
folio(style=hebrew)
```

**שולחן ערוך — Shulchan Aruch** (`shulchan-aruch`)

```
no-indent
justify
kashya
hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)
center-title
```

**ארבעה טורים — Arba’ah Turim** (`tur`)

```
no-indent
justify
kashya
hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)
center-title
folio(style=hebrew)
```

**ערוך השולחן — Aruch HaShulchan** (`aruch-hashulchan`)

```
first-line-indent(pt=12)
justify
kashya
center-title
folio(style=hebrew)
```

**קיצור שולחן ערוך — Kitzur Shulchan Aruch** (`kitzur-shulchan-aruch`)

```
first-line-indent(pt=12)
justify
kashya
center-title
folio(style=hebrew)
```

**שו״ת — Responsa (She’elos U’teshuvos)** (`responsa`)

```
first-line-indent(pt=12)
justify
kashya
center-title
```

**מדרש רבה / תנחומא — Midrash Rabbah / Tanchuma** (`midrash`)

```
no-indent
justify
kashya
center-title
folio(style=hebrew)
```

**עין יעקב — Ein Yaakov** (`ein-yaakov`)

```
no-indent
justify
kashya
hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)
center-title
folio(style=hebrew)
```

**ספר מוסר — Mussar Sefer** (`mussar`)

```
first-line-indent(pt=12)
justify
kashya
center-title
folio(style=hebrew)
```

**תניא — ליקוטי אמרים — Tanya (Likutei Amarim)** (`tanya`)

```
first-line-indent(pt=12)
justify
kashya
center-title
folio(style=hebrew)
```

**דרוש חסידי — Chassidic Drush** (`chassidic-drush`)

```
no-indent
justify
kashya
center-title
folio(style=hebrew)
body-font(family=Noto Rashi Hebrew, size=13)
leading(pt=16.5)
opening-words(count=1, scale=1.12, font=Frank Ruhl Libre)
paragraph-space(before=0, after=16.5)
chalon(pt=18, mode=opening-word)
last-line(align=center)
heading-style(role=heading, font=Frank Ruhl Libre, bold=true, size=17.6, color=#1E1B18)
heading-style(role=heading, align=center, before=8, after=4)
columns(count=2, gap=22.68)
headings-in-column
catchword
split-title-head(scale=1.6)
running-head(font=Frank Ruhl Libre)
design-version(two-column-sefer=5)
```

**single-column** (`single-column`)

```
no-indent
justify
kashya
center-title
folio(style=hebrew)
opening-words(count=1, scale=1.12)
chalon(pt=18, mode=opening-word)
paragraph-space(before=0, after=12.5)
last-line(align=center)
heading-style(role=main_title, bold=true, size=22, align=center, before=16, after=20)
heading-plaque(role=main_title)
heading-style(role=chapter, bold=true, size=17, align=center, before=30, after=6)
heading-style(role=subtitle, bold=true, size=14, align=center, before=0, after=8)
section-divider(ornament=orn-tp-pearl-curl, width=86)
running-head(chapter=true)
split-title-head(scale=1.15, topic=0.85)
head-rule(style=diamond)
margin-ratios(top=11.8, bottom=8.4, inside=12.7, outside=13.6)
book-toc(position=start, columns=2, levels=2)
```

**סידור — Siddur** (`siddur`)

```
no-indent
justify
kashya
center-title
```

**מחזור — Machzor** (`machzor`)

```
no-indent
justify
kashya
center-title
folio(style=numbers, position=top_outside)
```

**ספר יידיש — Yiddish Sefer** (`yiddish-sefer`)

```
heading-style(role=chapter, size=17, align=center, before=12, after=8)
justify(role=main_source)
no-indent(role=main_source)
justify(role=primary_comment)
```

**מהדורת מכון מודרנית — Modern Machon Edition** (`machon-edition`)

```
no-indent
justify
tracking(em=0.02)
center-title
```

**Any other design** (`default`)

```
justify
center-title
```

After the list, every design also gets its engine strings: `engine(rav_text)` for a Vilna folio, `engine(mikraot_gedolot)` for a Chumash, the base layout's engine for a plain design (head + body + notes), and always `sefer-type(…)`.
<!-- generated:end -->
