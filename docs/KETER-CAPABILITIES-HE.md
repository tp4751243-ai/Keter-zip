<div dir="rtl">

# כתר — כל היכולות, ההגדרות והתכונות

הרשימה המלאה של מה שהתוכנה יודעת: 895 פריטים ב-50 חלקים. נכתבה אוטומטית מהקוד (src/engine/capability-catalog.ts); בדיקה במערכת נכשלת אם יש בקוד הגדרה שאין לה שם כאן. לכל פריט: שמו, המקום שלו בהגדרות (או הערך), ומחרוזת התכונה שמפעילה אותו — כדי לאמן את התוכנה הלאה במילים האלה.

## תוכן

1. סוגי ספרים (מסך הפתיחה) (9)
2. משפחות כללים לפי סוג ספר (7)
3. עיצובים מאומנים (תבניות) (27)
4. מנועי עימוד (7)
5. סוגי פסקאות (תפקידי תוכן) (33)
6. מחרוזות תכונה (לשימוש בכל ספר) (39)
7. עמוד ושוליים (30)
8. אותיות (לכל סוג פסקה) (23)
9. פסקה (לכל סוג פסקה) (33)
10. ריווח גוש הטקסט (7)
11. טורים (6)
12. סוגי כותרות, כותרת רצה, מספרי עמודים (48)
13. עמוד רב-טקסט (גמרא ומפרשים) (60)
14. הערות שוליים (15)
15. פריסה מותאמת (תיבות מצוירות) (11)
16. עמוד שער וכריכה (32)
17. סוגי הזחה (חלון) (7)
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
33. מפרט הספר 1 — פריסת עמוד (44)
34. מפרט הספר 2 — פריסת פסקה (77)
35. מפרט הספר 3 — ריווח (26)
36. מפרט הספר 4 — שוליים (12)
37. מפרט הספר 5 — כותרת עליונה (20)
38. מפרט הספר 6 — כותרת תחתונה (6)
39. מפרט הספר 7 — הערות שוליים (38)
40. מפרט הספר 8 — הקדמה (6)
41. מפרט הספר 9 — הסכמות (5)
42. מפרט הספר 10 — מפתחות ותוכן (7)
43. מפרט הספר 11 — עמוד שער (7)
44. מפרט הספר 12 — שער פנימי (3)
45. מפרט הספר 13 — עמוד קרדיטים אחורי (5)
46. מפרט הספר 14 — שדרה (5)
47. מפרט הספר 15 — מספור עמודים (15)
48. מפרט הספר 16 — עיצובים (13)
49. מפרט הספר · — ייצוא ובקרה (25)
50. ידע עימוד מובנה (32)

## 1. סוגי ספרים (מסך הפתיחה)

עשרת סוגי הספרים שמוצעים בפתיחת ספר ובהחלפת מתכונת.

| שם | מזהה | מה זה עושה |
|---|---|---|
| גמרא — ש״ס וילנא | `start:shas` | גמרא במרכז, רש״י ותוספות מסביב, דף ועמוד |
| חומש — מקראות גדולות | `start:chumash` | פסוק ותרגום בראש, רש״י ומפרשים מתחת |
| משניות | `start:mishnayos` | משנה בראש, ברטנורא מתחתיה |
| שולחן ערוך | `start:halacha` | המחבר במרכז, רמ״א והמפרשים מסביב |
| ספר בטור אחד (טקסט רץ) | `start:classic` | מוסר, הלכה, דרוש ושו״ת — הערות שוליים בתחתית |
| מקור עליון + מפרשים | `start:source_top_commentary_bottom` | רמב״ם / משנה ברורה עם קו מפריד |
| שני טורים מאוזנים | `start:two_column` | ספרי חסידות ומוסר בשני טורים |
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
| דרוש חסידי | `recipe:chassidic-drush` | ספר חסידות (קדושת לוי, נועם אלימלך, מאור עינים …) בשני טורים מיושרים: גוף הטקסט בכתב רש״י, כל מאמר פותח במילים מודגשות באותיות מרובעות, ללא הזחה, כותרות פרשה ומאמר ממורכזות בתוך הטור, מספור דפים באותיות. — מחרוזות: no-indent, justify, kashya, center-title, folio(style=hebrew), body-font(family=Noto Rashi Hebrew, size=13), leading(pt=16.5), opening-words(count=1, scale=1.12, font=Frank Ruhl Libre), paragraph-space(before=0, after=16.5), chalon(pt=18, mode=opening-word), last-line(align=center), heading-style(role=heading, font=Frank Ruhl Libre, bold=true, size=17.6, color=#1E1B18), heading-style(role=heading, align=center, before=8, after=4), columns(count=2, gap=22.68), headings-in-column, catchword, split-title-head(scale=1.6), running-head(font=Frank Ruhl Libre), design-version(two-column-sefer=5) |
| ספר יידיש | `recipe:yiddish-sefer` | דף ספר יידיש: מקור עברי בטור הימני, טקסט יידיש (צאינה וראינה, תרגום או ביאור) בטור השמאלי, עם רצועת הערות שוליים למטה. — מחרוזות: heading-style(role=chapter, size=17, align=center, before=12, after=8), justify(role=main_source), no-indent(role=main_source), justify(role=primary_comment) |
| מהדורת מכון מודרנית | `recipe:machon-edition` | מהדורת מכון מודרנית: טור יחיד נקי עם כותרת רצה, הזחות שורה ראשונה, ורצועת הערות שוליים. ברירת המחדל הניטרלית כשאין התאמה לתבנית היסטורית. — מחרוזות: no-indent, justify, tracking(em=0.02), center-title |
| סידור | `recipe:siddur` | דף סידור: טור יחיד של תפילה, כותרת רצה ממורכזת (לדוגמה ״מנחה לשבת״) בראש כל עמוד, מספרי דפים בפינות העליונות החיצוניות, כותרות פרקים ממורכזות בתוך הטקסט, והערות קטנות (הערות הלכתיות / הערות מקור) בשוליים החיצוניים. נוסחאות שונות (אשכנז / ספרד / עדות המזרח / ארי / תימן) חולקות את אותה גיאומטריה — ההבדל בין הנוסחאות הוא בסדר התוכן ובכוונות, לא בעימוד — ולכן תבנית אחת משרתת את כולן. — מחרוזות: no-indent, justify, kashya, center-title |
| ש״ס עוז והדר | `recipe:shas-oz-vehadar` | דף ש״ס וילנא עם טקסט מתוקן, מפרשים מורחבים בשוליים החיצוניים, רצועת מראי מקומות והערות נוסחאות. — מחרוזות: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya, folio(style=daf-amud) |
| ש״ס ארטסקרול — שוטנשטיין | `recipe:shas-artscroll` | דף וילנא מנוקד ומפוסק, כותרות רש״י מודגשות, פורמט גדול (9x12 אינץ׳). עמוד הביאור האנגלי ממול אינו מעוצב כאן — התבנית מתארת את העמוד העברי בלבד. — מחרוזות: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya, folio(style=daf-amud) |
| ש״ס שטיינזלץ | `recipe:shas-steinzaltz` | דף וילנא מנוקד ומפוסק לכל אורכו, עם הערות הסבר ברצועת השוליים. — מחרוזות: vilna-proportions, center-title(role=chapter), solid-block(role=main_source), commentary-script-like(role=secondary_comment, like=primary_comment), dibbur-bold, opening-frame(scope=masechet_start), vilna-running-head, kashya, folio(style=daf-amud) |
| תלמוד ירושלמי | `recipe:yerushalmi` | דף ירושלמי: ארבעה עמודי משנה בדף אחד (א/ב/ג/ד) — שני טורים בכל צד; ציטוט לפי מסכת / פרק / הלכה; פני משה מסביב, קרבן העדה ורי״דב״ז כמפרשים נוספים. — מחרוזות: justify, center-title, second-line-indent, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold, kashya, folio(style=hebrew) |
| משנה עם ברטנורא | `recipe:mishnah-classic` | משנה באות גדולה בראש הדף, ברטנורא מתחתיה ברוחב מלא, ותוספות יום טוב (ויכין או מפרש נוסף) בשני טורים בתחתית — בכל דף המפרשים של המשניות שבו. — מחרוזות: no-indent, justify, kashya, hanging-indent(pt=12, roles=primary_comment+secondary_comment+tertiary_comment), dibbur-bold(on=false), center-title, folio(style=hebrew) |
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
| חלון | `feature:chalon` | `chalon(pt=18, mode=opening-word, lines=2, role=main_source)` | השורה השנייה של הפסקה מתחילה מתחת למילה השנייה של השורה הראשונה — החלון ברוחב מילת הפתיחה, כמו בספרים (או הזחה קבועה, מספר שורות, או כולן). |
| מילות פתיחה | `feature:opening-words` | `opening-words(count=1, scale=…, font=…, role=main_source)` | המילים הראשונות של כל פסקה מודגשות, ואפשר גם גדולות יותר ובגופן אחר. |
| רווח בין פסקאות | `feature:paragraph-space` | `paragraph-space(before=…, after=…, role=main_source)` | רווח לפני ואחרי כל פסקה בנקודות (שורה ריקה = מרחק שורה). |
| שורה אחרונה | `feature:last-line` | `last-line(align=center, role=main_source)` | יישור השורה האחרונה הקצרה של פסקה (ממורכזת תחת הפסקה). |
| מילוי שורה | `feature:line-fill` | `line-fill(on=true, min=0)` | השורה האחרונה של טור בעמוד, כשהטקסט ממשיך בעמוד הבא, נפרסת עד סוף השורה (כמו בגמרא ובמקראות גדולות). |
| כותרת ממורכזת | `feature:center-title` | `center-title(role=chapter)` | כותרת הפרק / הפרשה באמצע. |
| סגנון כותרת | `feature:heading-style` | `heading-style(role=heading, font=…, size=…, bold=…, color=…, align=…, before=…, after=…)` | גופן, גודל, הדגשה, צבע, יישור ורווחים של כותרת. |
| טורים | `feature:columns` | `columns(count=2, gap=…)` | מספר הטורים והמרווח ביניהם. |
| כותרות בתוך הטור | `feature:headings-in-column` | `headings-in-column(on=true)` | כותרת פרשה / סימן יושבת בתוך הטור והטקסט ממשיך, לא על פני שני הטורים. |
| קו בין הטורים | `feature:column-rule` | `column-rule(on=true)` | קו דק בין שני הטורים. |
| לוח מעוגל סביב הכותרת | `feature:heading-plaque` | `heading-plaque(role=main_title, on=true, style=rounded, frame=…)` | מסגרת מעוגלת ומוצללת קלות סביב הכותרת (כמו שם הספר בעמוד הראשון). |
| עיטור בין פרקים | `feature:section-divider` | `section-divider(ornament=orn-tp-pearl-curl, width=86)` | עיטור קטן ברווח שלפני כל פרק או חלק חדש (לא בראש עמוד). |
| רצועה אפורה מאחורי הכותרת העליונה | `feature:head-band` | `head-band(on=true)` | רצועה אפורה בהירה מאחורי הכותרת העליונה, עם קו דק מתחתיה. |
| כותרת עליונה | `feature:running-head` | `running-head(on=true, font=…, chapter=…)` | שורת כותרת בראש כל עמוד, ואפשר בגופן משלה. |
| שם הספר מחולק מעל הטורים | `feature:split-title-head` | `split-title-head(scale=1.3, topic=1)` | חצי שם הספר מעל כל טור, הנושא (פרשה / יום טוב) באמצע, מספר הדף בפינה. |
| קו מתחת לכותרת | `feature:head-rule` | `head-rule(style=diamond)` | קו דק לרוחב הטקסט מתחת לכותרת העליונה, עם מעוין קטן באמצע או בלי. |
| תוכן העניינים בספר | `feature:book-toc` | `book-toc(position=start, columns=2, levels=2)` | עמודי תוכן העניינים נוספים לספר אוטומטית ומסודרים: שני טורים, נקודות מוליכות, ראשי פרקים מודגשים. |
| מילת קישור (השומר) | `feature:catchword` | `catchword(on=true)` | המילה הראשונה של העמוד הבא בתחתית העמוד, כבדפוסים הישנים. |
| כותרת וילנא | `feature:vilna-running-head` | `vilna-running-head` | שם הפרק, מספר הפרק ושם המסכת בראש הדף, הדף בפינה החיצונית. |
| מספרי עמודים | `feature:folio` | `folio(style=hebrew, position=…)` | אותיות (א, ב…), דף ועמוד (ב. / ב:) או ספרות; ומיקום. |
| דיבור המתחיל מודגש | `feature:dibbur-bold` | `dibbur-bold(on=true)` | מילות הדיבור המתחיל במפרשים מודגשות. |
| פרופורציות וילנא | `feature:vilna-proportions` | `vilna-proportions` | גודלי הגמרא והמפרשים וריווח השורות כפי שנמדדו בש״ס וילנא, לפי רוחב הדף. |
| מפרש בכתב של מפרש אחר | `feature:commentary-script-like` | `commentary-script-like(role=secondary_comment, like=primary_comment)` | תוספות באותיות רש״י כמו רש״י (בש״ס וילנא). |
| מסגרת למילה הפותחת | `feature:opening-frame` | `opening-frame(scope=masechet_start, style=…)` | המילה הראשונה בתחילת המסכת בתוך מסגרת מעוטרת (בלי רצועת המכתב). |
| גודל הדף | `feature:page-size` | `page-size(width=…, height=…)` | רוחב וגובה הדף במילימטרים. |
| שוליים | `feature:margins` | `margins(top=…, bottom=…, inside=…, outside=…)` | השוליים העליונים, התחתונים, הפנימיים והחיצוניים במילימטרים. |
| שוליים ביחס לעמוד | `feature:margin-ratios` | `margin-ratios(top=…, bottom=…, inside=…, outside=…)` | השוליים באחוזים מגובה העמוד (עליון, תחתון) ומרוחבו (פנימי, חיצוני) — יחסי הספר לדוגמה בכל גודל עמוד. |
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
| מילוי שורה: שורה קצרה בסוף עמוד, כשהטקסט ממשיך, נפרסת עד סוף השורה | `pageLayout.lineFill.enabled` | `line-fill(on)` |
| מילוי שורה: רק אם השורה מלאה לפחות (%) | `pageLayout.lineFill.minFillPercent` | `line-fill(min=…)` |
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
| עיצוב סביב הכותרת (לוח מעוגל / לשונית אפורה / מסגרת) | `roleStyles.<role>.paragraph.plaque` | `heading-plaque(role=…, style=…)` |
| סוג המסגרת סביב הכותרת | `roleStyles.<role>.paragraph.plaqueFrameStyle` | `heading-plaque(style=frame, frame=…)` |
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
| רצועה אפורה מאחורי הכותרת העליונה | `pageElements.headBand` | `head-band` |
| כותרת מחולקת: גודל הפרק / הפרשה ביחס לשם הספר | `pageElements.headTopicScale` | `split-title-head(topic=…)` |
| קו מתחת לכותרת העליונה (פשוט, או עם מעוין קטן באמצע) | `pageElements.headRule` | `head-rule` |
| עמוד משנה: ברטנורא בצורת ר׳ סביב המשנה (טור לצידה, ואחר כך ברוחב מלא מתחתיה) | `pageElements.mishnahLShape` |  |
| תוכן העניינים כעמודים בתוך הספר (נוסף אוטומטית) | `bookToc.enabled` | `book-toc` |
| תוכן העניינים בספר: בתחילתו או בסופו | `bookToc.position` | `book-toc(position=…)` |
| תוכן העניינים בספר: טור אחד או שניים | `bookToc.columns` | `book-toc(columns=…)` |
| תוכן העניינים בספר: רמות הכותרות | `bookToc.maxLevel` | `book-toc(levels=…)` |
| שם הפרק ליד שם הספר בכותרת | `pageElements.chapterInHead` | `running-head(chapter=true)` |
| עיטור בין פרקים | `pageElements.sectionDivider.ornamentId` | `section-divider(ornament=…)` |
| רוחב העיטור בין פרקים | `pageElements.sectionDivider.widthPt` | `section-divider(width=…)` |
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
| התיבות של עמוד שמאל (עמוד ב׳, הכפולה) | `pageLayout.customLayout.leftPageBoxes` |
| סנכרון כפולה: שני העמודים משתקפים | `pageLayout.customLayout.mirrorMode` |
| זרמי הטקסט בשמם והקובץ של כל אחד | `pageLayout.customLayout.streams` |
| גלישת רב-טקסט והמרווח שלה | `pageLayout.customLayout.ravText` |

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
| חלון: השורה השנייה מתחילה מתחת למילה השנייה (החלון ברוחב מילת הפתיחה) | `chalon_opening_word` |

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

## 33. מפרט הספר 1 — פריסת עמוד

גודל הדף, מנוע העימוד, טורים, זרמי טקסט וצורת הדף.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| רוחב עמוד | `spec:page.width` | `page.width(…)` | משפיע על העימוד · שורה 1 בגיליון |
| גובה עמוד | `spec:page.height` | `page.height(…)` | משפיע על העימוד · שורה 2 בגיליון |
| כיוון עמוד | `spec:page.orientation` | `page.orientation(…)` | משפיע על העימוד · לאורך / לרוחב · שורה 3 בגיליון |
| עמודים מנוגדים | `spec:page.facing` | `page.facing(…)` | משפיע על העימוד · שורה 8 בגיליון |
| כיוון כריכה | `spec:page.bindingDirection` | `page.bindingDirection(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · ימין לשמאל / שמאל לימין · שורה 9 בגיליון |
| מספר עמודות | `spec:page.columns` | `page.columns(…)` | משפיע על העימוד · שורה 12 בגיליון |
| רווח בין עמודות | `spec:page.gutter` | `page.gutter(…)` | משפיע על העימוד · שורה 13 בגיליון |
| מרווח רשת קו בסיס | `spec:grid.baselineIncrement` | `grid.baselineIncrement(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 14 בגיליון |
| נקודת התחלה של רשת קו בסיס | `spec:grid.baselineStart` | `grid.baselineStart(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 15 בגיליון |
| יחידות מידה | `spec:doc.units` | `doc.units(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · מ״מ / נקודות / צ׳יצרו · שורה 16 בגיליון |
| מינימום שורות יתומות | `spec:page.orphans` | `page.orphans(…)` | משפיע על העימוד · שורה 95 בגיליון |
| מינימום שורות אלמנות | `spec:page.widows` | `page.widows(…)` | משפיע על העימוד · שורה 96 בגיליון |
| שמירה עם הפסקה הבאה | `spec:para.keepWithNext` | `para.keepWithNext(…)` | משפיע על העימוד · שורה 97 בגיליון |
| שמירת כל השורות יחד | `spec:para.keepTogether` | `para.keepTogether(…)` | משפיע על העימוד · שורה 98 בגיליון |
| התחלת פסקה | `spec:para.startOn` | `para.startOn(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כל מקום / עמודה הבאה / עמוד הבא / זוגי / אי-זוגי · שורה 99 בגיליון |
| יישור אנכי | `spec:frame.verticalJustify` | `frame.verticalJustify(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · למעלה / מרכז / מיושר / מאוזן · שורה 100 בגיליון |
| מקסימום מתיחה אנכית | `spec:frame.maxVerticalStretch` | `frame.maxVerticalStretch(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 101 בגיליון |
| הצמדה לרשת קו בסיס | `spec:para.alignToGrid` | `para.alignToGrid(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 102 בגיליון |
| איזון עמודות בעמוד האחרון | `spec:frame.balanceLastPage` | `frame.balanceLastPage(…)` | משפיע על העימוד · שורה 103 בגיליון |
| עמוד ריק לפני פרק חדש | `spec:section.insertBlank` | `section.insertBlank(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 104 בגיליון |
| שם הזרם | `spec:stream.name` | `stream.name(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 210 בגיליון |
| סוג הזרם | `spec:stream.type` | `stream.type(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · יסוד / מפרש / נושא כלים / הגהה / מראה מקום · שורה 211 בגיליון |
| סדר קדימות | `spec:stream.priority` | `stream.priority(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 212 בגיליון |
| מיקום | `spec:stream.position` | `stream.position(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · פנימי / חיצוני / עליון / תחתון / שוליים / סוף הספר / ימין / שמאל / ועוד ועוד... · שורה 213 בגיליון |
| מספר עמודות | `spec:stream.columns` | `stream.columns(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 214 בגיליון |
| פסקה רציפה | `spec:stream.runIn` | `stream.runIn(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 215 בגיליון |
| גופן | `spec:stream.font` | `stream.font(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 216 בגיליון |
| כותרת זרם - טקסט | `spec:stream.titleText` | `stream.titleText(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 217 בגיליון |
| כותרת זרם - תצוגה | `spec:stream.titleMode` | `stream.titleMode(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כל עמוד / תחילת קטע / ללא · שורה 218 בגיליון |
| סימון המשך | `spec:stream.continuedMark` | `stream.continuedMark(…)` | משפיע על העימוד · טקסט / סמל / ללא · שורה 219 בגיליון |
| פיגור מותר אחרי הטקסט הראשי | `spec:stream.maxLag` | `stream.maxLag(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 220 בגיליון |
| מינימום שורות בעמוד | `spec:stream.minLines` | `stream.minLines(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 221 בגיליון |
| הופעה לפני העוגן | `spec:stream.allowBeforeAnchor` | `stream.allowBeforeAnchor(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · מותר / אסור · שורה 222 בגיליון |
| רמת ניקוד לזרם | `spec:stream.niqqudLevel` | `stream.niqqudLevel(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · מלא / חלקי / ללא · שורה 225 בגיליון |
| תבנית | `spec:layout.template` | `layout.template(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · וילנא / מקראות גדולות / שו״ע / רמב״ם / משניות / מותאם · שורה 226 בגיליון |
| החלפת צדדים בין ע״א לע״ב | `spec:layout.mirrorSides` | `layout.mirrorSides(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 227 בגיליון |
| שורות לפני עטיפת הטקסט הראשי | `spec:layout.linesBeforeWrap` | `layout.linesBeforeWrap(…)` | משפיע על העימוד · שורה 228 בגיליון |
| רוחב מינימלי לטקסט הראשי | `spec:layout.mainMinWidth` | `layout.mainMinWidth(…)` | משפיע על העימוד · שורה 229 בגיליון |
| רוחב מינימלי לפירוש | `spec:layout.commentaryMinWidth` | `layout.commentaryMinWidth(…)` | משפיע על העימוד · שורה 230 בגיליון |
| איזון תחתית | `spec:layout.balanceBottom` | `layout.balanceBottom(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 234 בגיליון |
| מדיניות מילוי שטח ריק | `spec:layout.fillPolicy` | `layout.fillPolicy(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · זרם הבא / מתיחה / השארה ריקה · שורה 235 בגיליון |
| ציון חלוקת דף מקורי בזרימה חופשית | `spec:layout.originalPageMark` | `layout.originalPageMark(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שוליים / בתוך הטקסט / ללא · שורה 244 בגיליון |
| מנוע העימוד | `spec:page.engine` | `page.engine(…)` | משפיע על העימוד · צורת הדף (וילנא) / מקראות גדולות / מקור עליון + מפרשים / שני טורים / טור אחד / יידיש / תיבות מותאמות · כתר |
| כותרות בתוך הטור | `spec:page.headingsInColumn` | `page.headingsInColumn(…)` | משפיע על העימוד · כתר |

## 34. מפרט הספר 2 — פריסת פסקה

אותיות, יישור, הזחה וחלון, שבירת שורות, ניקוד, דיבור המתחיל.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| גופן | `spec:char.fontFamily` | `char.fontFamily(…)` | משפיע על העימוד · שורה 19 בגיליון |
| סגנון גופן | `spec:char.fontStyle` | `char.fontStyle(…)` | משפיע על העימוד · רגיל / מודגש / נטוי · שורה 20 בגיליון |
| גודל גופן | `spec:char.fontSize` | `char.fontSize(…)` | משפיע על העימוד · שורה 21 בגיליון |
| צבע | `spec:char.color` | `char.color(…)` | משפיע על העימוד · שורה 28 בגיליון |
| קו תחתון | `spec:char.underline` | `char.underline(…)` | משפיע על העימוד · שורה 31 בגיליון |
| שפה | `spec:char.language` | `char.language(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · עברית / ארמית / יידיש / לועזית · שורה 33 בגיליון |
| ליגטורות | `spec:char.ligatures` | `char.ligatures(…)` | משפיע על העימוד · שורה 34 בגיליון |
| תכונות OpenType | `spec:char.otFeatures` | `char.otFeatures(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 35 בגיליון |
| כיוון תו | `spec:char.direction` | `char.direction(…)` | משפיע על העימוד · RTL / LTR · שורה 36 בגיליון |
| הצגת ניקוד | `spec:marks.showNiqqud` | `marks.showNiqqud(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 37 בגיליון |
| הצגת טעמים | `spec:marks.showTeamim` | `marks.showTeamim(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 38 בגיליון |
| צבע ניקוד | `spec:marks.niqqudColor` | `marks.niqqudColor(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 39 בגיליון |
| צבע טעמים | `spec:marks.teamimColor` | `marks.teamimColor(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 40 בגיליון |
| מניעת התנגשות סימנים בין שורות | `spec:marks.collisionAvoidance` | `marks.collisionAvoidance(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 44 בגיליון |
| הצגת מתג | `spec:marks.meteg` | `marks.meteg(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 47 בגיליון |
| יישור | `spec:para.align` | `para.align(…)` | משפיע על העימוד · ימין / שמאל / מרכז / מיושר · שורה 48 בגיליון |
| יישור שורה אחרונה | `spec:para.lastLineAlign` | `para.lastLineAlign(…)` | משפיע על העימוד · ימין / מרכז / מיושר · שורה 49 בגיליון |
| כניסת שורה ראשונה | `spec:para.firstIndent` | `para.firstIndent(…)` | משפיע על העימוד · שורה 50 בגיליון |
| כניסה מימין | `spec:para.rightIndent` | `para.rightIndent(…)` | משפיע על העימוד · שורה 51 בגיליון |
| כניסה משמאל | `spec:para.leftIndent` | `para.leftIndent(…)` | משפיע על העימוד · שורה 52 בגיליון |
| כניסה תלויה | `spec:para.hangingIndent` | `para.hangingIndent(…)` | משפיע על העימוד · שורה 53 בגיליון |
| אות פתיחה - מספר שורות | `spec:para.dropCapLines` | `para.dropCapLines(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 56 בגיליון |
| אות פתיחה - מספר תווים | `spec:para.dropCapChars` | `para.dropCapChars(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 57 בגיליון |
| כיוון פסקה | `spec:para.direction` | `para.direction(…)` | משפיע על העימוד · RTL / LTR · שורה 59 בגיליון |
| טאבים | `spec:para.tabs` | `para.tabs(…)` | משפיע על העימוד · שורה 64 בגיליון |
| מספור ותבליטים | `spec:para.numbering` | `para.numbering(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 65 בגיליון |
| סגנון הפסקה הבאה | `spec:para.nextStyle` | `para.nextStyle(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 67 בגיליון |
| מבוסס על סגנון | `spec:para.basedOn` | `para.basedOn(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 68 בגיליון |
| שבירה אחרי מקף | `spec:break.afterMaqaf` | `break.afterMaqaf(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 86 בגיליון |
| שבירה אחרי לוכסן | `spec:break.afterSlash` | `break.afterSlash(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 87 בגיליון |
| איסור שבירה בשמות קודש | `spec:break.noBreakDivineName` | `break.noBreakDivineName(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 88 בגיליון |
| איסור שבירה בראשי תיבות | `spec:break.noBreakAbbrev` | `break.noBreakAbbrev(…)` | משפיע על העימוד · שורה 89 בגיליון |
| איסור שבירה בין מספר למילה | `spec:break.noBreakNumber` | `break.noBreakNumber(…)` | משפיע על העימוד · שורה 90 בגיליון |
| רשימת צירופים שאסור לפצל | `spec:break.noBreakList` | `break.noBreakList(…)` | משפיע על העימוד · שורה 91 בגיליון |
| אורך מינימלי לשורה אחרונה | `spec:break.minLastLine` | `break.minLastLine(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 92 בגיליון |
| איסור מילה בודדת בשורה אחרונה | `spec:break.noSingleWordLastLine` | `break.noSingleWordLastLine(…)` | משפיע על העימוד · שורה 93 בגיליון |
| התראה על מילה חוזרת בתחילת שורות | `spec:break.stackedWordsWarning` | `break.stackedWordsWarning(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 94 בגיליון |
| סוג מירכאות | `spec:typo.quotes` | `typo.quotes(…)` | משפיע על העימוד · ״ (עברי) / " (לועזי) · שורה 167 בגיליון |
| סוג גרש | `spec:typo.geresh` | `typo.geresh(…)` | משפיע על העימוד · ׳ (עברי) / ' (לועזי) · שורה 168 בגיליון |
| מקף | `spec:typo.maqaf` | `typo.maqaf(…)` | משפיע על העימוד · ־ (עברי) / - (לועזי) · שורה 169 בגיליון |
| החלפות אוטומטיות | `spec:typo.autoReplace` | `typo.autoReplace(…)` | משפיע על העימוד · שורה 170 בגיליון |
| היפוך סוגריים | `spec:typo.mirrorBrackets` | `typo.mirrorBrackets(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · אוטומטי / ידני · שורה 173 בגיליון |
| גופן חלופי ללועזית וספרות | `spec:typo.fallbackFont` | `typo.fallbackFont(…)` | משפיע על העימוד · שורה 174 בגיליון |
| גופן | `spec:dh.font` | `dh.font(…)` | משפיע על העימוד · שורה 257 בגיליון |
| גודל | `spec:dh.size` | `dh.size(…)` | משפיע על העימוד · שורה 258 בגיליון |
| עובי | `spec:dh.weight` | `dh.weight(…)` | משפיע על העימוד · רגיל / מודגש · שורה 259 בגיליון |
| סימן סיום | `spec:dh.endMark` | `dh.endMark(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · נקודה / נקודתיים / וכו׳ / ללא · שורה 260 בגיליון |
| פתיחת שורה חדשה לכל דיבור | `spec:dh.newLine` | `dh.newLine(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 262 בגיליון |
| מקסימום מילים לפני קיצור | `spec:dh.maxWords` | `dh.maxWords(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 263 בגיליון |
| הפרדה בין דיבורים | `spec:dh.separator` | `dh.separator(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · רווח / נקודה / סמל / שורה ריקה · שורה 264 בגיליון |
| פירוש משולב - סגנון טקסט יסוד | `spec:mix.baseStyle` | `mix.baseStyle(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · מודגש / רגיל / גופן אחר · שורה 268 בגיליון |
| פירוש משולב - סגנון ביאור | `spec:mix.explanationStyle` | `mix.explanationStyle(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · רגיל / גודל אחר · שורה 269 בגיליון |
| מצב תצוגה | `spec:mix.displayMode` | `mix.displayMode(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · נקי / משולב · שורה 270 בגיליון |
| רמת ניקוד | `spec:gemara.niqqudLevel` | `gemara.niqqudLevel(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · מלא / חלקי / ללא · שורה 272 בגיליון |
| פיסוק | `spec:gemara.punctuation` | `gemara.punctuation(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 273 בגיליון |
| חלוקה לפסקאות | `spec:gemara.paragraphs` | `gemara.paragraphs(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 274 בגיליון |
| כותרות צד | `spec:gemara.sideHeadings` | `gemara.sideHeadings(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 276 בגיליון |
| פתיחת ראשי תיבות | `spec:gemara.abbrevMode` | `gemara.abbrevMode(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · השארה / פתיחה מלאה / בסוגריים / בשוליים · שורה 277 בגיליון |
| רשימת קיצורים שאסור לפתוח | `spec:gemara.abbrevExceptions` | `gemara.abbrevExceptions(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 278 בגיליון |
| מיקום מספר סעיף | `spec:code.seifNumPosition` | `code.seifNumPosition(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · בתוך הטקסט / בשוליים · שורה 281 בגיליון |
| סעיף בשורה חדשה | `spec:code.seifNewLine` | `code.seifNewLine(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 282 בגיליון |
| כותרת ״ובו X סעיפים״ | `spec:code.seifCountHeader` | `code.seifCountHeader(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 283 בגיליון |
| סדר נושאי כלים | `spec:code.commentaryOrder` | `code.commentaryOrder(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 284 בגיליון |
| פורמט ס״ק | `spec:code.sakFormat` | `code.sakFormat(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · אותיות / ספרות / סוגריים · שורה 285 בגיליון |
| מיקום שער הציון | `spec:code.shaarHatziyunPosition` | `code.shaarHatziyunPosition(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · מתחת למשנה ברורה / סוף סימן · שורה 286 בגיליון |
| סדר מפרשי הרמב״ם | `spec:code.rambamCommentaryOrder` | `code.rambamCommentaryOrder(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 288 בגיליון |
| מיקום מספר משנה | `spec:code.mishnaNumPosition` | `code.mishnaNumPosition(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · בתוך הטקסט / בשוליים / כותרת · שורה 289 בגיליון |
| מיקום פירוש הרע״ב | `spec:code.bartenuraPosition` | `code.bartenuraPosition(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · מתחת לכל משנה / סוף פרק · שורה 290 בגיליון |
| תצוגה | `spec:divine.display` | `divine.display(…)` | משפיע על העימוד · ה׳ / ד׳ / ה״ / יקוק / אלקים / מלא · שורה 309 בגיליון |
| הגדרה נפרדת לפי זרם | `spec:divine.perStream` | `divine.perStream(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 310 בגיליון |
| איסור שבירה בין שורות ועמודים | `spec:divine.noBreak` | `divine.noBreak(…)` | משפיע על העימוד · שורה 311 בגיליון |
| מילות פתיחה מודגשות | `spec:para.openingWords` | `para.openingWords(…)` | משפיע על העימוד · כתר |
| הגדלת מילות הפתיחה | `spec:para.openingWordsScale` | `para.openingWordsScale(…)` | משפיע על העימוד · כתר |
| רוחב החלון (במילים) | `spec:para.chalonWords` | `para.chalonWords(…)` | משפיע על העימוד · כתר |
| שורות בחלון | `spec:para.chalonLines` | `para.chalonLines(…)` | משפיע על העימוד · כתר |
| ביטויי מפתח בגמרא במודגש (תנו רבנן, אמר רבא, מתני׳, גמ׳) | `spec:gemara.keyPhrasesBold` | `gemara.keyPhrasesBold(…)` | משפיע על העימוד · כתר |
| קו תחתון לדיבור המתחיל | `spec:dh.underline` | `dh.underline(…)` | משפיע על העימוד · כתר |

## 35. מפרט הספר 3 — ריווח

ריווח שורות, רווח בין פסקאות, בין מילים ובין אותיות, מילוי שורה.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| מרווח שורות | `spec:char.leading` | `char.leading(…)` | משפיע על העימוד · שורה 22 בגיליון |
| ריווח אותיות | `spec:char.tracking` | `char.tracking(…)` | משפיע על העימוד · שורה 23 בגיליון |
| תוספת מרווח שורות כשיש ניקוד | `spec:marks.extraLeading` | `marks.extraLeading(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 43 בגיליון |
| רווח לפני פסקה | `spec:para.spaceBefore` | `para.spaceBefore(…)` | משפיע על העימוד · שורה 54 בגיליון |
| רווח אחרי פסקה | `spec:para.spaceAfter` | `para.spaceAfter(…)` | משפיע על העימוד · שורה 55 בגיליון |
| רווח בין מילים - מינימום | `spec:just.wordSpaceMin` | `just.wordSpaceMin(…)` | משפיע על העימוד · שורה 69 בגיליון |
| רווח בין מילים - רצוי | `spec:just.wordSpaceDesired` | `just.wordSpaceDesired(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 70 בגיליון |
| רווח בין מילים - מקסימום | `spec:just.wordSpaceMax` | `just.wordSpaceMax(…)` | משפיע על העימוד · שורה 71 בגיליון |
| רווח בין אותיות - מינימום | `spec:just.letterSpaceMin` | `just.letterSpaceMin(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 72 בגיליון |
| רווח בין אותיות - רצוי | `spec:just.letterSpaceDesired` | `just.letterSpaceDesired(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 73 בגיליון |
| רווח בין אותיות - מקסימום | `spec:just.letterSpaceMax` | `just.letterSpaceMax(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 74 בגיליון |
| אותיות מותרות למתיחה | `spec:just.stretchLetters` | `just.stretchLetters(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 78 בגיליון |
| מתיחה מקסימלית לאות | `spec:just.maxStretch` | `just.maxStretch(…)` | משפיע על העימוד · שורה 79 בגיליון |
| מספר אותיות מתוחות בשורה | `spec:just.maxStretchPerLine` | `just.maxStretchPerLine(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 80 בגיליון |
| מיקום מועדף למתיחה | `spec:just.stretchPosition` | `just.stretchPosition(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · סוף שורה / מילה אחרונה / כל מקום · שורה 81 בגיליון |
| סדר עדיפות בין שיטות יישור | `spec:just.priority` | `just.priority(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 82 בגיליון |
| יישור שורה עם מילה בודדת | `spec:just.singleWord` | `just.singleWord(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · ימין / מרכז / מיושר · שורה 83 בגיליון |
| מנוע שבירה | `spec:just.composer` | `just.composer(…)` | משפיע על העימוד · שורה אחר שורה / פסקה שלמה · שורה 84 בגיליון |
| קנס הבדל צפיפות בין שורות | `spec:just.fitnessPenalty` | `just.fitnessPenalty(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 85 בגיליון |
| מילוי אנכי - מקסימום תוספת | `spec:stream.featherMax` | `stream.featherMax(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 223 בגיליון |
| מילוי אנכי - סדר עדיפות | `spec:stream.featherPriority` | `stream.featherPriority(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · רווח פסקה / מרווח שורות · שורה 224 בגיליון |
| רווח אופקי בין זרמים | `spec:layout.hGap` | `layout.hGap(…)` | משפיע על העימוד · שורה 231 בגיליון |
| רווח אנכי בין זרמים | `spec:layout.vGap` | `layout.vGap(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 232 בגיליון |
| רווח בין ציונים | `spec:anchor.stackGap` | `anchor.stackGap(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 254 בגיליון |
| רווח אחרי | `spec:dh.spaceAfter` | `dh.spaceAfter(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 261 בגיליון |
| רווח בין פסקאות | `spec:gemara.paragraphGap` | `gemara.paragraphGap(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 275 בגיליון |

## 36. מפרט הספר 4 — שוליים

שוליים, גלישה, הערות צד ועמודות צד.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| שוליים עליונים | `spec:margin.top` | `margin.top(…)` | משפיע על העימוד · שורה 4 בגיליון |
| שוליים תחתונים | `spec:margin.bottom` | `margin.bottom(…)` | משפיע על העימוד · שורה 5 בגיליון |
| שוליים פנימיים | `spec:margin.inside` | `margin.inside(…)` | משפיע על העימוד · שורה 6 בגיליון |
| שוליים חיצוניים | `spec:margin.outside` | `margin.outside(…)` | משפיע על העימוד · שורה 7 בגיליון |
| גלישה (Bleed) | `spec:page.bleed` | `page.bleed(…)` | משפיע על העימוד · שורה 10 בגיליון |
| שטח סימונים (Slug) | `spec:page.slug` | `page.slug(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 11 בגיליון |
| צד | `spec:sidenotes.side` | `sidenotes.side(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · פנימי / חיצוני / ימין / שמאל · שורה 119 בגיליון |
| רוחב | `spec:sidenotes.width` | `sidenotes.width(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 120 בגיליון |
| מרווח מהטקסט | `spec:sidenotes.gap` | `sidenotes.gap(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 121 בגיליון |
| יישור לשורת העוגן | `spec:sidenotes.alignToAnchor` | `sidenotes.alignToAnchor(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 122 בגיליון |
| טיפול בהתנגשויות | `spec:sidenotes.collision` | `sidenotes.collision(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · דחיפה למטה / הקטנה / התראה · שורה 123 בגיליון |
| עמודות צד (עין משפט ומסורת הש״ס) | `spec:layout.sideColumns` | `layout.sideColumns(…)` | משפיע על העימוד · שורה 245 בגיליון |

## 37. מפרט הספר 5 — כותרת עליונה

סוג הכותרת הרצה, תוכנה, מיקומה וכותרות הפרקים.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| תוכן כותרת רצה | `spec:header.content` | `header.content(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 132 בגיליון |
| מיקום כותרת רצה | `spec:header.position` | `header.position(…)` | משפיע על העימוד · מחולק ימין שמאל / מחובר · שורה 133 בגיליון |
| תוכן שונה לימין ולשמאל | `spec:header.mirror` | `header.mirror(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 134 בגיליון |
| הסתרה בעמוד ראשון של פרק | `spec:header.hideOnFirst` | `header.hideOnFirst(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 135 בגיליון |
| הסתרה בעמוד ריק | `spec:header.hideOnBlank` | `header.hideOnBlank(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 136 בגיליון |
| קו מתחת לכותרת | `spec:header.rule` | `header.rule(…)` | משפיע על העימוד · שורה 137 בגיליון |
| סגנון לכל רמת כותרת | `spec:heading.levelStyles` | `heading.levelStyles(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 138 בגיליון |
| עמוד חדש לפי רמה | `spec:heading.newPageLevels` | `heading.newPageLevels(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 139 בגיליון |
| כותרת סימן | `spec:code.simanHeader` | `code.simanHeader(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 279 בגיליון |
| כותרות הלכות ופרקים ברמב״ם | `spec:code.rambamHeaders` | `code.rambamHeaders(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 287 בגיליון |
| תוכן בש״ס | `spec:theader.shas` | `theader.shas(…)` | משפיע על העימוד · מסכת / פרק / דף ועמוד · שורה 291 בגיליון |
| שם הפרק | `spec:theader.perekName` | `theader.perekName(…)` | משפיע על העימוד · שורה 292 בגיליון |
| טווח סימנים וסעיפים בעמוד | `spec:theader.simanRange` | `theader.simanRange(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 293 בגיליון |
| תוכן בחומש | `spec:theader.chumash` | `theader.chumash(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · ספר / פרשה / פרק ופסוק · שורה 294 בגיליון |
| שם החיבור מול שם הספר הנלמד | `spec:theader.workVsBase` | `theader.workVsBase(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 295 בגיליון |
| כותרת עליונה פעילה | `spec:header.on` | `header.on(…)` | משפיע על העימוד · כתר |
| סוג הכותרת | `spec:header.type` | `header.type(…)` | משפיע על העימוד · שם הספר / שם הפרק / הפרשה / שם הספר מחולק, הנושא באמצע / כותרת וילנא · כתר |
| גופן הכותרת | `spec:header.font` | `header.font(…)` | משפיע על העימוד · כתר |
| גודל הכותרת ביחס לגוף | `spec:header.size` | `header.size(…)` | משפיע על העימוד · כתר |
| טקסט קבוע באמצע | `spec:header.centerText` | `header.centerText(…)` | משפיע על העימוד · כתר |

## 38. מפרט הספר 6 — כותרת תחתונה

שורת התחתית, מילת קישור ותוכן תחתון.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| כותרת תחתונה פעילה | `spec:footer.on` | `footer.on(…)` | משפיע על העימוד · כתר |
| איסור מוחלט על שורות יתומות ואלמנות | `spec:page.strictWidows` | `page.strictWidows(…)` | משפיע על העימוד · כתר |
| מילת קישור (השומר) בתחתית | `spec:footer.catchword` | `footer.catchword(…)` | משפיע על העימוד · כתר |
| גובה רצועת התחתית | `spec:footer.bandHeight` | `footer.bandHeight(…)` | משפיע על העימוד · כתר |
| טקסט בתחתית | `spec:footer.text` | `footer.text(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |
| קו מעל התחתית | `spec:footer.rule` | `footer.rule(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |

## 39. מפרט הספר 7 — הערות שוליים

הערות, סימני הפניה ועוגנים, מראי מקומות והגהות.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| מספר סדרות הערות | `spec:notes.seriesCount` | `notes.seriesCount(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 105 בגיליון |
| סדר הופעת הסדרות | `spec:notes.seriesOrder` | `notes.seriesOrder(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 106 בגיליון |
| פורמט מספור לסדרה | `spec:notes.numberFormat` | `notes.numberFormat(…)` | משפיע על העימוד · אותיות / ספרות / כוכביות / גימטריה · שורה 107 בגיליון |
| איפוס מספור | `spec:notes.restart` | `notes.restart(…)` | משפיע על העימוד · עמוד / פרק / סימן / ללא · שורה 108 בגיליון |
| סימן הפניה - גודל | `spec:notes.refSize` | `notes.refSize(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 109 בגיליון |
| סימן הפניה - הגבהה | `spec:notes.refRaise` | `notes.refRaise(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 110 בגיליון |
| סימן הפניה - גופן | `spec:notes.refFont` | `notes.refFont(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 111 בגיליון |
| גופן טקסט ההערה | `spec:notes.textFont` | `notes.textFont(…)` | משפיע על העימוד · שורה 112 בגיליון |
| פריסת הערות | `spec:notes.layout` | `notes.layout(…)` | משפיע על העימוד · עמודה / 2 / 3 / פסקה רציפה · שורה 113 בגיליון |
| קו מפריד | `spec:notes.separator` | `notes.separator(…)` | משפיע על העימוד · שורה 114 בגיליון |
| רווח מעל ההערות | `spec:notes.spaceAbove` | `notes.spaceAbove(…)` | משפיע על העימוד · שורה 115 בגיליון |
| פיצול הערה בין עמודים | `spec:notes.allowSplit` | `notes.allowSplit(…)` | משפיע על העימוד · שורה 116 בגיליון |
| מינימום שורות לפני פיצול | `spec:notes.minLinesBeforeSplit` | `notes.minLinesBeforeSplit(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 117 בגיליון |
| שטח מקסימלי להערות | `spec:notes.maxArea` | `notes.maxArea(…)` | משפיע על העימוד · שורה 118 בגיליון |
| סדר מדורים בתחתית הדף | `spec:layout.bottomSectionsOrder` | `layout.bottomSectionsOrder(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 246 בגיליון |
| סוג ציון לכל מפרש | `spec:anchor.markerType` | `anchor.markerType(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · אות / מספר / כוכבית / עיגול / סמל / סוגי מספור לכל מפרש · שורה 247 בגיליון |
| סוגריים לכל מפרש | `spec:anchor.brackets` | `anchor.brackets(…)` | משפיע על העימוד · ( ) / [ ] / < > / { } / ללא · שורה 248 בגיליון |
| גודל ציון | `spec:anchor.size` | `anchor.size(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 249 בגיליון |
| הגבהת ציון | `spec:anchor.raise` | `anchor.raise(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 250 בגיליון |
| גופן ציון | `spec:anchor.font` | `anchor.font(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 251 בגיליון |
| מיקום ציון | `spec:anchor.position` | `anchor.position(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · לפני המילה / אחרי המילה · שורה 252 בגיליון |
| סדר ציונים על אותה מילה | `spec:anchor.stackOrder` | `anchor.stackOrder(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 253 בגיליון |
| איפוס מספור | `spec:anchor.restart` | `anchor.restart(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · סימן / דף / פרק / משנה · שורה 255 בגיליון |
| ציון בשוליים במקום בטקסט | `spec:anchor.inMargin` | `anchor.inMargin(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 256 בגיליון |
| פורמט הפניה | `spec:ref.format` | `ref.format(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · ברכות ב א / ברכות ב. / (ברכות דף ב ע״א) · שורה 299 בגיליון |
| מיקום | `spec:ref.position` | `ref.position(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · סוגריים בטקסט / שוליים / הערות · שורה 300 בגיליון |
| גופן וגודל | `spec:ref.font` | `ref.font(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 301 בגיליון |
| מספור שורות בשוליים | `spec:ref.lineNumbers` | `ref.lineNumbers(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כל 5 / כל 10 / ללא · שורה 302 בגיליון |
| סימון הגהה בטקסט | `spec:hagah.mark` | `hagah.mark(…)` | משפיע על העימוד · ללא / [ ] מרובעים / ( ) עגולים / { } מסולסלים / כוכבית * · שורה 303 בגיליון |
| סימון מחיקות | `spec:hagah.deletion` | `hagah.deletion(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · סוגריים עגולים / אחר · שורה 304 בגיליון |
| סימון תוספות | `spec:hagah.addition` | `hagah.addition(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · סוגריים מרובעים / אחר · שורה 305 בגיליון |
| מנגנון חילופי נוסח | `spec:hagah.apparatusMode` | `hagah.apparatusMode(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · לפי שורה / לפי מילה · שורה 306 בגיליון |
| רווח בין מפרש למפרש (זה לצד זה) | `spec:sa.columnGap` | `sa.columnGap(…)` | משפיע על העימוד · כתר |
| רווח בין מפרש למפרש (זה מעל זה) | `spec:sa.bandGap` | `sa.bandGap(…)` | משפיע על העימוד · כתר |
| גודל ההערות | `spec:notes.size` | `notes.size(…)` | משפיע על העימוד · כתר |
| מיקום ההערות | `spec:notes.placement` | `notes.placement(…)` | משפיע על העימוד · תחתית העמוד / מתחת לטקסט · כתר |
| אורך קו ההפרדה (אחוז מרוחב הטור) | `spec:notes.separatorLength` | `notes.separatorLength(…)` | משפיע על העימוד · כתר |
| גודל ההגהה ביחס לטקסט | `spec:hagah.scale` | `hagah.scale(…)` | משפיע על העימוד · כתר |

## 40. מפרט הספר 8 — הקדמה

עמודי ההקדמה וההקדשות.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| הקדשות ונדבות | `spec:special.dedications` | `special.dedications(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 316 בגיליון |
| ההקדמה בעמודים משלה | `spec:hakdama.ownPages` | `hakdama.ownPages(…)` | כך המנוע עושה תמיד · כתר |
| ההקדמה בטור אחד ברוחב מלא | `spec:hakdama.fullWidth` | `hakdama.fullWidth(…)` | כך המנוע עושה תמיד · כתר |
| הכותרת בראש ההקדמה | `spec:hakdama.title` | `hakdama.title(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |
| בלי מספר עמוד בהקדמה; המספור מתחיל אחריה | `spec:hakdama.noFolio` | `hakdama.noFolio(…)` | משפיע על העימוד · כתר |
| גודל האות בהקדמה | `spec:hakdama.fontSize` | `hakdama.fontSize(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |

## 41. מפרט הספר 9 — הסכמות

עמודי ההסכמות.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| פריסת הסכמות | `spec:special.haskamot` | `special.haskamot(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 315 בגיליון |
| כל הסכמה בעמוד משלה | `spec:haskama.pagePerHaskama` | `haskama.pagePerHaskama(…)` | כך המנוע עושה תמיד · כתר |
| הסכמה מכווצת כדי להיכנס לעמוד אחד | `spec:haskama.fitOnePage` | `haskama.fitOnePage(…)` | כך המנוע עושה תמיד · כתר |
| הקטנה מרבית של הסכמה | `spec:haskama.minScale` | `haskama.minScale(…)` | כך המנוע עושה תמיד · כתר |
| הכותרת בראש ההסכמות | `spec:haskama.title` | `haskama.title(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |

## 42. מפרט הספר 10 — מפתחות ותוכן

תוכן העניינים, מפתחות ולוחות.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| מפתח מקורות | `spec:special.indexSources` | `special.indexSources(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 317 בגיליון |
| מפתח עניינים | `spec:special.indexTopics` | `special.indexTopics(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 318 בגיליון |
| מפתח שמות | `spec:special.indexNames` | `special.indexNames(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 319 בגיליון |
| לוח ראשי תיבות | `spec:special.abbrevTable` | `special.abbrevTable(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 320 בגיליון |
| לוח חלוקת דפים | `spec:special.dafTable` | `special.dafTable(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 321 בגיליון |
| תוכן העניינים | `spec:special.toc` | `special.toc(…)` | משפיע על העימוד · שורה 322 בגיליון |
| מקום המפתחות | `spec:index.position` | `index.position(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · סוף הספר / תחילת הספר · כתר |

## 43. מפרט הספר 11 — עמוד שער

השער הראשי של הספר.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| עמוד שער פעיל | `spec:title.on` | `title.on(…)` | משפיע על העימוד · כתר |
| שם הספר בשער | `spec:title.text` | `title.text(…)` | משפיע על העימוד · כתר |
| כותרת משנה | `spec:title.subtitle` | `title.subtitle(…)` | משפיע על העימוד · כתר |
| המחבר | `spec:title.author` | `title.author(…)` | משפיע על העימוד · כתר |
| הוצאה | `spec:title.publisher` | `title.publisher(…)` | משפיע על העימוד · כתר |
| שנה | `spec:title.year` | `title.year(…)` | משפיע על העימוד · כתר |
| מסגרת השער | `spec:title.border` | `title.border(…)` | משפיע על העימוד · ללא / כפולה / מעוטרת / סלסולים ונקודות / פינות פיליגרן / רצועת תחרה / קרטוש אליפטי · כתר |

## 44. מפרט הספר 12 — שער פנימי

שער פנימי לפני גוף הספר.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| שער פנימי | `spec:innerTitle.on` | `innerTitle.on(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |
| טקסט השער הפנימי | `spec:innerTitle.text` | `innerTitle.text(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |
| מסגרת השער הפנימי | `spec:innerTitle.border` | `innerTitle.border(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · ללא / כמו השער הראשי / פינות מסולסלות · כתר |

## 45. מפרט הספר 13 — עמוד קרדיטים אחורי

פרטי הדפוס, זכויות ותודות בסוף הספר.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| עמוד קרדיטים בסוף הספר | `spec:credits.on` | `credits.on(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |
| הדפוס | `spec:credits.printer` | `credits.printer(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |
| זכויות יוצרים | `spec:credits.rights` | `credits.rights(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |
| תודות | `spec:credits.thanks` | `credits.thanks(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |
| להשגת הספר / יצירת קשר | `spec:credits.contact` | `credits.contact(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · כתר |

## 46. מפרט הספר 14 — שדרה

השדרה והכריכה המלאה להדפסה.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| כריכה מלאה להדפסה | `spec:spine.cover` | `spine.cover(…)` | משפיע על העימוד · כתר |
| רוחב השדרה | `spec:spine.width` | `spine.width(…)` | משפיע על העימוד · כתר |
| טקסט השדרה | `spec:spine.text` | `spine.text(…)` | משפיע על העימוד · כתר |
| עובי נייר לדף (לחישוב השדרה) | `spec:spine.caliper` | `spine.caliper(…)` | משפיע על העימוד · כתר |
| טקסט הכריכה האחורית | `spec:spine.backText` | `spine.backText(…)` | משפיע על העימוד · כתר |

## 47. מפרט הספר 15 — מספור עמודים

סוג המספור, דף ועמוד, מיקום ותחילת המספור.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| מספר עמוד התחלתי | `spec:doc.startPage` | `doc.startPage(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 17 בגיליון |
| צד עמוד התחלתי | `spec:doc.startSide` | `doc.startSide(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · זוגי / אי-זוגי · שורה 18 בגיליון |
| סוג מספור | `spec:num.style` | `num.style(…)` | משפיע על העימוד · אותיות / ספרות · שורה 124 בגיליון |
| גרש וגרשיים | `spec:num.geresh` | `num.geresh(…)` | משפיע על העימוד · שורה 125 בגיליון |
| כתיב 15 ו-16 | `spec:num.tetVav` | `num.tetVav(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · ט״ו ט״ז / י״ה י״ו · שורה 126 בגיליון |
| תצוגת אלפים | `spec:num.thousands` | `num.thousands(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · ה׳תשפ״ז / תשפ״ז · שורה 127 בגיליון |
| מיקום מספר עמוד | `spec:num.pagePosition` | `num.pagePosition(…)` | משפיע על העימוד · למעלה, בחוץ / למעלה, באמצע / למעלה, בפנים / למטה, באמצע / למטה, בחוץ / מוסתר · שורה 128 בגיליון |
| גופן מספר עמוד | `spec:num.pageFont` | `num.pageFont(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 129 בגיליון |
| סגנון מספור לפי רמה | `spec:num.levelStyles` | `num.levelStyles(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 131 בגיליון |
| פורמט דף ועמוד | `spec:tnum.dafFormat` | `tnum.dafFormat(…)` | משפיע על העימוד · ב ע״א / ב. ב: / אותיות / ספרות · שורה 296 בגיליון |
| מיקום ציון הדף | `spec:tnum.dafPosition` | `tnum.dafPosition(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · ראש העמוד / שוליים / כותרת · שורה 297 בגיליון |
| מספור כפול (מקורי ופנימי) | `spec:tnum.dual` | `tnum.dual(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 298 בגיליון |
| מספרי עמודים פעילים | `spec:num.on` | `num.on(…)` | משפיע על העימוד · כתר |
| קידומת "דף" | `spec:num.dafPrefix` | `num.dafPrefix(…)` | משפיע על העימוד · כתר |
| הדף הראשון | `spec:num.startDaf` | `num.startDaf(…)` | משפיע על העימוד · כתר |

## 48. מפרט הספר 16 — עיצובים

מסגרות, עיטורים, מפרידים ותיבת המילה הראשונה.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| קו מעל הפסקה | `spec:para.ruleAbove` | `para.ruleAbove(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 60 בגיליון |
| קו מתחת לפסקה | `spec:para.ruleBelow` | `para.ruleBelow(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 61 בגיליון |
| הצללה | `spec:para.shading` | `para.shading(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 62 בגיליון |
| מסגרת | `spec:para.border` | `para.border(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 63 בגיליון |
| קישוט סביב מספר עמוד | `spec:num.pageDecoration` | `num.pageDecoration(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · העלאת עיצוב / בחירה מהממשק / ללא · שורה 130 בגיליון |
| קו מפריד בין זרמים | `spec:layout.separator` | `layout.separator(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 233 בגיליון |
| פתיחה - גודל מילה ראשונה | `spec:layout.openingWordSize` | `layout.openingWordSize(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 239 בגיליון |
| פתיחה - מסגרת או קישוט | `spec:layout.openingFrame` | `layout.openingFrame(…)` | משפיע על העימוד · ללא / מסגרת / קישוט · שורה 240 בגיליון |
| פתיחה - גובה בשורות | `spec:layout.openingLines` | `layout.openingLines(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 241 בגיליון |
| פתיחה - מילה מוגדלת בפירושים | `spec:layout.commentaryOpening` | `layout.commentaryOpening(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 242 בגיליון |
| מסגרת המילה הראשונה | `spec:design.firstWordFrame` | `design.firstWordFrame(…)` | משפיע על העימוד · פשוטה / כפולה מעוטרת / סלסולים ונקודות / פינות פיליגרן / רצועת תחרה / קרטוש אליפטי / פינות מסולסלות · כתר |
| קו בין הטורים | `spec:design.columnRule` | `design.columnRule(…)` | משפיע על העימוד · כתר |
| מפריד בין פסקאות | `spec:design.paragraphSeparator` | `design.paragraphSeparator(…)` | משפיע על העימוד · ללא / קו דק / מעוין / קו כפול / מסולסל · כתר |

## 49. מפרט הספר · — ייצוא ובקרה

הגדרות PDF, בדיקות לפני הדפסה וייבוא.

| שם | מזהה | מחרוזת תכונה | מה זה עושה |
|---|---|---|---|
| תקן PDF | `spec:output.pdfStandard` | `output.pdfStandard(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · PDF / X-1a / PDF / X-4 / PDF / A · שורה 186 בגיליון |
| רזולוציית תמונות | `spec:output.resolution` | `output.resolution(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 187 בגיליון |
| דחיסת תמונות | `spec:output.compression` | `output.compression(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 188 בגיליון |
| הטמעת גופנים | `spec:output.fontEmbed` | `output.fontEmbed(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · מלאה / חלקית · שורה 189 בגיליון |
| סימני חיתוך | `spec:output.cropMarks` | `output.cropMarks(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 190 בגיליון |
| סימני גלישה | `spec:output.bleedMarks` | `output.bleedMarks(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 191 בגיליון |
| סימני רישום | `spec:output.registrationMarks` | `output.registrationMarks(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 192 בגיליון |
| פס צבעים | `spec:output.colorBars` | `output.colorBars(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 193 בגיליון |
| טווח עמודים | `spec:output.pageRange` | `output.pageRange(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 194 בגיליון |
| עמודים או כפולות | `spec:output.spreads` | `output.spreads(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · עמודים / כפולות · שורה 195 בגיליון |
| הדפסה מרובת עמודים (Imposition) | `spec:output.imposition` | `output.imposition(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 196 בגיליון |
| קישורים פנימיים | `spec:output.hyperlinks` | `output.hyperlinks(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 198 בגיליון |
| מטא-דאטה | `spec:output.metadata` | `output.metadata(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 199 בגיליון |
| התראה על טקסט גולש | `spec:preflight.overset` | `preflight.overset(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 200 בגיליון |
| התראה על חריגה ממגבלות יישור | `spec:preflight.justViolation` | `preflight.justViolation(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 201 בגיליון |
| התראה על גליפים חסרים | `spec:preflight.missingGlyphs` | `preflight.missingGlyphs(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 202 בגיליון |
| התראה על פירוש רחוק מהעוגן | `spec:preflight.anchorDistance` | `preflight.anchorDistance(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 203 בגיליון |
| סימון שורות מרווחות | `spec:preflight.highlightLoose` | `preflight.highlightLoose(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 204 בגיליון |
| מיפוי תגיות לסגנונות | `spec:import.tagMap` | `import.tagMap(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 206 בגיליון |
| נרמול Unicode | `spec:import.normalize` | `import.normalize(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · NFC / מותאם · שורה 207 בגיליון |
| כללי ניקוי | `spec:import.cleanup` | `import.cleanup(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 208 בגיליון |
| חיפוש והחלפה GREP | `spec:import.grep` | `import.grep(…)` | נשמר עם הספר, עוד לא משפיע על העימוד · שורה 209 בגיליון |
| טקסט שחור 100% K עם הדפסת־על (overprint) | `spec:output.textBlack` | `output.textBlack(…)` | משפיע על העימוד · כתר |
| אזהרה כשאזור ההערות גדול מהמותר | `spec:preflight.notesArea` | `preflight.notesArea(…)` | כך המנוע עושה תמיד · כתר |
| אזהרה על שורה בודדת בתחתית טור | `spec:preflight.lonelyLine` | `preflight.lonelyLine(…)` | כך המנוע עושה תמיד · כתר |

## 50. ידע עימוד מובנה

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
