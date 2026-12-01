<div dir="rtl">

# כתר — כל היכולות, ההגדרות והתכונות

הרשימה המלאה של מה שהתוכנה יודעת: 555 פריטים ב-33 חלקים. נכתבה אוטומטית מהקוד (src/engine/capability-catalog.ts); בדיקה במערכת נכשלת אם יש בקוד הגדרה שאין לה שם כאן. לכל פריט: שמו, המקום שלו בהגדרות (או הערך), ומחרוזת התכונה שמפעילה אותו — כדי לאמן את התוכנה הלאה במילים האלה.

## תוכן

1. סוגי ספרים (מסך הפתיחה) (10)
2. משפחות כללים לפי סוג ספר (7)
3. עיצובים מאומנים (תבניות) (27)
4. מנועי עימוד (7)
5. סוגי פסקאות (תפקידי תוכן) (33)
6. מחרוזות תכונה (לשימוש בכל ספר) (32)
7. עמוד ושוליים (28)
8. אותיות (לכל סוג פסקה) (23)
9. פסקה (לכל סוג פסקה) (31)
10. ריווח גוש הטקסט (7)
11. טורים (6)
12. סוגי כותרות, כותרת רצה, מספרי עמודים (37)
13. עמוד רב-טקסט (גמרא ומפרשים) (60)
14. הערות שוליים (15)
15. פריסה מותאמת (תיבות מצוירות) (7)
16. עמוד שער וכריכה (32)
17. סוגי הזחה (חלון) (6)
18. יישורים ושורה אחרונה (15)
19. מיקומי מספר העמוד והכותרת (6)
20. מספור דף ועמוד (4)
21. מפרידים (7)
22. מפרשי שוליים (9)
23. אזורים בדף גמרא (6)
24. גדלי דף (15)
25. תיבות מותאמות: תפקידים, שכבות וצורות (19)
26. היכן שינוי חל (13)
27. סוגי פסקאות ביידיש (6)
28. מקומות לעיטור (5)
29. יחידות מידה (3)
30. מסגרות לתיבת המילה הראשונה (12)
31. מסגרות לעמוד השער (23)
32. תבניות עמוד שער (12)
33. ידע עימוד מובנה (32)

## 1. סוגי ספרים (מסך הפתיחה)

עשרת סוגי הספרים שמוצעים בפתיחת ספר ובהחלפת מתכונת.

| שם | מזהה | מה זה עושה |
|---|---|---|
| גמרא — ש״ס וילנא | `start:shas` | גמרא במרכז, רש״י ותוספות מסביב, דף ועמוד |
| חומש — מקראות גדולות | `start:chumash` | פסוק ותרגום בראש, רש״י ומפרשים מתחת |
| משניות | `start:mishnayos` | משנה בראש, ברטנורא מתחתיה |
| שולחן ערוך | `start:halacha` | המחבר במרכז, רמ״א והמפרשים מסביב |
| ספר קלאסי | `start:classic` | טקסט רץ בטור אחד, הערות שוליים בתחתית |
| מקור עליון + מפרשים | `start:source_top_commentary_bottom` | רמב״ם / משנה ברורה עם קו מפריד |
| שני טורים מאוזנים | `start:two_column` | ספרי חסידות ומוסר בשני טורים |
| טקסט רץ · טור יחיד | `start:single_column` | ספרי מוסר, הלכה, דרוש ושו״ת |
| סידור | `start:siddur` | תפילה בטור יחיד |
| פריסה מותאמת אישית | `start:custom_layout` | תיבות טקסט שאתם מציירים |

## 2. משפחות כללים לפי סוג ספר

לכל ספר סוג אחד; הוא מפעיל את כללי הסוג ומכבה את כללי שאר הסוגים (מחרוזת: sefer-type(…)).

| שם | מזהה | מחרוזת תכונה |
|---|---|---|
| גמרא (דף ועמוד) | `sefer-type:talmud` | `sefer-type(talmud)` |
| חומש / מקראות גדולות | `sefer-type:chumash` | `sefer-type(chumash)` |
| משניות | `sefer-type:mishnah` | `sefer-type(mishnah)` |
| הלכה | `sefer-type:halacha` | `sefer-type(halacha)` |
| סידור / מחזור | `sefer-type:siddur` | `sefer-type(siddur)` |
| יידיש | `sefer-type:yiddish` | `sefer-type(yiddish)` |
| ספר בטור אחד | `sefer-type:prose` | `sefer-type(prose)` |

## 3. עיצובים מאומנים (תבניות)

כל עיצוב מוכן, עם מחרוזות התכונה שהוא בנוי מהן.

| שם | מזהה | מה זה עושה |
|---|---|---|
| ש״ס וילנא — דף | `recipe:talmud-bavli` | דף ש״ס וילנא הקלאסי: משנה בכותרת ממוסגרת בראש הטור המרכזי, גמרא באות גדולה במרכז עם הברך המדורגת, רש״י בצד הפנימי ותוספות בצד החיצוני, עין משפט נר מצווה, מסורת הש״ס ותורה אור ברצועה מתחת לברך, מפרשים נוספים (רבנו חננאל, ר״ן) בשוליים החיצוניים, וגליון הש״ס והגהות הב״ח כהערות שוליים. בדף א׳ (2א): רש״י מימין ותוספות משמאל; בדף ב׳ (2ב) הפוך. — מחרוזות: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya |
| מקראות גדולות | `recipe:mikraot-gedolot` | חומש עם הפסוק באות גדולה בראש העמוד, תרגום אונקלוס מתחתיו, והמפרשים (רש״י, רמב״ן, אבן עזרא, ספורנו ועוד) בטורים מתחת — עד שש שכבות מפרשים מסביב לפסוק. — מחרוזות: justify, center-title, second-line-indent, kashya |
| שולחן ערוך | `recipe:shulchan-aruch` | דף שולחן ערוך: דברי המחבר (סימן / סעיף) באות גדולה בטור המרכזי, מוקף במפרשים באות קטנה בטורים מסביב — מגן אברהם וביאור הגר״א בצד אחד, משנה ברורה וביאור הלכה בצד השני, באר היטב, שערי תשובה וציונים ומקורות למטה — לכל טור מפרשים כותרת רצה משלו בראש. — מחרוזות: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), center-title |
| חומש עם ראשונים | `recipe:chumash-rishonim` | דף חומש: הפסוק באות גדולה בראש העמוד, רש״י ורמב״ן בשני טורים מתחתיו, אבן עזרא וספורנו ברצועה התחתונה. — מחרוזות: justify, center-title |
| שו״ת | `recipe:responsa` | דף שו״ת: טור יחיד רץ לשאלה ולתשובה, בראשו כותרת הסימן, עם רצועת הערות שוליים למקורות ולהפניות. — מחרוזות: first-line-indent(pt=12), justify, kashya, center-title |
| דרוש חסידי | `recipe:chassidic-drush` | ספר חסידות (קדושת לוי, נועם אלימלך, מאור עינים …) בשני טורים מיושרים: גוף הטקסט בכתב רש״י, כל מאמר פותח במילים מודגשות באותיות מרובעות, ללא הזחה, כותרות פרשה ומאמר ממורכזות בתוך הטור, מספור דפים באותיות. — מחרוזות: no-indent, justify, kashya, center-title, folio(style=hebrew), body-font(family=Noto Rashi Hebrew, size=13), leading(pt=16.5), opening-words(count=1, scale=1.12, font=Frank Ruhl Libre), paragraph-space(before=0, after=16.5), chalon(pt=18, mode=second-line), last-line(align=center), heading-style(role=heading, font=Frank Ruhl Libre, bold=true, size=17.6, color=#1E1B18), heading-style(role=heading, align=center, before=8, after=4), columns(count=2, gap=22.68), headings-in-column, catchword, split-title-head(scale=1.6), running-head(font=Frank Ruhl Libre), design-version(two-column-sefer=4) |
| ספר יידיש | `recipe:yiddish-sefer` | דף ספר יידיש: מקור עברי בטור הימני, טקסט יידיש (צאינה וראינה, תרגום או ביאור) בטור השמאלי, עם רצועת הערות שוליים למטה. — מחרוזות: heading-style(role=chapter, size=17, align=center, before=12, after=8), justify(role=main_source), no-indent(role=main_source), justify(role=primary_comment) |
| מהדורת מכון מודרנית | `recipe:machon-edition` | מהדורת מכון מודרנית: טור יחיד נקי עם כותרת רצה, הזחות שורה ראשונה, ורצועת הערות שוליים. ברירת המחדל הניטרלית כשאין התאמה לתבנית היסטורית. — מחרוזות: no-indent, justify, tracking(em=0.02), center-title |
| סידור | `recipe:siddur` | דף סידור: טור יחיד של תפילה, כותרת רצה ממורכזת (לדוגמה ״מנחה לשבת״) בראש כל עמוד, מספרי דפים בפינות העליונות החיצוניות, כותרות פרקים ממורכזות בתוך הטקסט, והערות קטנות (הערות הלכתיות / הערות מקור) בשוליים החיצוניים. נוסחאות שונות (אשכנז / ספרד / עדות המזרח / ארי / תימן) חולקות את אותה גיאומטריה — ההבדל בין הנוסחאות הוא בסדר התוכן ובכוונות, לא בעימוד — ולכן תבנית אחת משרתת את כולן. — מחרוזות: no-indent, justify, kashya, center-title |
| ש״ס עוז והדר | `recipe:shas-oz-vehadar` | דף ש״ס וילנא עם טקסט מתוקן, מפרשים מורחבים בשוליים החיצוניים, רצועת מראי מקומות והערות נוסחאות. — מחרוזות: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya, folio(style=daf-amud) |
| ש״ס ארטסקרול — שוטנשטיין | `recipe:shas-artscroll` | דף וילנא מנוקד ומפוסק, כותרות רש״י מודגשות, פורמט גדול (9x12 אינץ׳). עמוד הביאור האנגלי ממול אינו מעוצב כאן — התבנית מתארת את העמוד העברי בלבד. — מחרוזות: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya, folio(style=daf-amud) |
| ש״ס שטיינזלץ | `recipe:shas-steinzaltz` | דף וילנא מנוקד ומפוסק לכל אורכו, עם הערות הסבר ברצועת השוליים. — מחרוזות: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya, folio(style=daf-amud) |
| תלמוד ירושלמי | `recipe:yerushalmi` | דף ירושלמי: ארבעה עמודי משנה בדף אחד (א/ב/ג/ד) — שני טורים בכל צד; ציטוט לפי מסכת / פרק / הלכה; פני משה מסביב, קרבן העדה ורי״דב״ז כמפרשים נוספים. — מחרוזות: justify, center-title, second-line-indent, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold, kashya, folio(style=hebrew) |
| משנה עם ברטנורא | `recipe:mishnah-classic` | משנה באות גדולה בראש הדף ובמרכזו, ברטנורא מתחתיה באות קטנה, ותוספות יום טוב כמפרש נוסף. — מחרוזות: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold(on=false), center-title, folio(style=hebrew) |
| משנה קהתי | `recipe:mishnah-kehati` | משנה אחת עם הביאור בעברית מודרנית מתחתיה כיחידה אחת, הקדמת מסכת והקדמה קצרה לפני כל משנה; גם ברטנורא מודפס. — מחרוזות: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold(on=false), center-title, folio(style=hebrew) |
| משנה תורה — רמב״ם | `recipe:mishneh-torah` | משנה תורה: הרמב״ם בעמוד המרכזי, הגהות הראב״ד משולבות בטקסט, כסף משנה ומגיד משנה כמפרשים צדדיים, לחם משנה והגהות מיימוניות ברצועה התחתונה. — מחרוזות: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold(on=false), center-title, folio(style=hebrew) |
| משנה ברורה | `recipe:mishnah-berurah` | שולחן ערוך עם הרמ״א בראש העמוד, ומתחתיהם משנה ברורה, ביאור הלכה ושער הציון — ובנוסף באר היטב ושערי תשובה; שישה טקסטים, עם סימני סעיף קטן ממוספרים. — מחרוזות: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold, center-title, folio(style=hebrew) |
| ערוך השולחן | `recipe:aruch-hashulchan` | טור רץ אחד לפי סימני הטור והשולחן ערוך, עם מקורות מצוטטים מהגמרא ומהרמב״ם בתוך הטקסט; אין מפרשים מסביב. — מחרוזות: first-line-indent(pt=12), justify, kashya, center-title, folio(style=hebrew) |
| ארבעה טורים | `recipe:tur` | טקסט הטור במרכז, בית יוסף ברצועה התחתונה, והב״ח עם דרישה ופרישה כמפרשים צדדיים. — מחרוזות: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), center-title, folio(style=hebrew) |
| קיצור שולחן ערוך | `recipe:kitzur-shulchan-aruch` | טור יחיד, סימן וסעיף ממוספרים, פסקאות מעשיות קצרות. — מחרוזות: first-line-indent(pt=12), justify, kashya, center-title, folio(style=hebrew) |
| חומש עם תרגום ורש״י | `recipe:chumash` | פסוק באות גדולה בראש העמוד, תרגום אונקלוס לצידו או מתחתיו, ורש״י בטור מתחת. — מחרוזות: justify, center-title, second-line-indent, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), kashya, folio(style=hebrew) |
| נביאים וכתובים עם מפרשים | `recipe:tanach-commentary` | פסוק בראש העמוד, מצודת דוד / מצודת ציון ורד״ק בשני טורים מתחת, ומלבי״ם ברצועה. — מחרוזות: justify, center-title, second-line-indent, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), kashya, folio(style=hebrew) |
| מדרש רבה / תנחומא | `recipe:midrash` | פסוק פתיחה מודגש בראש כל יחידה, ומתחתיו דרשה בטור יחיד; ״דבר אחר״ ו״ר׳ ... אמר״ ככותרות, וכותרות פרשה ממורכזות. — מחרוזות: no-indent, justify, kashya, center-title, folio(style=hebrew) |
| עין יעקב | `recipe:ein-yaakov` | קטעי אגדה מהתלמוד בטור יחיד, עם באור מתחת לכל קטע וכותרות לכל סוגיה. — מחרוזות: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), center-title, folio(style=hebrew) |
| ספר מוסר | `recipe:mussar` | פרוזה שיטתית בטור יחיד, כותרות פרקים ושערים ממורכזות, לרוב מנוקדת. — מחרוזות: first-line-indent(pt=12), justify, kashya, center-title, folio(style=hebrew) |
| תניא — ליקוטי אמרים | `recipe:tanya` | חמישים ושלושה פרקים של פרוזה צפופה בטור יחיד, כותרות פרקים ממורכזות, ורצועת הערות למקורות. — מחרוזות: first-line-indent(pt=12), justify, kashya, center-title, folio(style=hebrew) |
| מחזור | `recipe:machzor` | מחזור לראש השנה ויום כיפור: פורמט גדול מספר תפילה יומיומי, פיוטים בסגנון מובלט עם פזמונים ממורכזים, סליחות ונעילה כחלקים נפרדים. — מחרוזות: no-indent, justify, kashya, center-title, folio(style=numbers, position=top_outside) |

## 4. מנועי עימוד

איך הדף נבנה (מחרוזת: engine(…)).

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| צורת הדף של וילנא (רב-טקסט עם ברכיים) | `rav_text` | `engine(rav_text)` | גמרא באמצע, רש״י בפנים ותוספות בחוץ, ברכיים מדורגות, עמוד אחד בכל דף, מראה לפי עמוד. |
| מקראות גדולות | `mikraot_gedolot` | `engine(mikraot_gedolot)` | פסוק ואונקלוס למעלה, רצועות מפרשים עם כותרת מתחת. |
| מקור עליון + מפרשים | `source_top_commentary_bottom` | `engine(source_top_commentary_bottom)` | מקור למעלה, מפרש מתחת לקו מפריד (משנה ברורה, רמב״ם). |
| שני טורים מאוזנים | `two_column` | `engine(two_column)` | שני טורים, כותרות בתוך הטור או על פני הטורים, הקדמות בעמודים ברוחב מלא. |
| טקסט רץ בטור אחד | `single_column` | `engine(single_column)` | טור מיושר אחד והערות בתחתית. |
| ספר יידיש (טורים מקבילים) | `yiddish_sefer` | `engine(yiddish_sefer)` | מקור עברי מול תרגום ופירוש ביידיש. |
| תיבות מותאמות | `custom_layout` | `engine(custom_layout)` | תיבות שהמשתמש מצייר; הטקסט זורם מתיבה לתיבה. |

## 5. סוגי פסקאות (תפקידי תוכן)

מה כל פסקה היא; כל סגנון, כלל ומנוע פועלים לפי התפקיד.

| שם | מזהה |
|---|---|
| ספר | `book` |
| כותרת ראשית | `main_title` |
| כותרת משנה | `subtitle` |
| הקדמה | `introduction` |
| כותרת פרק / פרשה | `chapter` |
| סימן | `siman` |
| סעיף | `seif` |
| כותרת | `heading` |
| כותרת משנית | `subheading` |
| טקסט ראשי (גמרא / מקור / גוף הספר) | `main_source` |
| פסוק | `verse` |
| פסקה רגילה | `regular_paragraph` |
| פסקה מודגשת | `bold_special` |
| מפרש ראשון (רש״י) | `primary_comment` |
| מפרש שני (תוספות) | `secondary_comment` |
| מפרשים נוספים (שוליים) | `tertiary_comment` |
| דיבור המתחיל | `dibbur_hamatchil` |
| הערת שוליים | `footnote` |
| הערת צד | `side_note` |
| מראה מקום | `cross_reference` |
| עיטור | `ornament` |
| סימן המשך | `continuation` |
| רכיב עמוד (כותרת / מספר) | `page_element` |
| טבלה | `table` |
| תמונה | `image` |
| תרשים | `chart` |
| כיתוב | `caption` |
| פריט ברשימה | `list_item` |
| כותרת רצה (סגנון) | `header_running` |
| מספר עמוד (סגנון) | `folio_number` |
| הלכה (סגנון) | `halakha` |
| ציטוט (סגנון) | `quote` |
| גוף הטקסט (סגנון) | `body` |

## 6. מחרוזות תכונה (לשימוש בכל ספר)

כל כלל כמחרוזת קצרה; סוגי הספרים המאומנים הם רשימות שלהן.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| גופן וגודל | `feature:body-font` | `body-font(family=…, size=…, role=main_source)` | הגופן והגודל של סגנון (גוף הטקסט כברירת מחדל). |
| ריווח שורות | `feature:leading` | `leading(pt=16.5, role=main_source)` | המרחק בין שורה לשורה בנקודות. |
| יישור במרווחי מילים (כשיא) | `feature:kashya` | `kashya(ratio=1.15)` | שורה מלאה מושגת בהרחבת הרווחים בין המילים — הספר הקלאסי. |
| ריווח אותיות | `feature:tracking` | `tracking(em=0.02)` | ריווח קבוע בין האותיות — מהדורה מודרנית. |
| יישור לשני הצדדים | `feature:justify` | `justify(role=main_source)` | בלוק מלא — השורות מגיעות לשני השוליים. |
| בלוק אחיד | `feature:solid-block` | `solid-block(role=main_source)` | בלוק מיושר אחד בלי הזחה, שורה אחרונה לימין (גוף הגמרא בווילנא). |
| ללא הזחה | `feature:no-indent` | `no-indent(role=main_source)` | אין הזחה בשורה הראשונה ולא בשורות שאחריה. |
| הזחת שורה ראשונה | `feature:first-line-indent` | `first-line-indent(pt=12, role=main_source)` | השורה הראשונה של כל פסקה פנימה (שו״ת, מוסר). |
| הזחה מהשורה השנייה | `feature:hanging-indent` | `hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment)` | כל השורות אחרי הראשונה פנימה (המפרשים; פסוק במקראות גדולות). |
| הזחת שורה שנייה (12pt) | `feature:second-line-indent` | `second-line-indent(role=main_source)` | כלל הטיפוגרפיה הקבוע: הזחה תלויה של 12 נקודות. |
| חלון | `feature:chalon` | `chalon(pt=18, mode=second-line, lines=2, role=main_source)` | השורה השנייה של הפסקה (או מספר שורות, או כולן) מוזחת פנימה. |
| מילות פתיחה | `feature:opening-words` | `opening-words(count=1, scale=…, font=…, role=main_source)` | המילים הראשונות של כל פסקה מודגשות, ואפשר גם גדולות יותר ובגופן אחר. |
| רווח בין פסקאות | `feature:paragraph-space` | `paragraph-space(before=…, after=…, role=main_source)` | רווח לפני ואחרי כל פסקה בנקודות (שורה ריקה = מרחק שורה). |
| שורה אחרונה | `feature:last-line` | `last-line(align=center, role=main_source)` | יישור השורה האחרונה הקצרה של פסקה (ממורכזת תחת הפסקה). |
| כותרת ממורכזת | `feature:center-title` | `center-title(role=chapter)` | כותרת הפרק / הפרשה באמצע. |
| סגנון כותרת | `feature:heading-style` | `heading-style(role=heading, font=…, size=…, bold=…, color=…, align=…, before=…, after=…)` | גופן, גודל, הדגשה, צבע, יישור ורווחים של כותרת. |
| טורים | `feature:columns` | `columns(count=2, gap=…)` | מספר הטורים והמרווח ביניהם. |
| כותרות בתוך הטור | `feature:headings-in-column` | `headings-in-column(on=true)` | כותרת פרשה / סימן יושבת בתוך הטור והטקסט ממשיך, לא על פני שני הטורים. |
| קו בין הטורים | `feature:column-rule` | `column-rule(on=true)` | קו דק בין שני הטורים. |
| כותרת עליונה | `feature:running-head` | `running-head(on=true, font=…)` | שורת כותרת בראש כל עמוד, ואפשר בגופן משלה. |
| שם הספר מחולק מעל הטורים | `feature:split-title-head` | `split-title-head(scale=1.3)` | חצי שם הספר מעל כל טור, הנושא (פרשה / יום טוב) באמצע, מספר הדף בפינה. |
| מילת קישור (השומר) | `feature:catchword` | `catchword(on=true)` | המילה הראשונה של העמוד הבא בתחתית העמוד, כבדפוסים הישנים. |
| כותרת וילנא | `feature:vilna-running-head` | `vilna-running-head` | שם הפרק, מספר הפרק ושם המסכת בראש הדף, הדף בפינה החיצונית. |
| מספרי עמודים | `feature:folio` | `folio(style=hebrew, position=…)` | אותיות (א, ב…), דף ועמוד (ב. / ב:) או ספרות; ומיקום. |
| דיבור המתחיל מודגש | `feature:dibbur-bold` | `dibbur-bold(on=true)` | מילות הדיבור המתחיל במפרשים מודגשות. |
| פרופורציות וילנא | `feature:vilna-proportions` | `vilna-proportions` | גודלי הגמרא והמפרשים וריווח השורות כפי שנמדדו בש״ס וילנא, לפי רוחב הדף. |
| מפרש בכתב של מפרש אחר | `feature:commentary-script-like` | `commentary-script-like(role=secondary_comment, like=primary_comment)` | תוספות באותיות רש״י כמו רש״י (בש״ס וילנא). |
| מסגרת למילה הפותחת | `feature:opening-frame` | `opening-frame(scope=masechet_start, style=…)` | המילה הראשונה בתחילת המסכת בתוך מסגרת מעוטרת (בלי רצועת המכתב). |
| גודל הדף | `feature:page-size` | `page-size(width=…, height=…)` | רוחב וגובה הדף במילימטרים. |
| שוליים | `feature:margins` | `margins(top=…, bottom=…, inside=…, outside=…)` | השוליים העליונים, התחתונים, הפנימיים והחיצוניים במילימטרים. |
| מנוע עימוד | `feature:engine` | `engine(name=single_column)` | איזה מנוע מסדר את הדף: גמרא עם ברכיים, מקראות גדולות, טור אחד, שני טורים… |
| סוג ספר | `feature:sefer-type` | `sefer-type(type=prose)` | כללי הסוג: בגמרא — כותרת וילנא, דף ועמוד, מסגרת פתיחה, גמ׳, עין משפט; בספר בטור אחד — מילת פתיחה מודגשת. |

## 7. עמוד ושוליים

| שם | הגדרה | מחרוזת תכונה |
|---|---|---|
| מנוע העימוד | `pageLayout.layoutType` | `engine(…)` |
| מנוע העימוד (ספר) | `layoutType` |  |
| סוג הספר | `pageLayout.seferType` | `sefer-type(…)` |
| גודל דף מוכן | `pageLayout.pageSizePreset` |  |
| כיוון הדף | `pageLayout.orientation` |  |
| רוחב הדף | `pageLayout.pageWidthPt` | `page-size(width=…)` |
| גובה הדף | `pageLayout.pageHeightPt` | `page-size(height=…)` |
| שוליים עליונים | `pageLayout.marginTopPt` | `margins(top=…)` |
| שוליים תחתונים | `pageLayout.marginBottomPt` | `margins(bottom=…)` |
| שוליים פנימיים | `pageLayout.marginInsidePt` | `margins(inside=…)` |
| שוליים חיצוניים | `pageLayout.marginOutsidePt` | `margins(outside=…)` |
| שוליים במראה (עמוד ימני / שמאלי) | `pageLayout.mirrorMargins` |  |
| רוחב הדף (גאומטריה) | `pageLayout.geometry.pageWidth` |  |
| גובה הדף (גאומטריה) | `pageLayout.geometry.pageHeight` |  |
| שוליים עליונים (גאומטריה) | `pageLayout.geometry.marginTop` |  |
| שוליים תחתונים (גאומטריה) | `pageLayout.geometry.marginBottom` |  |
| שוליים פנימיים (גאומטריה) | `pageLayout.geometry.marginInside` |  |
| שוליים חיצוניים (גאומטריה) | `pageLayout.geometry.marginOutside` |  |
| עמוד שמאלי | `pageLayout.geometry.isVerso` |  |
| מספר טורים | `pageLayout.columnCount` | `columns(count=…)` |
| מרווח בין טורים | `pageLayout.columnGutterPt` | `columns(gap=…)` |
| גובה רצועת הכותרת | `pageLayout.headerBandHeightPt` |  |
| גובה רצועת התחתית | `pageLayout.footerBandHeightPt` |  |
| מיקום מספר העמוד | `pageLayout.pageNumberPosition` |  |
| הצג כותרת עליונה | `pageLayout.showRunningHeader` |  |
| הצג כותרת תחתונה | `pageLayout.showRunningFooter` |  |
| גודל הכותרת העליונה | `pageLayout.runningHeaderFontSizePt` |  |
| שכבות טקסט (רוחב, גודל וצד לכל זרם) | `pageLayout.tiers` |  |

## 8. אותיות (לכל סוג פסקה)

| שם | הגדרה | מחרוזת תכונה |
|---|---|---|
| גופן | `roleStyles.<role>.character.fontFamily` | `body-font(family=…)` |
| גודל אות | `roleStyles.<role>.character.fontSizePt` | `body-font(size=…)` |
| עובי אות | `roleStyles.<role>.character.fontWeight` |  |
| סגנון אות (רגיל / נטוי) | `roleStyles.<role>.character.fontStyle` |  |
| מודגש | `roleStyles.<role>.character.isBold` |  |
| נטוי | `roleStyles.<role>.character.isItalic` |  |
| קו תחתון | `roleStyles.<role>.character.isUnderline` |  |
| צבע טקסט | `roleStyles.<role>.character.textColor` |  |
| ריווח אותיות | `roleStyles.<role>.character.trackingEm` | `tracking(em=…)` |
| ריווח מילים / מילוי שורה ברווחים (כשיא) | `roleStyles.<role>.character.wordSpacingRatio` | `kashya(ratio=…)` |
| רוחב אותיות | `roleStyles.<role>.character.horizontalScalePercent` |  |
| הזזת קו בסיס | `roleStyles.<role>.character.baselineShiftPt` |  |
| כתב עילי / תחתי | `roleStyles.<role>.character.scriptPosition` |  |
| קירוב זוגות אותיות | `roleStyles.<role>.character.openTypeFeatures.kerning` |  |
| צירופי אותיות | `roleStyles.<role>.character.openTypeFeatures.ligatures` |  |
| צורות חלופיות לפי הקשר | `roleStyles.<role>.character.openTypeFeatures.contextualAlternates` |  |
| מיקום ניקוד וטעמים | `roleStyles.<role>.character.openTypeFeatures.markPositioning` |  |
| סימנים זה על זה | `roleStyles.<role>.character.openTypeFeatures.markToMark` |  |
| מצב טיפוגרפיה עברית | `roleStyles.<role>.character.openTypeFeatures.hebrewTypographyMode` |  |
| שם הסגנון (אנגלית) | `roleStyles.<role>.displayNameEn` |  |
| שם הסגנון (עברית) | `roleStyles.<role>.displayNameHe` |  |
| סוג הפסקה של הסגנון | `roleStyles.<role>.role` |  |
| עובי שנקבע לפי סוג הספר | `roleStyles.<role>.seferTypeWeight` |  |

## 9. פסקה (לכל סוג פסקה)

| שם | הגדרה | מחרוזת תכונה |
|---|---|---|
| יישור (מלא / ימין / מרכז / שמאל) | `roleStyles.<role>.paragraph.alignment` | `justify` |
| יישור שורה אחרונה (מרכוז שורה אחרונה) | `roleStyles.<role>.paragraph.lastLineAlignment` | `last-line(align=center)` |
| מילוי שורות (יישור כל שורה מלבד האחרונה) | `roleStyles.<role>.paragraph.justifyNonFinalLines` |  |
| כיוון (ימין לשמאל / שמאל לימין) | `roleStyles.<role>.paragraph.direction` |  |
| סוג ריווח שורות | `roleStyles.<role>.paragraph.leadingMode` |  |
| ריווח שורות (נק׳) | `roleStyles.<role>.paragraph.leadingPt` | `leading(pt=…)` |
| ריווח שורות (יחס) | `roleStyles.<role>.paragraph.lineSpacingRatio` |  |
| רווח לפני פסקה | `roleStyles.<role>.paragraph.spaceBeforePt` | `paragraph-space(before=…)` |
| רווח אחרי פסקה (שורה ריקה) | `roleStyles.<role>.paragraph.spaceAfterPt` | `paragraph-space(after=…)` |
| הזחת שורה ראשונה | `roleStyles.<role>.paragraph.firstLineIndentPt` | `first-line-indent(pt=…)` |
| הזחה תלויה (מהשורה השנייה) | `roleStyles.<role>.paragraph.hangingIndentPt` | `hanging-indent(pt=…)` |
| הזחה מימין | `roleStyles.<role>.paragraph.rightIndentPt` |  |
| הזחה משמאל | `roleStyles.<role>.paragraph.leftIndentPt` |  |
| סוג הזחה (ללא / שורה ראשונה / תלויה / חלון) | `roleStyles.<role>.paragraph.indentMode` | `chalon(mode=…)` |
| הזחת חלון | `roleStyles.<role>.paragraph.chalonIndentPt` | `chalon(pt=…)` |
| מספר שורות בחלון | `roleStyles.<role>.paragraph.chalonLineCount` | `chalon(mode=window, lines=…)` |
| עצירות טאב | `roleStyles.<role>.paragraph.tabStopsPt` |  |
| מילות פתיחה מודגשות | `roleStyles.<role>.paragraph.openingWordsBold` | `opening-words(count=…)` |
| גופן מילות הפתיחה | `roleStyles.<role>.paragraph.openingWordsFontFamily` | `opening-words(font=…)` |
| הגדלת מילות הפתיחה | `roleStyles.<role>.paragraph.openingWordsScale` | `opening-words(scale=…)` |
| שבירת מילים (ללא / מקף) | `roleStyles.<role>.paragraph.hyphenation` |  |
| שמור עם הפסקה הבאה | `roleStyles.<role>.paragraph.keepWithNext` |  |
| שורות שנשמרות עם הבאה | `roleStyles.<role>.paragraph.keepWithNextLines` |  |
| שמור את הפסקה יחד | `roleStyles.<role>.paragraph.keepLinesTogether` |  |
| מינימום שורות אחרי כותרת | `roleStyles.<role>.paragraph.minFollowingLines` |  |
| מינימום שורות בתחתית עמוד (יתומות) | `roleStyles.<role>.paragraph.minOrphanLines` |  |
| מינימום שורות בראש עמוד (אלמנות) | `roleStyles.<role>.paragraph.minWidowLines` |  |
| מינימום מילים בשורה אחרונה | `roleStyles.<role>.paragraph.minFinalLineWords` |  |
| מנע שורות אלמנות | `roleStyles.<role>.paragraph.preventWidows` |  |
| מנע שורות יתומות | `roleStyles.<role>.paragraph.preventOrphans` |  |
| התחל בעמוד חדש | `roleStyles.<role>.paragraph.startOnNewPage` |  |

## 10. ריווח גוש הטקסט

| שם | הגדרה |
|---|---|
| שוליים עליונים לגוש | `blockSpacing.marginTopPt` |
| שוליים תחתונים לגוש | `blockSpacing.marginBottomPt` |
| שוליים ימניים לגוש | `blockSpacing.marginRightPt` |
| שוליים שמאליים לגוש | `blockSpacing.marginLeftPt` |
| רווח לפני הגוש | `blockSpacing.spaceBeforePt` |
| רווח אחרי הגוש | `blockSpacing.spaceAfterPt` |
| מרכוז מסגרת הטקסט בעמוד | `blockSpacing.autoCentered` |

## 11. טורים

| שם | הגדרה | מחרוזת תכונה |
|---|---|---|
| מספר טורים | `columns.columnCount` | `columns(count=…)` |
| מרווח בין טורים | `columns.columnGapPt` | `columns(gap=…)` |
| רוחב טור מינימלי | `columns.minColumnWidthPt` |  |
| איזון גובה הטורים | `columns.balanceColumns` |  |
| כותרות בתוך הטור | `columns.headingsInColumn` | `headings-in-column` |
| קו בין הטורים | `columns.columnRule` | `column-rule` |

## 12. סוגי כותרות, כותרת רצה, מספרי עמודים

| שם | הגדרה | מחרוזת תכונה |
|---|---|---|
| כותרת עליונה פעילה | `pageElements.showRunningHeader` | `running-head` |
| סוג כותרת: כותרת וילנא (פרק, מספר פרק, מסכת) | `pageElements.runningHeader.useStructuredVilnaHeader` | `vilna-running-head` |
| סוג כותרת: שם הספר מחולק מעל הטורים, הנושא באמצע | `pageElements.splitTitleHeader` | `split-title-head` |
| גודל הכותרת ביחס לגוף | `pageElements.headerScale` | `split-title-head(scale=…)` |
| סוג כותרת: שם הספר | `pageElements.runningHeader.showBookTitle` |  |
| סוג כותרת: שם הפרק / הפרשה | `pageElements.runningHeader.showChapterTitle` |  |
| מספר עמוד בכותרת | `pageElements.runningHeader.showPageNumber` |  |
| טקסט כותרת מימין | `pageElements.runningHeader.rightText` |  |
| טקסט כותרת באמצע (קבוע) | `pageElements.runningHeader.centerText` |  |
| טקסט כותרת משמאל | `pageElements.runningHeader.leftText` |  |
| טקסט כותרת בעמוד ימני | `pageElements.runningHeader.rightPageText` |  |
| טקסט כותרת בעמוד שמאלי | `pageElements.runningHeader.leftPageText` |  |
| יישור הכותרת | `pageElements.runningHeader.alignment` |  |
| גופן הכותרת | `pageElements.runningHeader.fontFamily` | `running-head(font=…)` |
| גודל הכותרת | `pageElements.runningHeader.fontSizePt` |  |
| שם המסכת בכותרת | `pageElements.runningHeader.masechetName` |  |
| מספר הפרק בכותרת | `pageElements.runningHeader.perekNumberText` |  |
| שם הפרק בכותרת | `pageElements.runningHeader.perekTitleText` |  |
| גודל כותרת וילנא | `pageElements.runningHeader.vilnaHeaderFontSizePt` |  |
| כותרת שונה לעמוד מסוים | `pageElements.runningHeaderOverrides` |  |
| מיקום הכותרת | `pageElements.runningHeaderPosition` |  |
| גודל הכותרת הרצה (עמוד) | `pageElements.runningHeaderFontSizePt` |  |
| קו מתחת לכותרת | `pageElements.showTopHeaderLine` |  |
| קו מפריד בכותרת | `pageElements.showHeaderDividerRule` |  |
| שמות המפרשים מעל הטורים | `pageElements.showCommentaryLabels` |  |
| מסגרת עיטור לעמוד | `pageElements.showDecorativeFrame` |  |
| מילת קישור (השומר) בתחתית | `pageElements.catchword` | `catchword` |
| גרסת העיצוב הדו-טורי המאומן (פנימי) | `pageElements.twoColumnSeferVersion` |  |
| מספרי עמודים פעילים | `pageElements.showFolioNumber` | `folio` |
| סוג מספור (אותיות / ספרות) | `pageElements.pageNumberStyle` | `folio(style=…)` |
| קידומת "דף" | `pageElements.showDafPrefix` | `folio(style=daf-amud)` |
| מיקום מספר העמוד | `pageElements.folioNumberPosition` | `folio(position=…)` |
| תבנית דף ועמוד | `pageElements.folioNumbering.dafFormat` |  |
| הדף הראשון | `pageElements.folioNumbering.startDaf` |  |
| העמוד הראשון (א / ב) | `pageElements.folioNumbering.startAmud` |  |
| המספור מתחיל אחרי ההקדמות | `pageElements.folioNumbering.excludeFrontMatter` |  |
| גרשיים במספרים עבריים | `pageElements.folioNumbering.gershayim` |  |

## 13. עמוד רב-טקסט (גמרא ומפרשים)

| שם | הגדרה | מחרוזת תכונה |
|---|---|---|
| גופן הגמרא | `ravText.sourceFontFamily` |  |
| גודל הגמרא | `ravText.sourceFontSizePt` |  |
| ריווח שורות הגמרא | `ravText.sourceLineSpacingRatio` |  |
| גופן רש״י | `ravText.rashiFontFamily` |  |
| גודל רש״י | `ravText.rashiFontSizePt` |  |
| גופן תוספות | `ravText.tosafotFontFamily` |  |
| גודל תוספות | `ravText.tosafotFontSizePt` |  |
| ריווח שורות המפרשים | `ravText.commentaryLineSpacingRatio` |  |
| יחס גודל מפרשים לגמרא | `ravText.commentaryToSourceScaleRatio` |  |
| מרווח בין הזרמים | `ravText.gutterWidthPt` |  |
| חלק טור רש״י | `ravText.rashiWidthRatio` |  |
| חלק טור תוספות | `ravText.tosafotWidthRatio` |  |
| רוחב מינימלי לגמרא | `ravText.minSourceWidthPt` |  |
| רוחב מינימלי למפרש | `ravText.minCommentaryWidthPt` |  |
| איך הגמרא מתרחבת (קו מתאר / מאוזן / קבוע) | `ravText.sourceExpansionBehavior` |  |
| שורות מפרש מעל הגמרא (צווארון עליון) | `ravText.upperCollarLines` |  |
| צעד פנימה בצווארון | `ravText.upperCollarInwardStepPt` |  |
| מצב ברך (אוטומטי / ידני) | `ravText.kneeMode` |  |
| גובה מפגש הברך | `ravText.kneeJunctionPercent` |  |
| רוחב הגמרא מתחת לברך | `ravText.lowerSourceWidthPercent` |  |
| כיוון מדרגת הברך | `ravText.kneeStepDirection` |  |
| ברך: מצב | `ravText.kneeSettings.mode` |  |
| ברך: שורות עליונות | `ravText.kneeSettings.upperKneeLines` |  |
| ברך: צעד פנימה | `ravText.kneeSettings.upperKneeInwardStep` |  |
| ברך: נקודת מפגש | `ravText.kneeSettings.junctionPercent` |  |
| ברך: רוחב תחתון | `ravText.kneeSettings.lowerWidthPercent` |  |
| ברך: כיוון מדרגה | `ravText.kneeSettings.stepDirection` |  |
| ברך: מרווח | `ravText.kneeSettings.gutterWidth` |  |
| דיבור המתחיל מודגש | `ravText.dibburHamatchilBold` | `dibbur-bold` |
| דיבור מודגש (כינוי) | `ravText.dibburBold` |  |
| הפרש גודל הדיבור | `ravText.dibburHamatchilFontSizeDeltaPt` |  |
| קנה מידה לדיבור | `ravText.dibburScalePercent` |  |
| תיבת מילה ראשונה פעילה | `ravText.openingDecoration.enabled` | `opening-frame` |
| סגנון מסגרת המילה הראשונה | `ravText.openingDecoration.styleId` | `opening-frame(style=…)` |
| מילים בתיבה | `ravText.openingDecoration.wordCount` |  |
| ריפוד התיבה | `ravText.openingDecoration.paddingPt` |  |
| רוחב התיבה | `ravText.openingDecoration.frameWidthPct` |  |
| טקסט התיבה (מילים משלך) | `ravText.openingDecoration.customWordText` |  |
| עובי המסגרת | `ravText.openingDecoration.thicknessPt` |  |
| מתי: תחילת מסכת / כל פרק | `ravText.openingDecoration.scope` | `opening-frame(scope=…)` |
| רצועת מכתב | `ravText.michtavEnabled` |  |
| טקסט המכתב | `ravText.michtavText` |  |
| סימן גמ׳ בין משנה לגמרא | `ravText.transitionMarker.enabled` |  |
| טקסט הסימן | `ravText.transitionMarker.markerText` |  |
| רק בגבול מאומת | `ravText.transitionMarker.requireVerifiedBoundary` |  |
| סימון גבולות מסופקים בבדיקה | `ravText.transitionMarker.highlightAmbiguousInQa` |  |
| סגנון הסימן (טקסט / במסגרת) | `ravText.transitionMarker.style` |  |
| גודל הסימן | `ravText.transitionMarker.sizePt` |  |
| מיקום הסימן | `ravText.transitionMarker.position` |  |
| מפריד בין מפרשים | `ravText.commentarySeparator.styleId` |  |
| רוחב המפריד | `ravText.commentarySeparator.widthRatio` |  |
| עובי המפריד | `ravText.commentarySeparator.thicknessPt` |  |
| מפריד בין פסקאות | `ravText.paragraphSeparator.styleId` |  |
| רוחב מפריד הפסקאות | `ravText.paragraphSeparator.widthRatio` |  |
| עובי מפריד הפסקאות | `ravText.paragraphSeparator.thicknessPt` |  |
| טורי צד (עין משפט, מסורת הש״ס) | `ravText.marginalColumns` |  |
| מפרשי שוליים (עין משפט, תורה אור, גליון הש״ס …) | `ravText.peripheralStreams` |  |
| מפרש באותו עמוד כמו הגמרא שלו | `ravText.preferSamePageSourceCommentary` |  |
| סגנון סימן ההמשך | `ravText.continuationMarkerStyle` |  |
| מתכנן העמוד (מדוד / ישן) | `ravText.pagePlanner` |  |

## 14. הערות שוליים

| שם | הגדרה |
|---|---|
| גופן ההערות | `footnotes.fontFamily` |
| גודל ההערות | `footnotes.fontSizePt` |
| ריווח שורות ההערות | `footnotes.lineSpacingPt` |
| מרחק שורות ההערות | `footnotes.leadingPt` |
| רווח בין הערות | `footnotes.paragraphSpacingPt` |
| הזחת ההערות | `footnotes.indentPt` |
| מיקום (תחתית העמוד / מתחת לטקסט) | `footnotes.placement` |
| קו מפריד מעל ההערות | `footnotes.showSeparatorRule` |
| קו מפריד (כינוי) | `footnotes.showSeparatorLine` |
| רוחב הקו המפריד | `footnotes.separatorWidthRatio` |
| רווח מעל הקו | `footnotes.separatorSpacingAbovePt` |
| רווח מתחת לקו | `footnotes.separatorSpacingBelowPt` |
| יישור הערות ארוכות | `footnotes.justifyMultiLineFootnotes` |
| יישור כל שורה מלבד האחרונה | `footnotes.justifyMultiLineNonFinal` |
| הערה יכולה להמשיך בעמוד הבא | `footnotes.allowMultiPageContinuation` |

## 15. פריסה מותאמת (תיבות מצוירות)

| שם | הגדרה |
|---|---|
| עיצוב פריסה מותאמת | `pageLayout.customLayout` |
| פריסה מותאמת פעילה | `pageLayout.customLayout.enabled` |
| מנוע גיבוי מתחת לתיבות | `pageLayout.customLayout.baseLayout` |
| התיבות (תפקיד, שכבה, מיקום, גודל, צורה, סיבוב, חורים) | `pageLayout.customLayout.boxes` |
| רשת הצמדה | `pageLayout.customLayout.gridSizePt` |
| העיצוב שממנו נוצרה | `pageLayout.customLayout.activeTemplateId` |
| תיבות שונות לעמוד מסוים | `pageLayout.customLayout.pageOverrides` |

## 16. עמוד שער וכריכה

| שם | הגדרה |
|---|---|
| עמוד שער פעיל | `titlePage.enabled` |
| תבנית עמוד שער | `titlePage.templateId` |
| פרטי התבנית | `titlePage.templateMetadata` |
| עמוד שער פנימי / כריכה מלאה להדפסה | `titlePage.coverMode` |
| טקסט השדה (כותרת, משנה, מחבר, מתרגם, הוצאה, כרך, שנה) | `titlePage.<field>.text` |
| גופן השדה | `titlePage.<field>.fontFamily` |
| גודל השדה | `titlePage.<field>.fontSizePt` |
| יישור השדה | `titlePage.<field>.alignment` |
| רווח מעל השדה | `titlePage.<field>.spaceAbovePt` |
| רווח מתחת לשדה | `titlePage.<field>.spaceBelowPt` |
| גובה שורה בשדה | `titlePage.<field>.lineHeight` |
| הזזת השדה לצד | `titlePage.<field>.xOffsetPt` |
| הזזת השדה למעלה / למטה | `titlePage.<field>.yOffsetPt` |
| שורות נוספות | `titlePage.extraLines` |
| מסגרת פעילה | `titlePage.border.enabled` |
| סגנון המסגרת | `titlePage.border.styleId` |
| עובי המסגרת | `titlePage.border.thicknessPt` |
| מרחק המסגרת מהקצה | `titlePage.border.insetMm` |
| גודל המסגרת | `titlePage.border.scalePct` |
| ריפוד פנימי | `titlePage.border.paddingMm` |
| הזזת המסגרת לצד | `titlePage.border.offsetXMm` |
| הזזת המסגרת למעלה / למטה | `titlePage.border.offsetYMm` |
| תמונת מסגרת משלך | `titlePage.customBorderImage` |
| רוחב השדרה | `titlePage.wraparoundCover.spineWidthMm` |
| עובי נייר לדף | `titlePage.wraparoundCover.caliperMm` |
| תוספת קרטון | `titlePage.wraparoundCover.coverBoardMm` |
| גודל קונטרס | `titlePage.wraparoundCover.signatureMultiple` |
| מספר עמודי הפנים (לשדרה) | `titlePage.wraparoundCover.interiorPageCount` |
| גלישה | `titlePage.wraparoundCover.bleedMm` |
| טקסט הכריכה האחורית | `titlePage.wraparoundCover.backCoverText` |
| כותרת משנה בכריכה האחורית | `titlePage.wraparoundCover.backCoverSubtitle` |
| טקסט השדרה | `titlePage.wraparoundCover.spineText` |

## 17. סוגי הזחה (חלון)

| שם | מזהה |
|---|---|
| ללא הזחה | `none` |
| שורה ראשונה | `first_line` |
| תלויה (מהשורה השנייה) | `hanging` |
| חלון: השורה השנייה | `chalon_second_line` |
| חלון: מספר שורות | `chalon_window` |
| חלון: כל השורות אחרי הראשונה | `chalon_all` |

## 18. יישורים ושורה אחרונה

| שם | מזהה |
|---|---|
| מלא | `justify` |
| ימין | `right` |
| מרכז | `center` |
| שמאל | `left` |
| שורה אחרונה ממורכזת | `last:center` |
| שורה אחרונה מלאה | `last:justify` |
| מימין לשמאל | `rtl` |
| משמאל לימין | `ltr` |
| כיוון אוטומטי | `auto` |
| ריווח: אוטומטי | `leading:auto` |
| ריווח: קבוע | `leading:fixed` |
| ריווח: יחסי | `leading:proportional` |
| בלי שבירת מילים | `hyphen:none` |
| שבירה במקף | `hyphen:hebrew_maqaf` |
| שבירה רגילה | `hyphen:standard` |

## 19. מיקומי מספר העמוד והכותרת

| שם | מזהה |
|---|---|
| למעלה, פינה חיצונית | `top_outside` |
| למעלה, באמצע | `top_center` |
| למעלה, פנימי | `top_inside` |
| למטה, באמצע | `bottom_center` |
| למטה, חיצוני | `bottom_outside` |
| מוסתר | `hidden` |

## 20. מספור דף ועמוד

| שם | מזהה |
|---|---|
| ב. / ב: (נקודות) | `dots` |
| ב ע״א / ב ע״ב | `amud_hebrew` |
| אותיות (א, ב, ג) | `gematria` |
| ספרות | `numbers` |

## 21. מפרידים

| שם | מזהה |
|---|---|
| ללא | `none` |
| נקודתיים | `colon` |
| נקודתיים ונקודה | `colon_dot` |
| קו דק | `thin_rule` |
| מעוין במרכז | `centered_diamond` |
| קו כפול | `double_rule` |
| מפריד מסולסל | `scrolled_divider` |

## 22. מפרשי שוליים

| שם | מזהה |
|---|---|
| עין משפט | `ein_mishpat` |
| נר מצוה | `ner_mitzvah` |
| מסורת הש״ס | `masoret_hashas` |
| תורה אור | `torah_or` |
| גליון הש״ס | `gilyon_hashas` |
| הגהות הב״ח | `hagahot_habach` |
| רבינו חננאל | `rabbeinu_chananel` |
| ר״ן | `ran` |
| מהרש״א | `maharsha` |

## 23. אזורים בדף גמרא

| שם | מזהה |
|---|---|
| צווארון עליון (מפרש מעל הגמרא) | `upper_collar` |
| לצד הגמרא | `flanking_source` |
| עטיפה מצד אחד | `single_side_wrap` |
| ברך מדורגת | `stepped_knee` |
| מפרש מפוצל למטה | `lower_split_commentary` |
| מפרש לרוחב התחתית | `lower_full_span` |

## 24. גדלי דף

| שם | מזהה |
|---|---|
| ספר קודש מלכותי | `royal_holy_book` |
| פוליו וילנא | `vilna_folio` |
| קוורטו כתר | `crown_quarto` |
| A4 | `a4` |
| B5 | `b5` |
| כיס | `pocket` |
| A5 | `small_a5` |
| 17 × 24 ס״מ | `regular_17x24` |
| 17 × 25 ס״מ | `wide_17x25` |
| חוברת A4 | `booklet_a4` |
| גמרא 24 × 34 ס״מ | `gemara_24x34` |
| 6 × 9 אינץ׳ | `trim_6x9` |
| 7 × 10 אינץ׳ | `trim_7x10` |
| לטר אמריקאי | `trim_letter` |
| גודל מותאם | `custom` |

## 25. תיבות מותאמות: תפקידים, שכבות וצורות

| שם | מזהה |
|---|---|
| תיבת טקסט ראשי | `box:main_text` |
| תיבת מפרש | `box:commentary` |
| תיבת כותרת | `box:header` |
| תיבת הערות | `box:footnote` |
| תיבת הערת צד | `box:side_note` |
| טקסט דרוש | `tier:main_drush` |
| רש״י | `tier:rashi` |
| תוספות | `tier:tosafot` |
| הגהת צד | `tier:side_gloss` |
| הערה תחתונה | `tier:bottom_note` |
| מראה מקום בשוליים | `tier:marginal_citation` |
| תחתית | `tier:footer` |
| מלבן | `shape:rectangle` |
| אליפסה | `shape:ellipse` |
| צורת ר | `shape:l_shape` |
| צורת T | `shape:t_shape` |
| T הפוך | `shape:inverted_t` |
| צלב | `shape:cross` |
| מצולע משלך | `shape:custom` |

## 26. היכן שינוי חל

| שם | מזהה |
|---|---|
| כל הספרים | `global` |
| הספר הזה | `document` |
| סוג פסקה אחד | `role` |
| הבחירה | `local_selection` |
| פסקה אחת | `local_unit` |
| מילה אחת | `local_word` |
| סגנון מובנה | `GLOBAL_STYLE` |
| סגנון הספר | `PROJECT_STYLE` |
| שינוי מקומי | `LOCAL_OVERRIDE` |
| שכבת ברירת מחדל | `book_default` |
| שכבת תבנית משתמש | `user_preset` |
| שכבת פרויקט | `project` |
| שכבה מקומית | `local_override` |

## 27. סוגי פסקאות ביידיש

| שם | מזהה |
|---|---|
| צאינה וראינה | `tzenerene` |
| פירוש חסידי | `chassidic_commentary` |
| תרגום | `translation` |
| ביאור | `biur` |
| מקור עברי | `hebrew_source` |
| טקסט ביידיש | `yiddish_text` |

## 28. מקומות לעיטור

| שם | מזהה |
|---|---|
| פתיחת פרק | `chapter_opening` |
| סוף עניין | `topic_ending` |
| תחילת חלק | `section_beginning` |
| כותרת | `header` |
| תחתית | `footer` |

## 29. יחידות מידה

| שם | מזהה |
|---|---|
| נקודות | `pt` |
| מילימטרים | `mm` |
| אינצ׳ים | `in` |

## 30. מסגרות לתיבת המילה הראשונה

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| מסגרת פשוטה | `simple_frame` |  |  |
| מסגרת כפולה מעוטרת | `double_ornate` |  |  |
| לוחית כתר | `crown_panel` |  |  |
| קרטוש מעוגל | `chumash_cartouche` |  |  |
| מסגרת מדוגמת (קווים) | `patterned_rect` |  |  |
| מסגרת מדורגת | `stepped_frame` |  |  |
| מסגרת עם עיטורי פינות | `corner_ornament` |  |  |
| סלסולים ונקודות | `swirl_scroll` | `opening-frame(style=swirl_scroll)` | רצועת סלסולים מתפתלים עם שורת נקודות ומעוינים קטנים, ופרח בכל פינה. |
| פינות פיליגרן | `filigree_corners` | `opening-frame(style=filigree_corners)` | מסגרת כפולה עם פינות גדולות של סלסולים, עלים ולב. |
| רצועת תחרה | `lace_band` | `opening-frame(style=lace_band)` | סלסולים זוגיים כמו תחרה בין שני קווים. |
| קרטוש אליפטי | `oval_cartouche` | `opening-frame(style=oval_cartouche)` | אליפסה של חרוזים בתוך מסגרת עם פינות פיליגרן. |
| פינות מסולסלות | `scroll_corners` | `opening-frame(style=scroll_corners)` | מסגרת כפולה דקה עם סלסול קטן בכל פינה. |

## 31. מסגרות לעמוד השער

| שם | מזהה | מה זה עושה |
|---|---|---|
| בלי מסגרת | `none` | עמוד שער נקי, בלי מסגרת. |
| מסגרת דקה | `single` | קו אחד דק סביב העמוד. |
| מסגרת כפולה | `double` | שני קווים דקים — המראה הקלאסי של שערי ספרים. |
| מסגרת עם פינות מעוטרות | `corner` | מסגרת כפולה עם עיטור מעוגל בכל פינה. |
| מסגרת מדורגת | `stepped` | מסגרת קלאסית עם פינות חתוכות במדרגות. |
| מסגרת בדוגמה חוזרת | `patterned` | רצועה עם מעוינים חוזרים לאורך כל הצלעות. |
| מסגרת מעוטרת | `ornate` | מסגרת כפולה עם עיטורי סלסולים בפינות ומדליונים באמצע הצלעות. |
| פאנל קטום וקשרים | `chamfer_knot` | מסגרת כפולה עם פינות קטומות וקשרי פינה קלאסיים. |
| פסיפס כהה | `dark_mosaic` | מסגרת מדליונים ומרובעים ממולאים לאורך הגבול בסגנון מסורתי. |
| עלי כתר ופאנל | `floral_panel` | לוחות פינה קשתיים ועלי סלסול מעודנים משני הצדדים. |
| מסגרת משופעת | `bevel_molded` | מסגרת תלת-ממדית משופעת עם הצללת קווים אלכסונית בפינות. |
| שושנות ורצף | `rosette_band` | רצועת פרחי שושנה ועיטורים חוזרים בין שני קווי גבול. |
| אפריז עלי תמר | `palmette_frieze` | רצועת פיתוחים גלים ועלי תמר בפינות ובאמצע הצלעות. |
| סלסולים ונקודות | `swirl_scroll` | רצועת סלסולים מתפתלים עם שורת נקודות ומעוינים קטנים, ופרח בכל פינה. |
| פינות פיליגרן | `filigree_corners` | מסגרת כפולה עם פינות גדולות של סלסולים, עלים ולב. |
| רצועת תחרה | `lace_band` | סלסולים זוגיים כמו תחרה בין שני קווים. |
| קרטוש אליפטי | `oval_cartouche` | אליפסה של חרוזים בתוך מסגרת עם פינות פיליגרן. |
| פינות מסולסלות | `scroll_corners` | מסגרת כפולה דקה עם סלסול קטן בכל פינה. |
| מסגרת פרחונית כפולה | `floral_double` | מסגרת כפולה עם עלים חוזרים ברצועה וסלסולים בפינות. |
| רצועה רחבה בדוגמה | `wide_pattern_band` | רצועה רחבה עם דוגמת שתי וערב ומעוינים, וקו פנימי דק. |
| מסגרת סלסולים בארוקית | `baroque_scroll` | קו דק עם סלסולים גדולים בפינות ומדליונים באמצע הצלעות. |
| רצועת טבעות גיאומטרית | `ring_band` | רצועה עבה של טבעות חוזרות עם קו פנימי דק — מראה נועז ומודרני. |
| מסגרת כפולה עם סימני פינה | `double_corner_marks` | מסגרת כפולה דקה עם ריבועים קטנים בפינות ובאמצע הצלעות. |

## 32. תבניות עמוד שער

| שם | מזהה |
|---|---|
| מסגרת פרחונית כפולה מעוטרת | `ornate_floral_double` |
| רצועה רחבה בדוגמה | `wide_pattern_band` |
| מסגרת סלסולים בארוקית | `baroque_scroll` |
| מסגרת מדורגת מינימלית | `minimal_stepped` |
| ללא מסגרת — מינימלי | `frameless_minimal` |
| רצועת טבעות גיאומטרית (אנגלית) | `bold_geometric_ring` |
| קו כפול דו־לשוני עם קשרי פינה | `bilingual_knot` |
| קו כפול דק מינימלי (אנגלית) | `thin_double_minimal` |
| עיטור: סמל תחתון | `orn-tp-foot-emblem` |
| עיטור: מדליון עליון | `orn-tp-top-medallion` |
| עיטור: מפריד עלים | `orn-tp-leaf-divider` |
| עיטור: מפריד טבעות | `orn-tp-ring-divider` |

## 33. ידע עימוד מובנה

כללים שהמנועים מפעילים בעצמם (אומנו מדפוסים ישנים ומתיקוני המשתמש).

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| עמוד אחד בכל דף לפי כותרות "דף" | `cap:amud-per-page` |  | כל כותרת דף פותחת עמוד חדש; מספור ב. / ב:. |
| פותר ברכיים דינמי | `cap:knee-solver` |  | הגמרא מתרחבת מתחת למפרשים במדרגות; רש״י בפנים, תוספות בחוץ, במראה לפי עמוד. |
| פרופורציות וילנא מהדפוס | `cap:vilna-proportions` | `vilna-proportions` | חלוקת טורים, גדלים וריווח שנמדדו בש״ס וילנא. |
| המילה הראשונה של המסכת במסגרת | `cap:opening-frame` | `opening-frame` | המילה יוצאת מהטקסט הרץ ויושבת במסגרת בראש טור הגמרא. |
| שבירת שורות מיטבית (פסקה שלמה) | `cap:knuth-plass` |  | שבירת השורות נבחרת לכל הפסקה ולא שורה אחר שורה. |
| מילוי שורה ברווחי מילים (כשיא) או במתיחת אותיות | `cap:kashya` | `kashya` | שורות מלאות בלי מקפים, כמו בספר הקלאסי. |
| מרווח לניקוד ולטעמים | `cap:teamim` |  | שורות עם טעמים מקבלות מקום מעל ומתחת. |
| שורות מעורבות עברית ולועזית | `cap:bidi` |  | כל קטע בכיוון שלו בתוך שורה מימין לשמאל. |
| הקדמות והסכמות בעמודים נפרדים ברוחב מלא | `cap:front-matter` |  | הקדמה והסכמות בטור אחד בעמודים משלהן; כל הסכמה מכווצת לעמוד אחד. |
| המספור מתחיל אחרי ההקדמות | `cap:numbering-after-front` |  |  |
| הנושא בכותרת (פרשה / יום טוב) | `cap:topic-head` |  | הפרשה או הכותרת האחרונה במרכז הכותרת; לעולם לא שם הספר פעמיים. |
| כותרת לעולם לא בסוף טור או עמוד | `cap:heading-never-ends-column` |  | כותרת נשמרת עם הטקסט שאחריה. |
| איזון שורות אלמנות ויתומות | `cap:widow-orphan` |  | שורות בודדות מועברות כך שאף עמוד לא פותח או נגמר בהן; העברה רק אם השורה נכנסת כמות שהיא. |
| טורים מאוזנים | `cap:column-balance` |  | טורי העמוד האחרון מסתיימים באותו גובה. |
| מילת קישור (המילה הראשונה בעמוד הבא) | `cap:catchword` | `catchword` |  |
| כל סוג ספר שומר רק את כלליו | `cap:sefer-type-isolation` |  | חומש לעולם לא שומר כללי גמרא; סוג חדש מתחיל מעיצוב נקי. |
| זיהוי סוג הספר מקובץ וורד | `cap:import-classifier` |  | גמרא, חומש, משנה, הלכה, סידור, חסידות, מוסר, יידיש — והעיצוב המאומן לו. |
| תגיות סגנון בוורד ({9..9}, {2..2}, {key: value}) | `cap:brace-tags` |  | טקסט מתויג בוורד נקרא ככותרות, מפרשים והגדרות. |
| זיהוי סוג פסקה (דיבור, סימן, כותרת, רש״י …) | `cap:role-detection` |  |  |
| זיהוי עמוד השער מקובץ הוורד | `cap:title-page-detection` |  |  |
| מספור עברי (גימטריה, דף ועמוד) | `cap:hebrew-folios` |  |  |
| מסגרות עיטור כקווים וקטוריים | `cap:ornament-frames` |  | אותו ציור בעורך וב-PDF. |
| מחרוזות תכונה | `cap:feature-strings` |  | כל כלל כמחרוזת לשימוש חוזר; קריאה, הוספה, הסרה, הקלדה, העתקה מסוג ספר ושמירה בתבניות. |
| עימוד ברקע (בלי קפיאה) | `cap:background-layout` |  |  |
| ייצוא PDF (ספר, טווח, מוכן לדפוס) | `cap:export-pdf` |  |  |
| ייצוא לאינדיזיין (IDML) | `cap:export-idml` |  |  |
| ייצוא לוורד (כללי ימין לשמאל) | `cap:export-word` |  |  |
| קובץ פרויקט (.keter) ותבניות (.keter-template.json) | `cap:keter-file` |  |  |
| כריכה מלאה עם שדרה מחושבת | `cap:wraparound` |  |  |
| בדיקות: חפיפות, בדיקת ש״ס, הגהה, רשימת תיקונים | `cap:qa` |  |  |
| עריכה על הדף, עורך טקסט, חיפוש והחלפה, ביטול / חזרה, שמירה אוטומטית | `cap:editing` |  |  |
| עוזר AI (פקודות עימוד במילים) | `cap:ai` |  |  |

</div>
