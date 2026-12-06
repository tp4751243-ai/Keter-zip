/**
 * v0.10.42 — every book-spec setting is in exactly one design-panel tab
 * (the sixteen category pills were split into the type tabs; nothing may
 * be lost), and the book type is locked in the editor.
 *
 *   npx tsx scripts/training/settings-tabs-test.ts
 */
import { SPEC_ITEMS, readSpec } from '../../src/engine/book-spec';
import { SETTINGS_TABS, BOOK_TYPE_LOCKED_SPEC_IDS, tabItems, tabForSpecItem, ALL_SPEC_CATEGORY_IDS, tabsForCategory } from '../../src/engine/settings-tabs';
import { DesignSettingsEngine, applyValidatedAiAction } from '../../src/engine/design-settings-engine';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};

const seen = new Map<string, string[]>();
for (const t of SETTINGS_TABS) for (const it of tabItems(t.id)) seen.set(it.id, [...(seen.get(it.id) ?? []), t.id]);
const missing = SPEC_ITEMS.filter(it => !seen.has(it.id)).map(it => it.id);
const twice = [...seen].filter(([, tabs]) => tabs.length > 1).map(([id, tabs]) => `${id} in ${tabs.join('+')}`);
check(`all ${SPEC_ITEMS.length} settings are in a tab`, missing.length === 0, missing.slice(0, 10).join(', '));
check('no setting is in two tabs', twice.length === 0, twice.slice(0, 10).join(', '));
check('every category is reachable from a tab', ALL_SPEC_CATEGORY_IDS.every(c => tabsForCategory(c).length > 0),
  ALL_SPEC_CATEGORY_IDS.filter(c => tabsForCategory(c).length === 0).join(', '));
check('the letters go to "Letters and font"', tabForSpecItem('char.fontFamily') === 'typography' && tabForSpecItem('char.fontSize') === 'typography');
check('paragraph alignment goes to "Paragraph and spacing"', tabForSpecItem('para.align') === 'paragraph');
check('page width goes to "Page and margins"', tabForSpecItem('page.width') === 'page_geometry');
check('text streams go to "Gemara and commentaries"', SPEC_ITEMS.filter(i => i.id.startsWith('stream.') && i.category === 'page_layout').every(i => tabForSpecItem(i.id) === 'rav_text'));
check('haskamos go to "Title page"', SPEC_ITEMS.filter(i => i.category === 'haskama').every(i => tabForSpecItem(i.id) === 'title_page'));
check('export checks go to "Book features"', SPEC_ITEMS.filter(i => i.category === 'export').every(i => tabForSpecItem(i.id) === 'features'));
check('the page engine is locked in the editor', BOOK_TYPE_LOCKED_SPEC_IDS.has('page.engine'));

// the lock: an AI patch never switches the type
const base = DesignSettingsEngine.createDefaultSettings({ layoutType: 'rav_text' });
const patched = applyValidatedAiAction(base, 'update_design_settings', { patch: { layoutType: 'two_column' } });
check('an AI patch cannot switch the book type', !patched || patched.settings.layout.layoutType === 'rav_text');
check('the page engine reads the book type', readSpec(base, 'page.engine') === 'rav_text');

console.log(fails ? `\nSettings tabs: ${fails} failing` : '\nSettings tabs: all pass');
process.exit(fails ? 1 : 0);
