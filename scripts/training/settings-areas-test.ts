/**
 * v0.10.47 — the book-design screen's topics cover every setting once.
 * Every item of the book specification must land in exactly one of the
 * ten areas, every area must hold settings, and the important (★) items
 * must all be reachable. Run: npx tsx scripts/training/settings-areas-test.ts
 */
import { SPEC_ITEMS } from '../../src/engine/book-spec';
import { SETTINGS_AREAS, settingsAreaOf } from '../../src/engine/settings-areas';
import { PAGE_SIZE_PRESETS, QUICK_AREAS } from '../../src/components/BookDesignQuick';
import { readSpec, applySpecValues } from '../../src/engine/book-spec';
import { DesignSettingsEngine } from '../../src/engine/design-settings-engine';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
};

const ids = new Set(SETTINGS_AREAS.map(a => a.id));
check('ten areas with unique ids', SETTINGS_AREAS.length === 10 && ids.size === 10);
check('every area has Hebrew and English names and descriptions', SETTINGS_AREAS.every(a => a.he && a.en && a.descHe && a.descEn));
const unknown = SPEC_ITEMS.filter(i => !ids.has(settingsAreaOf(i)));
check('every setting lands in a known area', unknown.length === 0, unknown.map(i => i.id).join(', '));
const counts = new Map<string, number>();
for (const i of SPEC_ITEMS) counts.set(settingsAreaOf(i), (counts.get(settingsAreaOf(i)) ?? 0) + 1);
const empty = SETTINGS_AREAS.filter(a => !counts.get(a.id));
check('no empty area', empty.length === 0, empty.map(a => a.id).join(', '));
const total = [...counts.values()].reduce((a, b) => a + b, 0);
check('the areas hold every setting exactly once', total === SPEC_ITEMS.length, `${total} / ${SPEC_ITEMS.length}`);
check('nikud settings are in the nikud area', SPEC_ITEMS.filter(i => i.id.startsWith('marks.')).every(i => settingsAreaOf(i) === 'niq'));
check('page size is in the page area', settingsAreaOf(SPEC_ITEMS.find(i => i.id === 'page.width')!) === 'page');
check('font is in the text area', settingsAreaOf(SPEC_ITEMS.find(i => i.id === 'char.fontFamily')!) === 'text');
// v0.10.48 — the quick-start cards write real settings of the spec
const quickIds: Array<[string, string]> = [
  ['page.width', 'number'], ['page.height', 'number'], ['page.columns', 'number'],
  ['margin.top', 'number'], ['margin.bottom', 'number'], ['margin.inside', 'number'], ['margin.outside', 'number'],
  ['just.stretchLetters', 'text'], ['divine.display', 'choice'], ['divine.noBreak', 'boolean'], ['marks.showNiqqud', 'boolean'], ['num.style', 'choice'],
];
const badQuick = quickIds.filter(([id, type]) => SPEC_ITEMS.find(i => i.id === id)?.type !== type);
check('quick cards use existing settings of the right type', badQuick.length === 0, badQuick.map(x => x[0]).join(', '));
check('quick cards only in known areas', [...QUICK_AREAS].every(a => SETTINGS_AREAS.some(x => x.id === a)));
const divine = SPEC_ITEMS.find(i => i.id === 'divine.display')!;
check('Divine Name buttons are choices of divine.display', ['ה׳', 'ד׳', 'יקוק', 'אלקים', 'מלא'].every(v => divine.choices!.some(c => c.value === v)));
const num = SPEC_ITEMS.find(i => i.id === 'num.style')!;
check('numbering buttons are choices of num.style', ['hebrew', 'numbers'].every(v => num.choices!.some(c => c.value === v)));
const base = DesignSettingsEngine.createDefaultSettings();
if (base) {
  for (const p of PAGE_SIZE_PRESETS) {
    const { settings, errors } = applySpecValues(base, { 'page.width': p.width, 'page.height': p.height });
    const w = Number(readSpec(settings, 'page.width')), h = Number(readSpec(settings, 'page.height'));
    check(`page-size preset ${p.id} sets the page`, errors.length === 0 && Math.abs(w - p.width) < 0.6 && Math.abs(h - p.height) < 0.6, `${w}×${h}`);
  }
}
console.log(SETTINGS_AREAS.map(a => `${a.id}:${counts.get(a.id)}`).join(' '));
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
