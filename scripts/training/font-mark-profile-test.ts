/**
 * v0.10.66 — per-font mark positioning in ink clearance.
 *   npx tsx scripts/training/font-mark-profile-test.ts
 */
import * as path from 'node:path';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
const FONT_DIR = path.resolve('public/fonts');
for (const [f, fam] of [
  ['FrankRuhlLibre-Regular.ttf', 'Frank Ruhl Libre'],
  ['NotoSerifHebrew-Regular.ttf', 'Noto Serif Hebrew'],
] as const) GlobalFonts.registerFromPath(path.join(FONT_DIR, f), fam);
(globalThis as any).document = { createElement: () => { const c = createCanvas(1, 1) as any; c.setAttribute = () => {}; c.style = {}; return c; } };
import { fontMarkProfile, setFontMarkTuning, markOffsetPt } from '../../src/engine/font-mark-profile';
import { lineInk, requiredPitch } from '../../src/engine/ink-clearance';
import { HarfBuzzShaperEngine } from '../../src/engine/harfbuzz-emulator';
import type { TypesetLine } from '../../src/types/typesetter';

let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};
const line = (text: string, y: number, family = 'Frank Ruhl Libre'): TypesetLine =>
  ({ words: [{ text, width: 30, isSpace: false, fontFamily: family, fontSizePt: 20 }], yBaseline: y, xLeft: 0, xRight: 100, targetWidth: 100, fontSizePt: 20, fontFamily: family, unitId: 'u' } as unknown as TypesetLine);

const fr = fontMarkProfile('Frank Ruhl Libre');
const noto = fontMarkProfile('Noto Serif Hebrew');
check('a font profile is measured from the font', fr.source === 'measured' && fr.aboveEm > fr.letterAscentEm && fr.belowEm > fr.letterDescentEm, JSON.stringify(fr));
check('two fonts get their own profiles', noto.source === 'measured' && (Math.abs(noto.aboveEm - fr.aboveEm) > 0.005 || Math.abs(noto.belowEm - fr.belowEm) > 0.005), `${fr.aboveEm.toFixed(3)}/${noto.aboveEm.toFixed(3)}`);

const pointed = 'בְּרֵאשִׁ֖ית';
const plain = 'בראשית';
setFontMarkTuning(undefined);
const base = lineInk(line(pointed, 100));
const basePlain = lineInk(line(plain, 100));
setFontMarkTuning({ 'Frank Ruhl Libre': { belowEm: 0.1, aboveEm: 0.05 } });
const tuned = lineInk(line(pointed, 100));
const tunedPlain = lineInk(line(plain, 100));
check('a font correction moves the nikud reach of a pointed word', Math.abs(tuned.descent - (base.descent + 2)) < 0.05, `${base.descent.toFixed(2)} → ${tuned.descent.toFixed(2)}`);
check('an unpointed word is not changed', Math.abs(tunedPlain.ascent - basePlain.ascent) < 0.01 && Math.abs(tunedPlain.descent - basePlain.descent) < 0.01);
const other = lineInk(line(pointed, 100, 'Noto Serif Hebrew'));
setFontMarkTuning(undefined);
const otherBase = lineInk(line(pointed, 100, 'Noto Serif Hebrew'));
check('a correction of one font does not change another font', Math.abs(other.descent - otherBase.descent) < 0.01);
const ls = [line(pointed, 100), line(pointed, 120)];
const p0 = requiredPitch(ls);
setFontMarkTuning({ 'Frank Ruhl Libre': { markScalePct: 130 } });
const p1 = requiredPitch(ls);
check('larger marks need a larger line pitch', p1 > p0 + 0.3, `${p0.toFixed(2)} → ${p1.toFixed(2)}`);
setFontMarkTuning(undefined);
check('clearing the corrections restores the measured pitch', Math.abs(requiredPitch(ls) - p0) < 0.01);

// glyph offsets follow the font's profile
const sh = new HarfBuzzShaperEngine(20, 'Frank Ruhl Libre');
const w = sh.shapeWord(pointed);
const qamatsBelow = w.glyphs.find(g => g.codepoint === 0x05B5)!;
check('a vowel below gets the font\'s below offset', Math.abs(qamatsBelow.yOffset - markOffsetPt('Frank Ruhl Libre', 400, 20, 'below')) < 0.01 && qamatsBelow.yOffset > 0);
const tipcha = w.glyphs.find(g => g.codepoint === 0x0596)!;
check('tipcha is placed below the letters', tipcha.yOffset > 0);
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
