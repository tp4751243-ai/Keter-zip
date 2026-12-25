<div align="center">

<img src="build/icon.png" width="96" alt="Tzurat HaDaf logo" />

# צורת הדף · Tzurat HaDaf

**The typesetting studio for sifrei kodesh. If you can use Word, you can typeset a sefer.**

Gemara with Rashi and Tosafot, Shulchan Aruch with its commentaries, Mikraot Gedolot,
one- and two-column sefarim, Yiddish books. Each kind is laid out the way it is printed.

[Run it as a web site](docs/WEB-DEPLOY.md) ·
[What's new](release-notes/) ·
[Every setting, in full](docs/KETER-CAPABILITIES-EN.md) ·
[כל ההגדרות בעברית](docs/KETER-CAPABILITIES-HE.md)

</div>

<p align="center">
  <img src="docs/screenshots/17-shulchan-aruch-page.png" width="23%" alt="A Shulchan Aruch page" />
  <img src="docs/screenshots/25-gemara-page.png" width="23%" alt="A Gemara page" />
  <img src="docs/screenshots/26-chumash-page.png" width="23%" alt="A Chumash page" />
  <img src="docs/screenshots/27-one-column-page.png" width="23%" alt="A one-column sefer" />
</p>

---

## Contents

1. [Install](#1-install)
2. [Quick start: a book in five steps](#2-quick-start-a-book-in-five-steps)
3. [The window](#3-the-window)
4. [Opening a book](#4-opening-a-book)
5. [Book settings](#5-book-settings-הגדרות-הספר)
6. [Title pages and ornaments](#6-title-pages-and-ornaments)
7. [Working on the page](#7-working-on-the-page)
8. [The AI assistant](#8-the-ai-assistant)
9. [Export for print](#9-export-for-print)
10. [The page engines (book types)](#10-the-page-engines-book-types)
11. [Saving, projects and updates](#11-saving-projects-and-updates)
12. [English interface](#12-english-interface)
13. [Keyboard shortcuts](#13-keyboard-shortcuts)
14. [Full feature list](#14-full-feature-list)
15. [For developers](#15-for-developers)

---

## 1. Install

**On the web (the main way from 0.10.96):** open the site, sign up, and the app opens in your browser. Nothing to install. The free version puts a watermark on PDF and Word exports; one credit unlocks one book for good. To run the site yourself (Render, Supabase, Stripe, PayPal, the `/admin` dashboard), follow [docs/WEB-DEPLOY.md](docs/WEB-DEPLOY.md).

**Windows desktop program (older way):** the installer is no longer built on every update. It is built only when the "Build Windows EXE" action is started by hand.

1. Open the [latest release](https://github.com/tp4751243-ai/Keter-zip/releases/latest).
2. Download **`Tzura.Setup.<version>.exe`**.
3. Run it. If Windows SmartScreen says "Windows protected your PC", click **More info → Run anyway**.
4. The program opens by itself when the install finishes. A desktop shortcut and a Start-menu entry are made.

**Checking the download (optional).** Each release has a `SHA512SUMS.txt`. In PowerShell:

```powershell
Get-FileHash .\Tzura.Setup.0.10.95.exe -Algorithm SHA512
```

The hash should match the line for that file in `SHA512SUMS.txt`.

**Requirements:** Windows 10 or 11, 64-bit, and about 500 MB of free space. Layout, saving and export all work offline. Only the online libraries (Sefaria / Otzaria) and the AI assistant need the internet.

**Updates:** the program checks for new versions. You can also check by hand: **עוד → בדיקת עדכונים** (More → Check for updates). An update installs from inside the program and reopens it.

---

## 2. Quick start: a book in five steps

| Step | What to do |
|---|---|
| 1 | On the start screen, type the book's name under **שם הספר / הפרויקט**. |
| 2 | Drag your Word files (`.docx`) onto **בחר או גרור לכאן…**: one file per text, such as the main text, Rashi and Tosafot. |
| 3 | Check the **רמה** (level) next to each file. The program guesses from the file name. |
| 4 | Click **צור את הספר**, check the import summary, then click **המשך ועמד את הספר**. |
| 5 | The book is laid out and **הגדרות הספר** (book settings) opens. Change what you want, click **סיום**, then **ייצוא לדפוס** for the PDF. |

You don't have to change any setting. The defaults already match the book type.

---

## 3. The window

<img src="docs/screenshots/17-shulchan-aruch-page-window.png" alt="The main window" />

**Top bar, right to left (in Hebrew):**

| Item | What it does |
|---|---|
| Logo | The program. |
| **פתיחת ספר · עיצוב הספר · ייצוא לדפוס** | The three stages of work: open a book, design it, export it. The current stage is highlighted. |
| Book name ▾ | The open book. Click the name to rename it. The dot shows whether everything is saved. |
| Book type (e.g. **שולחן ערוך** 🔒) | The page engine this book uses. It is locked to the type the book was made with. |
| 📖 / ⚙ / ✏️ / ⧉ | Views: book preview, design (settings on the page), text editing, and the spread / layout tools. |
| ↶ ↷ | Undo / redo. |
| 💾 | Save (Ctrl+S). |
| **דף א׳ · 1/6** | The current page and the page count. Click to go to a page. |
| ⬇ | Export. |
| **עוד** | More: close without saving, check for updates, the AI assistant, new document, how to use, night mode, English, AI keys. |

**The style bar (second row)** acts on the selected paragraph:

- **סוג פסקה**: its type, such as main text, commentary, heading or siman.
- **שורות − 0 +**: one line more or fewer for the paragraph (also Alt+↑ / Alt+↓).
- **ערוך טקסט במקום**: edit the text in place.
- The font, size, line spacing, bold, alignment, and the full style settings (⚙).

**The bottom bar:**

- **עמוד / שוליים**: show the page edge or the margin guides.
- The selection tool.
- Zoom: −, the percentage (click it for 100%), +.
- **התאם עמוד**: fit the whole page. **לרוחב**: fit the width.
- **מסך מלא**: full screen.
- **הוראת מעבר**: a transition marker.

**The round button at the bottom** opens the AI assistant.

---

## 4. Opening a book

### 4.1 Welcome

<img src="docs/screenshots/01-welcome.png" width="70%" alt="Welcome window" />

The guide shows on the first run. Open it again any time from **עוד → איך משתמשים?**.

### 4.2 The new-book screen

<img src="docs/screenshots/02-new-book.png" alt="New book" />

| Field | Meaning |
|---|---|
| **שם הספר / הפרויקט** | The name. It goes on the title page and in the running head. |
| **גודל הספר** | A4, A3, A5, B5 or **בחירה אישית** (your own size). If you skip it, the book gets the size usual for its type. |
| **סוג הספר ומתכונת העימוד** | By default **התוכנה תבחר…**: the program picks the book type from the files. **שינוי** lets you pick it yourself. |
| **קובצי הספר (.docx)** | Drop one file or many. |
| **ייבוא ספר מספריא או מאוצריא** | Get a book from an online library (section 4.4). |
| **החלף / פתח פרויקט** · **שמור קובץ פרויקט** · **המשך לפרויקט האחרון** | Open a saved `.keter` project, save the open one, or go back to the last book. |

### 4.3 Files and their levels

<img src="docs/screenshots/03-files-and-levels.png" alt="Files and levels" />

Each file gets a name and a **רמה** (level):

| Level | Hebrew label | For example |
|---|---|---|
| The main text | **מקור עליון** | Gemara, Chumash, Shulchan Aruch |
| Main commentary, beside the text | **פירוש ראשי — לצד הטקסט** | Rashi, Magen Avraham |
| Second commentary, on the other side | **פירוש שני — בצד השני** | Tosafot, Taz, Shach |
| Small commentary, in the margin | **פירוש קטן — בשוליים** | Ein Mishpat, Be'er HaGolah, Biur HaGra |
| Footnotes | **הערות שוליים** | |

The program reads the level from the file name (Rashi, Tosafot, Taz, Shach, Be'er HaGolah, Gra and more). A file whose name says nothing takes the next free level. Under each file you see what was found: words, chapters, dapim, dibur-hamatchil entries, pesukim and notes. **+ מפרש** adds another commentary.

**מצא וקשר אוטומטית דיבורי המתחיל** links each commentary to its place in the main text by its dibur hamatchil.

<img src="docs/screenshots/04-import-review.png" alt="Import summary" />

**סקירת הייבוא** (the import summary) counts everything that came in before the layout.

<img src="docs/screenshots/04b-commentary-link-review.png" alt="Link review" />

**Links the program wasn't sure of are never applied silently.** Each one is listed with its score. For each, you can:

- **אישור**: approve the link.
- **הקצה למקור אחר**: point it at a different place.
- **ויתור**: drop it.

You can also approve them all at once with **אישור כל ההצעות שלא הוכרעו**.

**From Word:**

- Paragraph styles, bold and italics, footnotes, nikud and teamim are kept.
- Extra spaces are removed.
- Text that was **formatted by hand** (no Word style, for example centred bold lines) is found after import. The program asks whether to make a style for it and whether those lines are headings.

### 4.4 Sefaria and Otzaria

<img src="docs/screenshots/05-online-library.png" alt="Online libraries" />

1. Open **ייבוא ספר מספריא או מאוצריא**.
2. Choose **ספריא** (Sefaria) or **אוצריא** (Otzaria).
3. Type a name, then click **חיפוש**.
4. Click **הוסף** next to a result. The book is downloaded and added as a Word file, with its chapters as headings.

Short segments (such as a commentary's comments) are joined into paragraphs, as in print. When a site limits requests, the program waits and tries again.

---

## 5. Book settings (הגדרות הספר)

<img src="docs/screenshots/06-settings-hub.png" alt="Book settings" />

This screen opens after the layout, and any time from **עיצוב הספר**.

- Every change shows on the book at once and is saved with it.
- **חיפוש בכל ההגדרות (Ctrl+K)** finds any setting by name.
- **סיום** goes back to the page.

### 5.1 Document and page (מסמך ועמוד)

<img src="docs/screenshots/07-settings-page.png" alt="Document and page" />

| Setting | Options |
|---|---|
| **גודל הדף** | A4, A3, A5, B5, or width × height in mm. Portrait or landscape. |
| **עמודים מנוגדים** | Facing pages (right and left, as in a book). The inner margin is the gutter. |
| **שוליים** | Top, bottom, inner (gutter) and outer, in mm. **כל השוליים שווים** sets one value for all four. |
| **טורים** | 1, 2 or 3 columns, and the space between them. |
| **ערכת צבעים** | Colours for the paper, headings and ornaments together: classic black on white, burgundy, antique gold, olive, brown, royal blue, parchment and more. The text stays black. |
| **רקע העמוד** | No background, cream, ivory, parchment, light grey, or any colour. |

### 5.2 Styles (סגנונות)

<img src="docs/screenshots/08-settings-styles.png" alt="Styles" />

**Every kind of paragraph has a style.** The list on the left shows them all, such as the main text, commentaries, headings and siman titles, each with its font and size. Click one to set:

- the font, weight (regular / bold / italic) and size;
- line spacing, letter spacing and colour;
- direction (right to left or left to right).

**שמירת הסגנונות לקובץ / ייבוא סגנונות מפרויקט אחר…** saves the styles to a file or brings them from another project.

**Your own styles** are listed under **הסגנונות שיצרתם**:

- Right-click a paragraph on the page → **סגנון חדש מהפסקה הזו…** (section 7.3).
- A change to a style changes every paragraph that has it.
- You can delete a style or take it off a paragraph.

### 5.3 Paragraphs and breaks (פסקאות ושבירות)

<img src="docs/screenshots/09-settings-paragraphs.png" alt="Paragraphs" />

Choose the style at the top (**עורכים את הסגנון**). Everything here applies to all its paragraphs.

- **יישור**: justified, right, centre or left. **השורה האחרונה**: how the last line sits (right, centre, or filling the line). **לא להשאיר מילה בודדת**: no single word alone on the last line.
- **כניסה וחלון**: no indent, a first-line indent, or a **חלון**, where the first words stand out and the next lines indent under them. **מילות פתיחה מודגשות**: bold opening words.
- **רווח לפני ואחרי הפסקה**, and whether each paragraph of the style starts a new page.
- **אותיות ושורות**:
  - letter stretching to fill the line, as in old prints;
  - headings inside the column (not across the page);
  - a strict ban on widows and orphans.
- **מתקדם: רווח בין מילים**: word spacing.

### 5.4 Notes and references (הערות ומראי מקומות)

<img src="docs/screenshots/10-settings-notes.png" alt="Notes" />

| Setting | Options |
|---|---|
| **פריסת ההערות** | One column, two columns, or a **run-on paragraph** where the notes follow each other. |
| **סימן ההערה** | 1, 2, 3 · א, ב, ג · \*, \*\*, \*\*\* |
| **סוגריים סביב הסימן** | None · (א) · [א] |
| **המספור מתחיל מחדש** | Never (continuous) · every page · every chapter |
| **הגהות בתוך הטקסט** | As in the file · [ ] · ( ) · { } |
| **שטח מרבי להערות** | 20% · 25% · 33% · 50% of the page |
| **המפרשים** | For each commentary, its mark (automatic, (א), [א], {א}, א), or the letter alone). Also the space between commentaries side by side and one above the other. |
| **העיטור בין הטקסט להערות** | None, a rule, a double rule, a rule with a diamond, three diamonds, or an ornamented rule. Words can go in its middle. |

### 5.5 Heads and numbering (כותרות ומספור)

<img src="docs/screenshots/11-settings-heads-numbers.png" alt="Heads and numbering" />

- **עיטורים לכותרות**: an ornament with every heading of a kind (section 6.2).
- **מספרי העמודים**:
  - on or off;
  - Hebrew letters (א, ב, י״א) or numbers;
  - where: top or bottom, outside, centre or inside, or hidden;
  - geresh and gershayim, and "דף" before the number;
  - the first number;
  - **the catchword** (the next page's first word at the foot).
- **הכותרת הרצה**:
  - a head on every page: the book name, the chapter / parsha, the name split with the topic in the middle, or a Vilna-style head;
  - joined or split right and left;
  - font, size, distance from the text (or drag it on the page), and fixed text in the middle.
- **כותרת רצה מתוך הכותרות**: what shows on the right page and on the left page (fixed, chapter, siman…).
- **כותרות צד**: chosen headings set in the outer margin beside their paragraph (one-column books).

### 5.6 Title page and ornaments (שער ועיטורים)

See [section 6](#6-title-pages-and-ornaments).

### 5.7 Contents and templates (תוכן עניינים ותבניות)

<img src="docs/screenshots/13-settings-toc-templates.png" alt="Contents" />

- **תוכן עניינים בספר**: turn it on to add a contents page after the title page. It is updated with every change. Then set:
  - which heading levels go in (book name, chapter, siman, heading, subheading, mishnah heading, se'if), and at what level;
  - leaders (dots) and how page numbers are written;
  - one or two columns, and its place in the book;
  - size (small, regular, large) and line spacing;
  - **two even columns** (a two-column contents ends level);
  - bold level-1 entries;
  - PDF bookmarks, and links from each line to its page in the PDF.
- **מפתחות**: indexes made at the end of the book (sources, names, subjects).
- **תבניות**: save the whole design (size, margins, styles, heads) as a template to use on the next book.

---

## 6. Title pages and ornaments

### 6.1 Title pages

<img src="docs/screenshots/15-title-page-gallery.png" width="80%" alt="Title page designs" />

**שער ועיטורים → עמוד שער** holds over 140 designed title pages in groups: sefer title pages (black, white and grey), designed title pages, Gemara title pages and frames.

1. Click a design. It fills the whole first page of the book.
2. The title, author and details go into the design's own places.
3. On the page, **drag** any text to move it. **Double-click** it to edit its words.
4. **עריכת עמוד השער** opens the title-page editor for sizes and bold. **בלי עמוד שער** removes it.

<img src="docs/screenshots/16-title-page-on-canvas.png" alt="Title page on the page" />

### 6.2 The ornament library (ספריית עיטורים)

<img src="docs/screenshots/14-ornament-library.png" width="80%" alt="Ornament library" />

The ornaments are drawings, in groups:

- **פתיחות וכותרות**: openings and headings, such as the crown banner, the siman scroll and the thin flourish bar.
- **מפרידים**: dividers, such as the diamond, leaves, rings, curl and pearl, and knot and curl.
- **סיומים**: endings, such as the closing finial.
- **בין הטקסט להערות**: the separator above the notes.

1. Click an ornament.
2. Under **איפה?**, choose the heading kind: every chapter, heading, subheading or siman.
3. Click where it goes: **מעל** (above), **מתחת** (below), **משני הצדדים** (both sides) or **בסוף כל פרק** (at the end of each chapter).

Ornaments in the book are marked **בשימוש**. Each one is then listed under **עיטורים לכותרות**, where you can change:

- its height and its distance from the heading;
- its colour (automatic from the colour scheme, or your own).

The layout makes room for each ornament, so it never sits on text.

---

## 7. Working on the page

### 7.1 Typing in the page

<img src="docs/screenshots/18-typing-in-the-page.png" alt="Typing in the page" />

**Double-click any text** to type right there, inside its text box. No second box opens.

- **Enter** splits a paragraph. **Backspace** at the start of a paragraph joins it to the one before, with its notes.
- **✓** (or clicking outside) keeps the change. **✕** or **Esc** cancels it.
- The book is laid out again around the change.

### 7.2 Right-click menu

<img src="docs/screenshots/19-right-click-menu.png" alt="Right-click menu" />

Right-click a paragraph for:

- **עריכת גופן וגודל הטקסט**: font and size of the text.
- **יישור, רווחים וחלון**: alignment, spacing and the window indent.
- **כל הגדרות העיצוב**: all design settings.
- **ביצועי תצוגה**: fast or full-quality display.
- **עורך סיפור (Story Editor)**: the whole text as plain text, for long edits.
- **שיוך סגנון פסקה / שיוך סגנון תו**: assign a paragraph or character style.
- **סגנון חדש מהפסקה הזו…**: a new style from this paragraph.
- Your own styles, and **הסרת הסגנון מהפסקה** (remove the style from the paragraph).
- **העתק טקסט** (copy text) and **מחק יחידה** (delete).

### 7.3 A new style from a paragraph

<img src="docs/screenshots/20-new-style.png" alt="New style" />

1. Give the style a name.
2. Choose **סגנון פסקה** (paragraph style) or **סגנון תו** (character style).
3. Set the font, size, bold and italics.
4. Click **צור והחל על הפסקה** (create and apply to the paragraph).

To put the style on more paragraphs, right-click each one and pick the style.

### 7.4 The More menu (עוד)

<img src="docs/screenshots/21-more-menu.png" alt="More menu" />

**סגירת הספר בלי לשמור** · **בדיקת עדכונים** · **עוזר AI** · **מסמך חדש** · **איך משתמשים?** · **מצב לילה** · **English** · **מפתחות AI**

### 7.5 Other tools on the page

- **Line tool**: Alt+↑ / Alt+↓ (or **שורות − +**) gives a paragraph one line less or more, to fix a page by hand.
- **Moving text boxes**: drag a text box on the page. You choose whether the move applies to this page only or to all pages.
- **Margin guides** (**שוליים**) and the **page edge** (**עמוד**).
- **Story editor**: Ctrl+Tab switches between the page and the plain text.
- **Night mode** for the program's window. The book itself stays white.

---

## 8. The AI assistant

<img src="docs/screenshots/22-ai-assistant.png" alt="AI assistant" />

Click the round button at the bottom of the window, or **עוד → עוזר AI**. Write in Hebrew what to change, for example "הגדל את הגופן ל־15" (make the font 15), "תקן את כל השורות הבודדות" (fix all the lone lines) or "יצא כ־PDF" (export as PDF). You can also click one of the suggestions.

- **מפתחות AI** (under **עוד**): enter your own API key for the provider you use. Keys stay on your computer.
- The assistant can also build **indexes** (sources, names, subjects) from the book.

---

## 9. Export for print

<img src="docs/screenshots/23-export.png" alt="Export" />

**ייצוא לדפוס** opens the export screen.

1. **בדיקות לפני הדפסה** (checks before printing): overlapping text, lone lines, the notes area and missing fonts. Anything that must be fixed is listed with a link to its page.
2. **שם הקובץ**: the file name.
3. Choose the format:
   - **קובץ PDF לדפוס**: the final file, with searchable and copyable text. Fonts are embedded. Hebrew in a Latin-only font is printed in a similar Hebrew font, and you are told what was substituted.
   - **קובץ Word**: a `.docx` to keep editing in Word, right to left.
   - **קובץ פרויקט של צורת הדף**: a `.keter` project, a full save for later work.
4. Click **ייצוא PDF…**.

---

## 10. The page engines (book types)

The book type is chosen from the files, or by you under **שינוי**. It is then locked for that book.

| Type | How the page is laid out | Example |
|---|---|---|
| **ש״ס וילנא** (Gemara) | The Gemara in the middle in a centred block. Rashi on the inner side, Tosafot on the outer. They wrap around the Gemara and take the full width below it (the "knee"). One amud per page from the daf headings, an opening-word box, and side apparatus (Ein Mishpat, Mesoret HaShas). | ![](docs/screenshots/25-gemara-page.png) |
| **שולחן ערוך** | The Mechaber and Rema in the centre. Magen Avraham and Taz on its two sides, Be'er HaGolah in the outer margin, and more commentaries across the foot. When Be'er HaGolah ends, the main text widens under it. The Be'er HaGolah title sits on the first line. There is also a Mishnah Berurah layout. | ![](docs/screenshots/17-shulchan-aruch-page.png) |
| **מקראות גדולות** (Chumash) | Pesukim with teamim, Onkelos beside them, and Rashi and the other mefarshim below. When Onkelos ends, the pesukim widen to the full page. | ![](docs/screenshots/26-chumash-page.png) |
| **ספר בטור אחד** | Running text with chapter titles, side headings, footnotes and full-width justification. | ![](docs/screenshots/27-one-column-page.png) |
| **ספר בשני טורים** | Two columns that end level on every page, with notes in one column, two columns or run-on. No empty space in the middle of the book. | |
| **משנה** | Mishnah with Bartenura and other commentaries. | |
| **ספר יידיש** | Yiddish paragraph kinds and spelling, right to left. | |
| **עימוד חופשי** | Custom layout: draw text boxes and choose what flows into each. | |

---

## 11. Saving, projects and updates

- **Ctrl+S** saves the book as a **`.keter`** project file. It keeps the text, the links between texts, notes, all settings and the title page. **Ctrl+Shift+S** saves as a new file.
- **Autosave** keeps your work. If the program closed unexpectedly, the start screen offers to restore it.
- **Recent books** are listed on the start screen.
- **Version copies**: earlier versions of a book are kept, except for very large books, so saving stays fast.
- If a save fails (for example, a locked file or a full disk), a clear message says why. Nothing is lost.

---

## 12. English interface

<img src="docs/screenshots/24c-english-editor.png" alt="English interface" />

**עוד → English** switches the whole interface to English, left to right. **More → עברית** switches back. The book's text and layout don't change.

---

## 13. Keyboard shortcuts

| Keys | Action |
|---|---|
| Ctrl+S | Save |
| Ctrl+Shift+S | Save as |
| Ctrl+O | Open a project |
| Ctrl+N | New book |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Ctrl+K | Search all settings / commands |
| Ctrl+Tab | Switch between the page and the story editor |
| Double-click | Type in the page |
| Esc | Cancel editing, close a window |
| Alt+↑ / Alt+↓ | One line fewer / more for the selected paragraph |
| PageUp / PageDown | Previous / next page |
| V / T | Selection tool / text tool (custom layout) |
| Ctrl + mouse wheel | Zoom |

---

## 14. Full feature list

Every setting with its options and explanation is in **[docs/KETER-CAPABILITIES-EN.md](docs/KETER-CAPABILITIES-EN.md)** (Hebrew: **[docs/KETER-CAPABILITIES-HE.md](docs/KETER-CAPABILITIES-HE.md)**). In short:

**Import**
- Several Word files per book, each with a name and a level (main text, three commentary levels, notes).
- The level read from the file name.
- Dibur-hamatchil linking, with a review of uncertain links.
- Word styles, bold and italics, footnotes, nikud and teamim kept. Extra spaces removed.
- Hand-formatted text found and offered as styles and headings.
- Brace tags in Word for marking texts (`{9..9}`, `{2..2}`, `{3..3}`, `{key: value}`).
- Sefaria and Otzaria libraries, with short segments joined into paragraphs.

**Page engines**
- Vilna Gemara, Shulchan Aruch (classic and Mishnah Berurah), Mikraot Gedolot, Mishnah, one column, two columns, Yiddish, and custom layout.
- Knees under ending commentaries, level columns, full pages without enlarging letters.
- The layout runs in the background, so the window never freezes. Edge cases (empty book, giant word, giant note, tiny page) are tested in every layout.

**Typography**
- Knuth-Plass line breaking and letter stretching.
- Widow and orphan control, and no single word on a last line.
- Teamim clearance, a first-line indent or "window", and bold opening words.
- Styles for every paragraph kind, plus your own paragraph and character styles.
- Colour schemes and page backgrounds.

**Notes**
- One column, two columns or run-on.
- Marks, brackets and restart rules.
- Each commentary's own mark, and the space between commentaries.
- The separator ornament with words.

**Book parts**
- Running heads (book, chapter, parsha, Vilna style) and page numbers (Hebrew letters or numbers, daf / amud).
- The catchword, side headings, and a table of contents (levels, columns, balance, size, PDF bookmarks and links).
- Indexes, front matter (hakdama, haskamos) and the back credits page.

**Design**
- Over 140 title-page designs with draggable, editable text.
- The ornament library, heading ornaments and opening-word frames.
- Design templates for the next book.

**Editing**
- Typing in the page and a right-click menu.
- The story editor and the line tool.
- Moving text boxes on one page or all pages.
- Undo and redo.

**Export**
- PDF (searchable text, embedded fonts, checks before printing).
- Word `.docx` (right to left) and the `.keter` project.

**Program**
- Hebrew and English interfaces, night mode, autosave and recovery.
- In-app updates and the AI assistant (your own keys, Hebrew commands, indexes).

---

## 15. For developers

The program is React + TypeScript (Vite) in an Electron shell.

```bash
npm install
```

```bash
npm run desktop:dev
```

```bash
npx tsc --noEmit -p .
```

```bash
npx vite build
```

- `src/engine/`: the page engines and import/export (`shulchan-aruch.ts`, `mikraot-gedolot.ts`, `prose-columns.ts`, `pagination-engine.ts`, `docx-importer.ts`, `pdf-exporter.ts`…).
- `src/components/`: the interface. `src/i18n/strings.ts` holds the English strings.
- `scripts/training/`: the layout tests (`npx tsx scripts/training/<name>.ts`). For example, `shulchan-aruch-test.ts`, `edge-freeze-test.ts` and `v94-notes-test.ts`.
- `release-notes/<version>.md`: notes shown in the update window (Hebrew, then English).
- Windows releases are built by GitHub Actions when `package.json`'s version changes.

The screenshots in this README were taken from the program itself, with public texts: Shulchan Aruch, Magen Avraham, Taz and Be'er HaGolah from Sefaria, and the Gemara, Chumash and Mesillat Yesharim samples in this repository.
