# Keter — every capability, setting and feature

The full list of what the software knows: 555 items in 33 sections. Written from the code (src/engine/capability-catalog.ts); a CI check fails if the code has a setting that is not named here. For each item: its name, where it lives in the settings (or its value), and the feature string that sets it — the words to train the software further with.

## Contents

1. Sefer types (the start screen) (10)
2. Sefer-type rule families (7)
3. Trained designs (presets / recipes) (27)
4. Page engines (7)
5. Paragraph types (content roles) (33)
6. Feature strings (reusable on any book) (32)
7. Page and margins (28)
8. Letters (per paragraph type) (23)
9. Paragraph (per paragraph type) (31)
10. Text block spacing (7)
11. Columns (6)
12. Header types, running head, page numbers (37)
13. Rav-text page (Gemara and commentaries) (60)
14. Footnotes (15)
15. Custom layout (drawn boxes) (7)
16. Title page and cover (32)
17. Indent types (chalon) (6)
18. Alignments and last line (15)
19. Page-number and head positions (6)
20. Daf / amud numbering (4)
21. Separators (7)
22. Margin commentaries (9)
23. Zones of a Gemara page (6)
24. Page sizes (15)
25. Custom boxes: roles, tiers and shapes (19)
26. Where a change applies (13)
27. Yiddish paragraph kinds (6)
28. Ornament places (5)
29. Units (3)
30. First-word box frames (12)
31. Title-page borders (23)
32. Title-page templates (12)
33. Built-in typesetting knowledge (32)

## 1. Sefer types (the start screen)

The ten book types offered when a book is started or its layout is changed.

| Name | Id | What it does |
|---|---|---|
| Gemara — Vilna Shas | `start:shas` | Gemara in the centre, Rashi and Tosafot around it, daf and amud |
| Chumash — Mikraot Gedolot | `start:chumash` | Verse and Targum on top, Rashi and commentaries below |
| Mishnayot | `start:mishnayos` | Mishnah on top, Bartenura below it |
| Shulchan Aruch | `start:halacha` | The Mechaber in the centre, Rema and commentaries around |
| Classic sefer | `start:classic` | Running text in one column, footnotes at the bottom |
| Upper source + commentaries | `start:source_top_commentary_bottom` | Rambam / Mishnah Berurah with a divider line |
| Two balanced columns | `start:two_column` | Chassidut and Mussar sefarim in two columns |
| Running text · Single column | `start:single_column` | Musar, halakha, derush and responsa books |
| Siddur | `start:siddur` | Prayer in a single column |
| Custom layout | `start:custom_layout` | Text boxes you draw |

## 2. Sefer-type rule families

Each book has one sefer type; it switches on that type's rules and off every other type's (string: sefer-type(…)).

| Name | Id | Feature string |
|---|---|---|
| Talmud (daf and amud) | `sefer-type:talmud` | `sefer-type(talmud)` |
| Chumash / Mikraot Gedolot | `sefer-type:chumash` | `sefer-type(chumash)` |
| Mishnayos | `sefer-type:mishnah` | `sefer-type(mishnah)` |
| Halacha | `sefer-type:halacha` | `sefer-type(halacha)` |
| Siddur / Machzor | `sefer-type:siddur` | `sefer-type(siddur)` |
| Yiddish | `sefer-type:yiddish` | `sefer-type(yiddish)` |
| Single-column sefer | `sefer-type:prose` | `sefer-type(prose)` |

## 3. Trained designs (presets / recipes)

Every ready design, with the feature strings it is made of.

| Name | Id | What it does |
|---|---|---|
| Talmud Bavli — Vilna folio | `recipe:talmud-bavli` | The standard Vilna Shas folio: Mishna in a boxed headword at the top of the central column, Gemara in large type down the middle with the stepped knee, Rashi on the inner (binding) side, Tosafot on the outer side, Ein Mishpat Ner Mitzvah, Masoret ha-Shas and Torah Or in the band below the knee, further commentaries (Rabbeinu Chananel, Rabbeinu Nissim) in the outer margin, and Gilyon ha-Shas / Hagahot ha-Bach as marginal notes. Recto (2a) geometry: Rashi right, Tosafot left; mirrored on verso (2b). — strings: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya |
| Mikraot Gedolot | `recipe:mikraot-gedolot` | Chumash with the verse in large type across the top, Targum Onkelos below it, and the commentaries (Rashi, Ramban, Ibn Ezra, Sforno, …) in columns underneath — up to six surrounding tiers. — strings: justify, center-title, second-line-indent, kashya |
| Shulchan Aruch | `recipe:shulchan-aruch` | The Shulchan Aruch page: the Mechaber’s text (siman / se’if) in larger type down the central column, surrounded by the commentaries in smaller type in columns around it — Magen Avraham and Biur HaGra on one side, Mishnah Berurah and Biur Halacha on the other, Be’er Hetev, Sha’arei Teshuva and Tziyunim u-Mekorot below — each commentary column carrying its own running header at the top. — strings: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), center-title |
| Chumash with Rishonim | `recipe:chumash-rishonim` | Chumash page: the verse in large type across the top, Rashi and Ramban in two columns below it, Ibn Ezra and Sforno in the lower band. — strings: justify, center-title |
| Responsa (She’elos U’teshuvos) | `recipe:responsa` | Responsa page: a single running column for the question and answer, headed by the siman banner, with a footnote band for sources and references. — strings: first-line-indent(pt=12), justify, kashya, center-title |
| Chassidic Drush | `recipe:chassidic-drush` | Chassidic sefer (Kedushat Levi, Noam Elimelech, Me’or Einayim …) in two justified columns: body in Rashi script, each paragraph opening with bold square-letter words, no first-line indent, parsha / section headings centred inside the column, Hebrew-letter folio. — strings: no-indent, justify, kashya, center-title, folio(style=hebrew), body-font(family=Noto Rashi Hebrew, size=13), leading(pt=16.5), opening-words(count=1, scale=1.12, font=Frank Ruhl Libre), paragraph-space(before=0, after=16.5), chalon(pt=18, mode=second-line), last-line(align=center), heading-style(role=heading, font=Frank Ruhl Libre, bold=true, size=17.6, color=#1E1B18), heading-style(role=heading, align=center, before=8, after=4), columns(count=2, gap=22.68), headings-in-column, catchword, split-title-head(scale=1.6), running-head(font=Frank Ruhl Libre), design-version(two-column-sefer=4) |
| Yiddish Sefer | `recipe:yiddish-sefer` | Yiddish sefer page: Hebrew source in the right-hand column, Yiddish text (Tzenerene, translation or commentary) in the left-hand column, with a footnote band below. — strings: heading-style(role=chapter, size=17, align=center, before=12, after=8), justify(role=main_source), no-indent(role=main_source), justify(role=primary_comment) |
| Modern Machon Edition | `recipe:machon-edition` | Modern Machon-style edition: a clean single running column with a running title, first-line indents, and a footnote band. The neutral default when no historical pattern matches. — strings: no-indent, justify, tracking(em=0.02), center-title |
| Siddur | `recipe:siddur` | Siddur page: a single column of prayer text, a centred running header (e.g. “מנחה לשבת”) at the top of each page, folio numbers at the outer top corners, centred section headings inside the text, and small marginal notes (halachic notes / source notes) in the outer margin. Nusach variants (Ashkenaz / Sefard / Edot HaMizrach / Ari / Teman, see the `nusach` metadata) share this geometry — the difference between nusachot is content order and kavanot, not layout — so one recipe serves all five. — strings: no-indent, justify, kashya, center-title |
| Oz VeHadar Shas | `recipe:shas-oz-vehadar` | Oz VeHadar (Metivta) Shas: the same Tzuras HaDaf geometry as the Vilna folio — Gemara in the centre with the stepped knee, Rashi inner, Tosafot outer, Ein Mishpat / Masoret ha-Shas / Torah Or in the band below the knee — but with a corrected text, an EXPANDED outer-margin commentary set (Rabbeinu Chananel, Ran, Tosafot Rid, Hagahos HaRi Landau), a marginalia / cross-reference strip in the outer column, WIDER outer columns (26% vs the Vilna 24%), and a variant-readings footnote band at the foot of the page. — strings: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya, folio(style=daf-amud) |
| ArtScroll Schottenstein Shas (Hebrew page) | `recipe:shas-artscroll` | ArtScroll Schottenstein (Hebrew page): the Vilna folio — Gemara centre with the stepped knee, Rashi inner, Tosafot outer, lower band of Ein Mishpat / Masoret ha-Shas / Torah Or — at the LARGER 9"x12" (229x305mm) format, with vowelized and punctuated Gemara and Rashi and BOLD Rashi headings. Vowelization is a text property, not layout geometry, and is recorded here rather than modelled. The facing English elucidation page is a SPREAD property the per-page engine does not model: this recipe describes the Hebrew page only, honestly — the facing page is not faked. — strings: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya, folio(style=daf-amud) |
| Steinsaltz Talmud | `recipe:shas-steinzaltz` | Steinsaltz Talmud: the Vilna folio — Gemara centre with the stepped knee, Rashi inner, Tosafot outer, lower band of Ein Mishpat / Masoret ha-Shas / Torah Or — with vowels and punctuation throughout and the explanatory notes in the margin band (outer-margin commentary column, inner marginal notes, and a notes band at the foot of the page). Vowelization is a text property, not layout geometry, and is recorded here rather than modelled. — strings: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya, folio(style=daf-amud) |
| Talmud Yerushalmi | `recipe:yerushalmi` | Talmud Yerushalmi: the CRITICAL difference from Bavli is the folio — FOUR sub-pages (a/b/c/d), two text columns per side (this recto page shows sub-page a on the right and sub-page b on the left; c and d are on the verso), and citations by tractate / chapter / halakha, not daf-amud. Mishnah + Yerushalmi Gemara fill the two central columns; Pnei Moshe surrounds them (Rashi’s role); Korban HaEdah and Ridvaz are the further tiers below; a cross-reference band runs along the foot. Folio style is the NEW 'yerushalmi-abcd' — the engine has no renderer for the a/b/c/d suffixes yet, so on apply it falls back to plain-number folios (recorded honestly, not faked). — strings: justify, center-title, second-line-indent, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold, kashya, folio(style=hebrew) |
| Mishnah with Bartenura | `recipe:mishnah-classic` | Mishnah with Bartenura and Tosafot Yom Tov: the Mishnah text in larger type at the top / centre of the page, Bartenura directly below it in smaller type, Tosafot Yom Tov (Ikar in compact printings) and the Rambam’s Mishnah commentary in the lower band, and a notes band at the foot. Structure is seder / masechet / perek / mishnah, with chapter headings. A bare 'mishnah' hint alone is weak for classification (see RESEARCH-NOTE.md) — it needs a commentary marker. — strings: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold(on=false), center-title, folio(style=hebrew) |
| Mishnah Kehati | `recipe:mishnah-kehati` | Mishnah Kehati: one mishnah plus its modern-Hebrew explanation as a single unit — the Mishnah at the top of the column and the Kehati commentary directly below it, with a thematic introduction before each mishnah and Bartenura also printed at the foot of the column. Single column, generous leading, first-line indents. The tractate introduction page is a content feature (same single-column geometry). — strings: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold(on=false), center-title, folio(style=hebrew) |
| Rambam — Mishneh Torah | `recipe:mishneh-torah` | Rambam Mishneh Torah: 14 sefarim → halachot (chapters) → halachot (paragraphs). The Rambam text fills the central column; Kesef Mishneh flanks it on the right and Maggid Mishneh on the left (Venice 1574–75 set the leaf format: Kesef Mishneh on one side of the leaf, Maggid Mishneh on its verso); Lechem Mishneh and Hagahot Maimuniyot sit in the lower flanks. The Raavad glosses are printed INTERSPERSED in the Rambam text — the box flow cannot place a second stream inside the central column, so the recipe records them honestly as a gloss band directly under the Rambam column (the closest the box flow can represent) and notes the true position here. Raavad glosses have no dibbur hamatchil. — strings: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold(on=false), center-title, folio(style=hebrew) |
| Mishnah Berurah | `recipe:mishnah-berurah` | Mishnah Berurah page — DISTINCT from the generic Shulchan Aruch layout (central column surrounded by commentaries): the Shulchan Aruch + Rema text sits at the TOP of the page, and UNDERNEATH it Mishnah Berurah, Biur Halacha, Be’er Heitev and Shaarei Teshuvah, with Sha’ar HaTziyun as the footnote band at the foot — six texts total, each in its own width / font / size. Numbered se’if katan (ס״ק) markers run through the Mishnah Berurah. Biur Halacha entries open with a dibbur hamatchil (ד״ה). — strings: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold, center-title, folio(style=hebrew) |
| Aruch HaShulchan | `recipe:aruch-hashulchan` | Aruch HaShulchan: a single running column following the Tur / Shulchan Aruch simanim — the simanim match, the se’ifim do NOT match the Shulchan Aruch — with sources cited inline from the Gemara and the Rambam. No surrounding commentaries: a prose code, not a flanked folio. — strings: first-line-indent(pt=12), justify, kashya, center-title, folio(style=hebrew) |
| Arba’ah Turim | `recipe:tur` | Arba’ah Turim: the Tur text in the central column; the Bach in the full-height right flank, Drishah and Prishah stacked in the left flank, and Beit Yosef as the lower band. Structure is the four turim → simanim → se’ifim. A bare 'tur' / 'טור' hint alone is weak for classification (see RESEARCH-NOTE.md) — it needs a Tur commentary marker; 'ב״ח' alone is also Hagahot ha-Bach and needs a Tur marker too. — strings: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), center-title, folio(style=hebrew) |
| Kitzur Shulchan Aruch | `recipe:kitzur-shulchan-aruch` | Kitzur Shulchan Aruch: a single column of short practical paragraphs, numbered by siman and se’if, with first-line indents — a prose code for daily use. — strings: first-line-indent(pt=12), justify, kashya, center-title, folio(style=hebrew) |
| Chumash with Targum and Rashi | `recipe:chumash` | Chumash: simpler than Mikraot Gedolot — the verse in large type across the top of the page, Targum Onkelos directly below it, and Rashi in a column beneath. The common printed Chumash. A bare 'chumash' hint alone is weak for classification (see RESEARCH-NOTE.md) — it needs a verse or a Targum / Rashi marker. — strings: justify, center-title, second-line-indent, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), kashya, folio(style=hebrew) |
| Nevi’im / Ketuvim with Commentaries | `recipe:tanach-commentary` | Nevi’im / Ketuvim with commentaries: the verse at the top of the page, Metzudat David and Metzudat Tzion in the right-hand column and Radak in the left-hand column below it, and the Malbim in a band along the foot of the page. — strings: justify, center-title, second-line-indent, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), kashya, folio(style=hebrew) |
| Midrash Rabbah / Tanchuma | `recipe:midrash` | Midrash Rabbah / Tanchuma: the verse lemma in BOLD at the top of each unit (a bold lemma, not a dibbur hamatchil — the recipe carries no dibbur rule), and the midrashic exposition in a single column below it; "דבר אחר" and "ר׳ ... אמר" lemma markers open sections as heads, and parashah headings are centred. There is NO footnote band on a Midrash page (recorded, not faked). — strings: no-indent, justify, kashya, center-title, folio(style=hebrew) |
| Ein Yaakov | `recipe:ein-yaakov` | Ein Yaakov: the aggadic selections from the Talmud in a single column, with the commentary below each selection; headings per sugya. — strings: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), center-title, folio(style=hebrew) |
| Mussar Sefer | `recipe:mussar` | Mussar sefer (Mesillat Yesharim, Chovot HaLevavot, Orchos Tzaddikim): systematic prose in two justified columns, chapter / sha’ar headings centred, first-line indents. Often vowelized (nikud) — a text property, not layout geometry, recorded here rather than modelled. Chovot HaLevavot has 10 gates (she’arim). No dibbur — chapter headings only. — strings: first-line-indent(pt=12), justify, kashya, center-title, folio(style=hebrew) |
| Tanya (Likutei Amarim) | `recipe:tanya` | Tanya (Likutei Amarim): 53 chapters of dense single-column prose, chapter headings centred, a footnote band for sources. Igeret HaTeshuvah and Igeret HaKodesh are the later sections of the same book (same geometry). No dibbur — chapter headings only. — strings: first-line-indent(pt=12), justify, kashya, center-title, folio(style=hebrew) |
| Machzor | `recipe:machzor` | Machzor (Rosh Hashanah / Yom Kippur): a LARGER format than a weekday siddur, a single column of prayer text with a centred running header naming the service, folio numbers at the outer top corners, and a marginal strip for notes. Piyyutim take a distinct indented verse style with refrains centred; selichot and Ne’ilah are separate sections. The acrostic layout of piyyutim is NOT modelled — piyyutim get the indented-verse treatment the engine supports, recorded honestly here. A bare 'rosh hashanah' / 'yom kippur' hint alone is weak for classification (see RESEARCH-NOTE.md) — it needs a prayer marker. — strings: no-indent, justify, kashya, center-title, folio(style=numbers, position=top_outside) |

## 4. Page engines

How a page is built (string: engine(…)).

| Name | Id | Feature string | What it does |
|---|---|---|---|
| Vilna Tzuras HaDaf (multi-text with knees) | `rav_text` | `engine(rav_text)` | Gemara centred, Rashi inside and Tosafot outside, stepped knees, one amud a page, mirrored per amud. |
| Mikraot Gedolot | `mikraot_gedolot` | `engine(mikraot_gedolot)` | Pasuk and Onkelos on top, titled commentary bands below. |
| Upper source + commentaries | `source_top_commentary_bottom` | `engine(source_top_commentary_bottom)` | Source on top, commentary below a divider (Mishnah Berurah, Rambam). |
| Two balanced columns (prose columns) | `two_column` | `engine(two_column)` | Two columns, headings in or across the columns, front matter on full-width pages. |
| Running text, one column | `single_column` | `engine(single_column)` | One justified column with footnotes at the foot. |
| Yiddish sefer (facing columns) | `yiddish_sefer` | `engine(yiddish_sefer)` | Hebrew source facing Yiddish translation and commentary. |
| Custom boxes | `custom_layout` | `engine(custom_layout)` | Boxes the user draws; text flows box to box. |

## 5. Paragraph types (content roles)

What each paragraph is; every style, rule and engine works by role.

| Name | Id |
|---|---|
| Book | `book` |
| Main title | `main_title` |
| Subtitle | `subtitle` |
| Introduction (hakdama) | `introduction` |
| Chapter / perek / parsha title | `chapter` |
| Siman | `siman` |
| Seif | `seif` |
| Heading | `heading` |
| Subheading | `subheading` |
| Main text (Gemara / source / body) | `main_source` |
| Verse (pasuk) | `verse` |
| Regular paragraph | `regular_paragraph` |
| Emphasised paragraph | `bold_special` |
| First commentary (Rashi) | `primary_comment` |
| Second commentary (Tosafot) | `secondary_comment` |
| Further commentaries (margins) | `tertiary_comment` |
| Dibbur hamatchil | `dibbur_hamatchil` |
| Footnote | `footnote` |
| Side note | `side_note` |
| Cross-reference (mareh makom) | `cross_reference` |
| Ornament | `ornament` |
| Continuation marker | `continuation` |
| Page element (head / folio) | `page_element` |
| Table | `table` |
| Image | `image` |
| Chart | `chart` |
| Caption | `caption` |
| List item | `list_item` |
| Running head (style) | `header_running` |
| Page number (style) | `folio_number` |
| Halacha (style) | `halakha` |
| Quotation (style) | `quote` |
| Body text (style) | `body` |

## 6. Feature strings (reusable on any book)

Every rule as a short string; trained sefer types are lists of these.

| Name | Id | Feature string | What it does |
|---|---|---|---|
| Font and size | `feature:body-font` | `body-font(family=…, size=…, role=main_source)` | family, size, role=main_source |
| Line spacing | `feature:leading` | `leading(pt=16.5, role=main_source)` | pt=16.5, role=main_source |
| Justify by word spacing (kashya) | `feature:kashya` | `kashya(ratio=1.15)` | ratio=1.15 |
| Letter spacing (tracking) | `feature:tracking` | `tracking(em=0.02)` | em=0.02 |
| Justified | `feature:justify` | `justify(role=main_source)` | role=main_source |
| Solid block | `feature:solid-block` | `solid-block(role=main_source)` | role=main_source |
| No indent | `feature:no-indent` | `no-indent(role=main_source)` | role=main_source |
| First-line indent | `feature:first-line-indent` | `first-line-indent(pt=12, role=main_source)` | pt=12, role=main_source |
| Second-line (hanging) indent | `feature:hanging-indent` | `hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)` | pt=12, roles=primary_comment+secondary_comment+tertiary_comment |
| Second-line indent (12pt) | `feature:second-line-indent` | `second-line-indent(role=main_source)` | role=main_source |
| Chalon (window) | `feature:chalon` | `chalon(pt=18, mode=second-line, lines=2, role=main_source)` | pt=18, mode=second-line, lines=2, role=main_source |
| Opening words | `feature:opening-words` | `opening-words(count=1, scale=…, font=…, role=main_source)` | count=1, scale, font, role=main_source |
| Space between paragraphs | `feature:paragraph-space` | `paragraph-space(before=…, after=…, role=main_source)` | before, after, role=main_source |
| Last line | `feature:last-line` | `last-line(align=center, role=main_source)` | align=center, role=main_source |
| Centred title | `feature:center-title` | `center-title(role=chapter)` | role=chapter |
| Heading style | `feature:heading-style` | `heading-style(role=heading, font=…, size=…, bold=…, color=…, align=…, before=…, after=…)` | role=heading, font, size, bold, color, align, before, after |
| Columns | `feature:columns` | `columns(count=2, gap=…)` | count=2, gap |
| Headings inside the column | `feature:headings-in-column` | `headings-in-column(on=true)` | on=true |
| Rule between columns | `feature:column-rule` | `column-rule(on=true)` | on=true |
| Running head | `feature:running-head` | `running-head(on=true, font=…)` | on=true, font |
| Split title head | `feature:split-title-head` | `split-title-head(scale=1.3)` | scale=1.3 |
| Catchword | `feature:catchword` | `catchword(on=true)` | on=true |
| Vilna running head | `feature:vilna-running-head` | `vilna-running-head` |  |
| Page numbers | `feature:folio` | `folio(style=hebrew, position=…)` | style=hebrew, position |
| Bold dibbur hamatchil | `feature:dibbur-bold` | `dibbur-bold(on=true)` | on=true |
| Vilna proportions | `feature:vilna-proportions` | `vilna-proportions` |  |
| Commentary in another commentary’s script | `feature:commentary-script-like` | `commentary-script-like(role=secondary_comment, like=primary_comment)` | role=secondary_comment, like=primary_comment |
| Opening-word frame | `feature:opening-frame` | `opening-frame(scope=masechet_start, style=…)` | scope=masechet_start, style |
| Page size | `feature:page-size` | `page-size(width=…, height=…)` | width, height |
| Margins | `feature:margins` | `margins(top=…, bottom=…, inside=…, outside=…)` | top, bottom, inside, outside |
| Page engine | `feature:engine` | `engine(name=single_column)` | name=single_column |
| Sefer type | `feature:sefer-type` | `sefer-type(type=prose)` | type=prose |

## 7. Page and margins

| Name | Setting | Feature string |
|---|---|---|
| Page engine | `pageLayout.layoutType` | `engine(…)` |
| Page engine (book) | `layoutType` |  |
| Sefer type | `pageLayout.seferType` | `sefer-type(…)` |
| Page size preset | `pageLayout.pageSizePreset` |  |
| Orientation | `pageLayout.orientation` |  |
| Page width | `pageLayout.pageWidthPt` | `page-size(width=…)` |
| Page height | `pageLayout.pageHeightPt` | `page-size(height=…)` |
| Top margin | `pageLayout.marginTopPt` | `margins(top=…)` |
| Bottom margin | `pageLayout.marginBottomPt` | `margins(bottom=…)` |
| Inside (gutter) margin | `pageLayout.marginInsidePt` | `margins(inside=…)` |
| Outside margin | `pageLayout.marginOutsidePt` | `margins(outside=…)` |
| Mirrored margins (right / left pages) | `pageLayout.mirrorMargins` |  |
| Page width (geometry) | `pageLayout.geometry.pageWidth` |  |
| Page height (geometry) | `pageLayout.geometry.pageHeight` |  |
| Top margin (geometry) | `pageLayout.geometry.marginTop` |  |
| Bottom margin (geometry) | `pageLayout.geometry.marginBottom` |  |
| Inside margin (geometry) | `pageLayout.geometry.marginInside` |  |
| Outside margin (geometry) | `pageLayout.geometry.marginOutside` |  |
| Left-hand (verso) page | `pageLayout.geometry.isVerso` |  |
| Columns | `pageLayout.columnCount` | `columns(count=…)` |
| Gap between columns (gutter) | `pageLayout.columnGutterPt` | `columns(gap=…)` |
| Head band height | `pageLayout.headerBandHeightPt` |  |
| Foot band height | `pageLayout.footerBandHeightPt` |  |
| Page number position | `pageLayout.pageNumberPosition` |  |
| Show the running head | `pageLayout.showRunningHeader` |  |
| Show the running foot | `pageLayout.showRunningFooter` |  |
| Running head size | `pageLayout.runningHeaderFontSizePt` |  |
| Text tiers (widths, sizes, sides of each stream) | `pageLayout.tiers` |  |

## 8. Letters (per paragraph type)

| Name | Setting | Feature string |
|---|---|---|
| Font | `roleStyles.<role>.character.fontFamily` | `body-font(family=…)` |
| Font size | `roleStyles.<role>.character.fontSizePt` | `body-font(size=…)` |
| Weight | `roleStyles.<role>.character.fontWeight` |  |
| Font style (normal / italic) | `roleStyles.<role>.character.fontStyle` |  |
| Bold | `roleStyles.<role>.character.isBold` |  |
| Italic | `roleStyles.<role>.character.isItalic` |  |
| Underline | `roleStyles.<role>.character.isUnderline` |  |
| Text colour | `roleStyles.<role>.character.textColor` |  |
| Letter spacing (tracking) | `roleStyles.<role>.character.trackingEm` | `tracking(em=…)` |
| Word spacing / line fill-up by word spaces (kashya) | `roleStyles.<role>.character.wordSpacingRatio` | `kashya(ratio=…)` |
| Horizontal letter scale | `roleStyles.<role>.character.horizontalScalePercent` |  |
| Baseline shift | `roleStyles.<role>.character.baselineShiftPt` |  |
| Superscript / subscript | `roleStyles.<role>.character.scriptPosition` |  |
| Kerning | `roleStyles.<role>.character.openTypeFeatures.kerning` |  |
| Ligatures | `roleStyles.<role>.character.openTypeFeatures.ligatures` |  |
| Contextual alternates | `roleStyles.<role>.character.openTypeFeatures.contextualAlternates` |  |
| Vowel / cantillation placement | `roleStyles.<role>.character.openTypeFeatures.markPositioning` |  |
| Stacked marks (mark-to-mark) | `roleStyles.<role>.character.openTypeFeatures.markToMark` |  |
| Hebrew typography mode | `roleStyles.<role>.character.openTypeFeatures.hebrewTypographyMode` |  |
| Style name (English) | `roleStyles.<role>.displayNameEn` |  |
| Style name (Hebrew) | `roleStyles.<role>.displayNameHe` |  |
| Paragraph type of the style | `roleStyles.<role>.role` |  |
| Weight set by the sefer type | `roleStyles.<role>.seferTypeWeight` |  |

## 9. Paragraph (per paragraph type)

| Name | Setting | Feature string |
|---|---|---|
| Alignment (justify / right / centre / left) | `roleStyles.<role>.paragraph.alignment` | `justify` |
| Last line alignment (centre the last line) | `roleStyles.<role>.paragraph.lastLineAlignment` | `last-line(align=center)` |
| Line fill-up (justify every line but the last) | `roleStyles.<role>.paragraph.justifyNonFinalLines` |  |
| Direction (RTL / LTR) | `roleStyles.<role>.paragraph.direction` |  |
| Line spacing mode | `roleStyles.<role>.paragraph.leadingMode` |  |
| Line spacing (pt) | `roleStyles.<role>.paragraph.leadingPt` | `leading(pt=…)` |
| Line spacing (ratio) | `roleStyles.<role>.paragraph.lineSpacingRatio` |  |
| Space before the paragraph | `roleStyles.<role>.paragraph.spaceBeforePt` | `paragraph-space(before=…)` |
| Space after the paragraph (a blank line) | `roleStyles.<role>.paragraph.spaceAfterPt` | `paragraph-space(after=…)` |
| First-line indent | `roleStyles.<role>.paragraph.firstLineIndentPt` | `first-line-indent(pt=…)` |
| Second-line (hanging) indent | `roleStyles.<role>.paragraph.hangingIndentPt` | `hanging-indent(pt=…)` |
| Right indent | `roleStyles.<role>.paragraph.rightIndentPt` |  |
| Left indent | `roleStyles.<role>.paragraph.leftIndentPt` |  |
| Indent mode (none / first line / hanging / chalon) | `roleStyles.<role>.paragraph.indentMode` | `chalon(mode=…)` |
| Chalon (window) indent | `roleStyles.<role>.paragraph.chalonIndentPt` | `chalon(pt=…)` |
| Chalon lines | `roleStyles.<role>.paragraph.chalonLineCount` | `chalon(mode=window, lines=…)` |
| Tab stops | `roleStyles.<role>.paragraph.tabStopsPt` |  |
| Bold opening words | `roleStyles.<role>.paragraph.openingWordsBold` | `opening-words(count=…)` |
| Opening words font | `roleStyles.<role>.paragraph.openingWordsFontFamily` | `opening-words(font=…)` |
| Opening words enlarged | `roleStyles.<role>.paragraph.openingWordsScale` | `opening-words(scale=…)` |
| Word breaking (none / maqaf) | `roleStyles.<role>.paragraph.hyphenation` |  |
| Keep with next paragraph | `roleStyles.<role>.paragraph.keepWithNext` |  |
| Lines kept with next | `roleStyles.<role>.paragraph.keepWithNextLines` |  |
| Keep the paragraph together | `roleStyles.<role>.paragraph.keepLinesTogether` |  |
| Minimum lines after a heading | `roleStyles.<role>.paragraph.minFollowingLines` |  |
| Minimum lines at a page foot (orphans) | `roleStyles.<role>.paragraph.minOrphanLines` |  |
| Minimum lines at a page top (widows) | `roleStyles.<role>.paragraph.minWidowLines` |  |
| Minimum words on a last line | `roleStyles.<role>.paragraph.minFinalLineWords` |  |
| Prevent widows | `roleStyles.<role>.paragraph.preventWidows` |  |
| Prevent orphans | `roleStyles.<role>.paragraph.preventOrphans` |  |
| Start on a new page | `roleStyles.<role>.paragraph.startOnNewPage` |  |

## 10. Text block spacing

| Name | Setting |
|---|---|
| Block top margin | `blockSpacing.marginTopPt` |
| Block bottom margin | `blockSpacing.marginBottomPt` |
| Block right margin | `blockSpacing.marginRightPt` |
| Block left margin | `blockSpacing.marginLeftPt` |
| Space before the block | `blockSpacing.spaceBeforePt` |
| Space after the block | `blockSpacing.spaceAfterPt` |
| Centre the text frame on the page | `blockSpacing.autoCentered` |

## 11. Columns

| Name | Setting | Feature string |
|---|---|---|
| Column count | `columns.columnCount` | `columns(count=…)` |
| Column gap | `columns.columnGapPt` | `columns(gap=…)` |
| Minimum column width | `columns.minColumnWidthPt` |  |
| Balance the columns | `columns.balanceColumns` |  |
| Headings inside the column | `columns.headingsInColumn` | `headings-in-column` |
| Rule between the columns | `columns.columnRule` | `column-rule` |

## 12. Header types, running head, page numbers

| Name | Setting | Feature string |
|---|---|---|
| Running head on | `pageElements.showRunningHeader` | `running-head` |
| Header type: Vilna head (perek, perek number, masechta) | `pageElements.runningHeader.useStructuredVilnaHeader` | `vilna-running-head` |
| Header type: split title head (title over the columns, topic centred) | `pageElements.splitTitleHeader` | `split-title-head` |
| Head size relative to the body | `pageElements.headerScale` | `split-title-head(scale=…)` |
| Header type: book title | `pageElements.runningHeader.showBookTitle` |  |
| Header type: chapter / parsha title | `pageElements.runningHeader.showChapterTitle` |  |
| Page number in the head | `pageElements.runningHeader.showPageNumber` |  |
| Head text, right | `pageElements.runningHeader.rightText` |  |
| Head text, centre (fixed) | `pageElements.runningHeader.centerText` |  |
| Head text, left | `pageElements.runningHeader.leftText` |  |
| Head text on right-hand pages | `pageElements.runningHeader.rightPageText` |  |
| Head text on left-hand pages | `pageElements.runningHeader.leftPageText` |  |
| Head alignment | `pageElements.runningHeader.alignment` |  |
| Head font | `pageElements.runningHeader.fontFamily` | `running-head(font=…)` |
| Head size | `pageElements.runningHeader.fontSizePt` |  |
| Masechta name in the head | `pageElements.runningHeader.masechetName` |  |
| Perek number in the head | `pageElements.runningHeader.perekNumberText` |  |
| Perek name in the head | `pageElements.runningHeader.perekTitleText` |  |
| Vilna head size | `pageElements.runningHeader.vilnaHeaderFontSizePt` |  |
| Per-page head overrides | `pageElements.runningHeaderOverrides` |  |
| Head position | `pageElements.runningHeaderPosition` |  |
| Running head size (page) | `pageElements.runningHeaderFontSizePt` |  |
| Line under the head | `pageElements.showTopHeaderLine` |  |
| Divider rule in the head | `pageElements.showHeaderDividerRule` |  |
| Commentary name labels | `pageElements.showCommentaryLabels` |  |
| Decorative page frame | `pageElements.showDecorativeFrame` |  |
| Catchword at the page foot | `pageElements.catchword` | `catchword` |
| Version of the trained two-column design (bookkeeping) | `pageElements.twoColumnSeferVersion` |  |
| Page numbers on | `pageElements.showFolioNumber` | `folio` |
| Page number style (Hebrew letters / numbers) | `pageElements.pageNumberStyle` | `folio(style=…)` |
| Daf prefix (דף) | `pageElements.showDafPrefix` | `folio(style=daf-amud)` |
| Page number position | `pageElements.folioNumberPosition` | `folio(position=…)` |
| Daf / amud format | `pageElements.folioNumbering.dafFormat` |  |
| First daf | `pageElements.folioNumbering.startDaf` |  |
| First amud | `pageElements.folioNumbering.startAmud` |  |
| Numbering starts after the front matter | `pageElements.folioNumbering.excludeFrontMatter` |  |
| Gershayim in Hebrew numbers | `pageElements.folioNumbering.gershayim` |  |

## 13. Rav-text page (Gemara and commentaries)

| Name | Setting | Feature string |
|---|---|---|
| Gemara font | `ravText.sourceFontFamily` |  |
| Gemara size | `ravText.sourceFontSizePt` |  |
| Gemara line spacing | `ravText.sourceLineSpacingRatio` |  |
| Rashi font | `ravText.rashiFontFamily` |  |
| Rashi size | `ravText.rashiFontSizePt` |  |
| Tosafot font | `ravText.tosafotFontFamily` |  |
| Tosafot size | `ravText.tosafotFontSizePt` |  |
| Commentary line spacing | `ravText.commentaryLineSpacingRatio` |  |
| Commentary to Gemara size ratio | `ravText.commentaryToSourceScaleRatio` |  |
| Gutter between streams | `ravText.gutterWidthPt` |  |
| Rashi column share | `ravText.rashiWidthRatio` |  |
| Tosafot column share | `ravText.tosafotWidthRatio` |  |
| Minimum Gemara width | `ravText.minSourceWidthPt` |  |
| Minimum commentary width | `ravText.minCommentaryWidthPt` |  |
| How the Gemara widens (contour / balanced / fixed) | `ravText.sourceExpansionBehavior` |  |
| Commentary lines above the Gemara (upper collar) | `ravText.upperCollarLines` |  |
| Upper collar inward step | `ravText.upperCollarInwardStepPt` |  |
| Knee mode (auto / manual) | `ravText.kneeMode` |  |
| Knee junction height | `ravText.kneeJunctionPercent` |  |
| Gemara width below the knee | `ravText.lowerSourceWidthPercent` |  |
| Knee step direction | `ravText.kneeStepDirection` |  |
| Knee: mode | `ravText.kneeSettings.mode` |  |
| Knee: upper lines | `ravText.kneeSettings.upperKneeLines` |  |
| Knee: inward step | `ravText.kneeSettings.upperKneeInwardStep` |  |
| Knee: junction | `ravText.kneeSettings.junctionPercent` |  |
| Knee: lower width | `ravText.kneeSettings.lowerWidthPercent` |  |
| Knee: step direction | `ravText.kneeSettings.stepDirection` |  |
| Knee: gutter | `ravText.kneeSettings.gutterWidth` |  |
| Bold dibbur hamatchil | `ravText.dibburHamatchilBold` | `dibbur-bold` |
| Bold dibbur (alias) | `ravText.dibburBold` |  |
| Dibbur size difference | `ravText.dibburHamatchilFontSizeDeltaPt` |  |
| Dibbur scale | `ravText.dibburScalePercent` |  |
| First-word box on | `ravText.openingDecoration.enabled` | `opening-frame` |
| First-word box frame style | `ravText.openingDecoration.styleId` | `opening-frame(style=…)` |
| Words in the box | `ravText.openingDecoration.wordCount` |  |
| Box padding | `ravText.openingDecoration.paddingPt` |  |
| Box width | `ravText.openingDecoration.frameWidthPct` |  |
| Box text (own words) | `ravText.openingDecoration.customWordText` |  |
| Frame thickness | `ravText.openingDecoration.thicknessPt` |  |
| Where: masechta start / every perek | `ravText.openingDecoration.scope` | `opening-frame(scope=…)` |
| Michtav strip | `ravText.michtavEnabled` |  |
| Michtav text | `ravText.michtavText` |  |
| גמ׳ marker between Mishnah and Gemara | `ravText.transitionMarker.enabled` |  |
| Marker text | `ravText.transitionMarker.markerText` |  |
| Only on a verified boundary | `ravText.transitionMarker.requireVerifiedBoundary` |  |
| Flag doubtful boundaries in QA | `ravText.transitionMarker.highlightAmbiguousInQa` |  |
| Marker style (text / boxed) | `ravText.transitionMarker.style` |  |
| Marker size | `ravText.transitionMarker.sizePt` |  |
| Marker position | `ravText.transitionMarker.position` |  |
| Separator between commentaries | `ravText.commentarySeparator.styleId` |  |
| Commentary separator width | `ravText.commentarySeparator.widthRatio` |  |
| Commentary separator thickness | `ravText.commentarySeparator.thicknessPt` |  |
| Separator between paragraphs | `ravText.paragraphSeparator.styleId` |  |
| Paragraph separator width | `ravText.paragraphSeparator.widthRatio` |  |
| Paragraph separator thickness | `ravText.paragraphSeparator.thicknessPt` |  |
| Side columns (Ein Mishpat, Masoret HaShas) | `ravText.marginalColumns` |  |
| Margin commentaries (Ein Mishpat, Torah Or, Gilyon HaShas …) | `ravText.peripheralStreams` |  |
| Keep commentary on its Gemara's page | `ravText.preferSamePageSourceCommentary` |  |
| Continuation marker style | `ravText.continuationMarkerStyle` |  |
| Page planner (measured / legacy) | `ravText.pagePlanner` |  |

## 14. Footnotes

| Name | Setting |
|---|---|
| Footnote font | `footnotes.fontFamily` |
| Footnote size | `footnotes.fontSizePt` |
| Footnote line spacing | `footnotes.lineSpacingPt` |
| Footnote leading | `footnotes.leadingPt` |
| Space between footnotes | `footnotes.paragraphSpacingPt` |
| Footnote indent | `footnotes.indentPt` |
| Placement (page foot / under the text) | `footnotes.placement` |
| Separator rule above the notes | `footnotes.showSeparatorRule` |
| Separator line (alias) | `footnotes.showSeparatorLine` |
| Separator width | `footnotes.separatorWidthRatio` |
| Space above the separator | `footnotes.separatorSpacingAbovePt` |
| Space below the separator | `footnotes.separatorSpacingBelowPt` |
| Justify long footnotes | `footnotes.justifyMultiLineFootnotes` |
| Justify all but the last line | `footnotes.justifyMultiLineNonFinal` |
| A note may continue on the next page | `footnotes.allowMultiPageContinuation` |

## 15. Custom layout (drawn boxes)

| Name | Setting |
|---|---|
| Custom layout design | `pageLayout.customLayout` |
| Custom layout on | `pageLayout.customLayout.enabled` |
| Fallback engine under the boxes | `pageLayout.customLayout.baseLayout` |
| The boxes (role, tier, place, size, shape, rotation, cut-outs) | `pageLayout.customLayout.boxes` |
| Snap grid | `pageLayout.customLayout.gridSizePt` |
| The design it came from | `pageLayout.customLayout.activeTemplateId` |
| Different boxes on a page | `pageLayout.customLayout.pageOverrides` |

## 16. Title page and cover

| Name | Setting |
|---|---|
| Title page on | `titlePage.enabled` |
| Title-page template | `titlePage.templateId` |
| Template details | `titlePage.templateMetadata` |
| Interior title page / wraparound print cover | `titlePage.coverMode` |
| Field text (title, subtitle, author, translator, publisher, volume, year) | `titlePage.<field>.text` |
| Field font | `titlePage.<field>.fontFamily` |
| Field size | `titlePage.<field>.fontSizePt` |
| Field alignment | `titlePage.<field>.alignment` |
| Space above the field | `titlePage.<field>.spaceAbovePt` |
| Space below the field | `titlePage.<field>.spaceBelowPt` |
| Field line height | `titlePage.<field>.lineHeight` |
| Field moved sideways | `titlePage.<field>.xOffsetPt` |
| Field moved up / down | `titlePage.<field>.yOffsetPt` |
| Extra lines | `titlePage.extraLines` |
| Border on | `titlePage.border.enabled` |
| Border style | `titlePage.border.styleId` |
| Border thickness | `titlePage.border.thicknessPt` |
| Border distance from the edge | `titlePage.border.insetMm` |
| Border scale | `titlePage.border.scalePct` |
| Border inner padding | `titlePage.border.paddingMm` |
| Border moved sideways | `titlePage.border.offsetXMm` |
| Border moved up / down | `titlePage.border.offsetYMm` |
| Own border image | `titlePage.customBorderImage` |
| Spine width | `titlePage.wraparoundCover.spineWidthMm` |
| Paper thickness per leaf | `titlePage.wraparoundCover.caliperMm` |
| Board allowance | `titlePage.wraparoundCover.coverBoardMm` |
| Signature size | `titlePage.wraparoundCover.signatureMultiple` |
| Interior pages (for the spine) | `titlePage.wraparoundCover.interiorPageCount` |
| Bleed | `titlePage.wraparoundCover.bleedMm` |
| Back cover text | `titlePage.wraparoundCover.backCoverText` |
| Back cover subtitle | `titlePage.wraparoundCover.backCoverSubtitle` |
| Spine text | `titlePage.wraparoundCover.spineText` |

## 17. Indent types (chalon)

| Name | Id |
|---|---|
| No indent | `none` |
| First line | `first_line` |
| Hanging (from the second line) | `hanging` |
| Chalon: the second line | `chalon_second_line` |
| Chalon: a number of lines | `chalon_window` |
| Chalon: every line after the first | `chalon_all` |

## 18. Alignments and last line

| Name | Id |
|---|---|
| Justified (full line) | `justify` |
| Right | `right` |
| Centre | `center` |
| Left | `left` |
| Centred last line | `last:center` |
| Full last line | `last:justify` |
| Right to left | `rtl` |
| Left to right | `ltr` |
| Automatic direction | `auto` |
| Line spacing: automatic | `leading:auto` |
| Line spacing: fixed | `leading:fixed` |
| Line spacing: proportional | `leading:proportional` |
| No word breaking | `hyphen:none` |
| Break at maqaf | `hyphen:hebrew_maqaf` |
| Standard breaking | `hyphen:standard` |

## 19. Page-number and head positions

| Name | Id |
|---|---|
| Top, outside corner | `top_outside` |
| Top, centre | `top_center` |
| Top, inside | `top_inside` |
| Bottom, centre | `bottom_center` |
| Bottom, outside | `bottom_outside` |
| Hidden | `hidden` |

## 20. Daf / amud numbering

| Name | Id |
|---|---|
| ב. / ב: (dots) | `dots` |
| ב ע״א / ב ע״ב | `amud_hebrew` |
| Hebrew letters (א, ב, ג) | `gematria` |
| Numbers | `numbers` |

## 21. Separators

| Name | Id |
|---|---|
| None | `none` |
| Colon | `colon` |
| Colon and dot | `colon_dot` |
| Thin rule | `thin_rule` |
| Centred diamond | `centered_diamond` |
| Double rule | `double_rule` |
| Scroll divider | `scrolled_divider` |

## 22. Margin commentaries

| Name | Id |
|---|---|
| Ein Mishpat | `ein_mishpat` |
| Ner Mitzvah | `ner_mitzvah` |
| Masoret HaShas | `masoret_hashas` |
| Torah Or | `torah_or` |
| Gilyon HaShas | `gilyon_hashas` |
| Hagahot HaBach | `hagahot_habach` |
| Rabbeinu Chananel | `rabbeinu_chananel` |
| Ran | `ran` |
| Maharsha | `maharsha` |

## 23. Zones of a Gemara page

| Name | Id |
|---|---|
| Upper collar (commentary above the Gemara) | `upper_collar` |
| Beside the Gemara | `flanking_source` |
| Wrap on one side | `single_side_wrap` |
| Stepped knee | `stepped_knee` |
| Commentary split below | `lower_split_commentary` |
| Commentary across the foot | `lower_full_span` |

## 24. Page sizes

| Name | Id |
|---|---|
| Royal sefer | `royal_holy_book` |
| Vilna folio | `vilna_folio` |
| Crown quarto | `crown_quarto` |
| A4 | `a4` |
| B5 | `b5` |
| Pocket | `pocket` |
| A5 | `small_a5` |
| 17 × 24 cm | `regular_17x24` |
| 17 × 25 cm | `wide_17x25` |
| A4 booklet | `booklet_a4` |
| Gemara 24 × 34 cm | `gemara_24x34` |
| 6 × 9 in | `trim_6x9` |
| 7 × 10 in | `trim_7x10` |
| US Letter | `trim_letter` |
| Custom size | `custom` |

## 25. Custom boxes: roles, tiers and shapes

| Name | Id |
|---|---|
| Main text box | `box:main_text` |
| Commentary box | `box:commentary` |
| Head box | `box:header` |
| Footnote box | `box:footnote` |
| Side-note box | `box:side_note` |
| Drush text | `tier:main_drush` |
| Rashi | `tier:rashi` |
| Tosafot | `tier:tosafot` |
| Side gloss | `tier:side_gloss` |
| Bottom note | `tier:bottom_note` |
| Margin citation | `tier:marginal_citation` |
| Foot | `tier:footer` |
| Rectangle | `shape:rectangle` |
| Ellipse | `shape:ellipse` |
| L shape | `shape:l_shape` |
| T shape | `shape:t_shape` |
| Inverted T | `shape:inverted_t` |
| Cross | `shape:cross` |
| Own polygon | `shape:custom` |

## 26. Where a change applies

| Name | Id |
|---|---|
| Every book | `global` |
| This book | `document` |
| One paragraph type | `role` |
| The selection | `local_selection` |
| One paragraph | `local_unit` |
| One word | `local_word` |
| Built-in style | `GLOBAL_STYLE` |
| Book style | `PROJECT_STYLE` |
| Local change | `LOCAL_OVERRIDE` |
| Default layer | `book_default` |
| User preset layer | `user_preset` |
| Project layer | `project` |
| Local layer | `local_override` |

## 27. Yiddish paragraph kinds

| Name | Id |
|---|---|
| Tz'enah Ur'enah | `tzenerene` |
| Chassidic commentary | `chassidic_commentary` |
| Translation | `translation` |
| Biur | `biur` |
| Hebrew source | `hebrew_source` |
| Yiddish text | `yiddish_text` |

## 28. Ornament places

| Name | Id |
|---|---|
| Chapter opening | `chapter_opening` |
| Topic end | `topic_ending` |
| Section start | `section_beginning` |
| Head | `header` |
| Foot | `footer` |

## 29. Units

| Name | Id |
|---|---|
| Points | `pt` |
| Millimetres | `mm` |
| Inches | `in` |

## 30. First-word box frames

| Name | Id | Feature string | What it does |
|---|---|---|---|
| Simple frame | `simple_frame` |  |  |
| Double ornate frame | `double_ornate` |  |  |
| Crown panel | `crown_panel` |  |  |
| Rounded cartouche | `chumash_cartouche` |  |  |
| Patterned frame (ticks) | `patterned_rect` |  |  |
| Stepped frame | `stepped_frame` |  |  |
| Corner ornaments | `corner_ornament` |  |  |
| Swirl scrolls | `swirl_scroll` | `opening-frame(style=swirl_scroll)` | A band of curling scrolls with a row of dots and small diamonds, a flower in each corner. |
| Filigree corners | `filigree_corners` | `opening-frame(style=filigree_corners)` | A double frame with large corners of scrolls, leaves and a heart. |
| Lace band | `lace_band` | `opening-frame(style=lace_band)` | Paired scrolls like lace between two rules. |
| Oval cartouche | `oval_cartouche` | `opening-frame(style=oval_cartouche)` | An oval of beads inside a frame with filigree corners. |
| Curled corners | `scroll_corners` | `opening-frame(style=scroll_corners)` | A thin double frame with a small curl in each corner. |

## 31. Title-page borders

| Name | Id | What it does |
|---|---|---|
| No border | `none` | A clean title page with no frame. |
| Single frame | `single` | One thin rule around the page. |
| Double frame | `double` | Two thin rules — the classic sefer title-page look. |
| Corner flourishes | `corner` | A double frame with a small scroll at each corner. |
| Stepped frame | `stepped` | A classical frame with stepped, notched corners. |
| Patterned band | `patterned` | A band of repeating diamonds along all four sides. |
| Ornate frame | `ornate` | A double frame with corner scrollwork and medallions mid-edge. |
| Chamfered Knot | `chamfer_knot` | Double frame with chamfered corners and classical corner knots. |
| Dark Mosaic | `dark_mosaic` | Traditional filled lozenge and square mosaic border band. |
| Floral Panel | `floral_panel` | Arched corner panels with symmetrical botanical scrollwork. |
| Bevel Molded | `bevel_molded` | Architectural beveled frame with mitered corner joints. |
| Rosette Band | `rosette_band` | Repeating floral rosette medallions between twin rules. |
| Palmette Frieze | `palmette_frieze` | Alternating wave frieze and classical palmette finials. |
| Swirl scrolls | `swirl_scroll` | A band of curling scrolls with a row of dots and small diamonds, a flower in each corner. |
| Filigree corners | `filigree_corners` | A double frame with large corners of scrolls, leaves and a heart. |
| Lace band | `lace_band` | Paired scrolls like lace between two rules. |
| Oval cartouche | `oval_cartouche` | An oval of beads inside a frame with filigree corners. |
| Curled corners | `scroll_corners` | A thin double frame with a small curl in each corner. |
| Floral double frame | `floral_double` | A double frame with repeating leaves in the band and corner scrolls. |
| Wide patterned band | `wide_pattern_band` | A wide band with a woven cross-and-diamond motif and a thin inner rule. |
| Baroque scroll frame | `baroque_scroll` | A thin outline with large corner scrolls and medallions mid-edge. |
| Geometric ring band | `ring_band` | A bold band of repeating rings with a thin inner rule — a bold, modern look. |
| Double frame, corner marks | `double_corner_marks` | A thin double rule with small square marks at the corners and mid-edges. |

## 32. Title-page templates

| Name | Id |
|---|---|
| Ornate floral double-frame | `ornate_floral_double` |
| Wide patterned band | `wide_pattern_band` |
| Baroque scroll frame | `baroque_scroll` |
| Minimal stepped-line frame | `minimal_stepped` |
| Frameless minimal | `frameless_minimal` |
| Bold geometric ring-band (English) | `bold_geometric_ring` |
| Bilingual double-rule with knot corners | `bilingual_knot` |
| Thin double-rule minimal (English) | `thin_double_minimal` |
| Ornament: foot emblem | `orn-tp-foot-emblem` |
| Ornament: top medallion | `orn-tp-top-medallion` |
| Ornament: leaf divider | `orn-tp-leaf-divider` |
| Ornament: ring divider | `orn-tp-ring-divider` |

## 33. Built-in typesetting knowledge

Rules the engines apply by themselves (trained from prints and the user's corrections).

| Name | Id | Feature string | What it does |
|---|---|---|---|
| One amud per page from דף headings | `cap:amud-per-page` |  | Each daf heading starts a new page; ב. / ב: folios. |
| Dynamic knee solver | `cap:knee-solver` |  | The Gemara widens below the commentaries in steps; Rashi inside, Tosafot outside, mirrored per amud. |
| Vilna proportions from the print | `cap:vilna-proportions` | `vilna-proportions` | Measured column shares, sizes and line pitch of the Vilna Shas. |
| Framed first word of a masechta | `cap:opening-frame` | `opening-frame` | The word leaves the running text and sits in a frame at the top of the Gemara column. |
| Best line breaks (whole paragraph) | `cap:knuth-plass` |  | Line breaks chosen for the whole paragraph, not line by line. |
| Line fill-up by word spaces (kashya) or letter stretching | `cap:kashya` | `kashya` | Full lines without hyphens, the classical Hebrew way. |
| Clearance for vowels and cantillation | `cap:teamim` |  | Lines with taamim get room above and below. |
| Mixed Hebrew / Latin lines | `cap:bidi` |  | Each run in its own direction inside an RTL line. |
| Front matter on its own full-width pages | `cap:front-matter` |  | Hakdama / haskamot in one column on their own pages; each haskama fitted to one page. |
| Page numbers start after the front matter | `cap:numbering-after-front` |  |  |
| Topic in the head (parsha / Yom Tov) | `cap:topic-head` |  | The latest parsha or section heading goes in the centre of the head; never the book title twice. |
| A heading never ends a column or page | `cap:heading-never-ends-column` |  | Headings keep with the text after them. |
| Widow and orphan balancing | `cap:widow-orphan` |  | Single lines are moved so no page starts or ends with one; a move is made only if the line fits as it is. |
| Balanced columns | `cap:column-balance` |  | The last page's columns end level. |
| Catchword (the next page's first word) | `cap:catchword` | `catchword` |  |
| Each sefer type keeps only its own rules | `cap:sefer-type-isolation` |  | A Chumash never keeps Gemara rules; a new type starts from a clean design. |
| Recognising the sefer type of a Word file | `cap:import-classifier` |  | Gemara, Chumash, Mishnah, halacha, Siddur, Chassidus, Mussar, Yiddish — and the trained design for it. |
| Word style tags ({9..9}, {2..2}, {key: value}) | `cap:brace-tags` |  | Tagged text in Word is read as headings, commentaries and settings. |
| Paragraph-type detection (dibbur, siman, heading, Rashi …) | `cap:role-detection` |  |  |
| Title page found in the Word file | `cap:title-page-detection` |  |  |
| Hebrew page numbers (gematria, daf and amud) | `cap:hebrew-folios` |  |  |
| Ornament frames drawn as vectors | `cap:ornament-frames` |  | The same drawing in the editor and the PDF. |
| Feature strings | `cap:feature-strings` |  | Every rule as a reusable string; a book's strings are read, added, removed, typed, copied from a sefer type, and saved in templates. |
| Layout in the background (no freezing) | `cap:background-layout` |  |  |
| PDF export (book, range, print-ready) | `cap:export-pdf` |  |  |
| InDesign (IDML) export | `cap:export-idml` |  |  |
| Word export (right-to-left rules) | `cap:export-word` |  |  |
| Project file (.keter) and templates (.keter-template.json) | `cap:keter-file` |  |  |
| Wraparound cover with computed spine | `cap:wraparound` |  |  |
| Checks: overlaps, Shas QA, proofreading, fix list | `cap:qa` |  |  |
| Editing on the page, story editor, search and replace, undo / redo, autosave | `cap:editing` |  |  |
| AI assistant (layout commands in words) | `cap:ai` |  |  |
