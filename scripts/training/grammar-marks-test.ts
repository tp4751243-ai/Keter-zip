/**
 * v0.10.66 — grammar marks (shva na, dagesh chazak, kamatz katan).
 *   npx tsx scripts/training/grammar-marks-test.ts
 */
import { findGrammarMarks, applyGrammarMarks, type GrammarMarkKind } from '../../src/engine/grammar-marks';
let fails = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails++;
};
const kinds = (w: string, k: GrammarMarkKind) => findGrammarMarks(w).filter(m => m.kind === k).length;
// shva na
check('שְׁמַע — shva on the first letter is na', kinds('שְׁמַע', 'shvaNa') === 1);
check('יִשְׁמְרוּ — the second of two shvas is na', kinds('יִשְׁמְרוּ', 'shvaNa') === 1);
check('וַיְהִי — after וַ a letter without its dagesh keeps a sounded shva', kinds('וַיְהִי', 'shvaNa') === 1);
check('לָ֑יְלָה — after a stressed long vowel the shva is nach', kinds('לָ֑יְלָה', 'shvaNa') === 0);
check('לִמְדוּ — a shva after a short vowel is nach', kinds('לִמְדוּ', 'shvaNa') === 0);
check('הַלְלוּ — under the first of two equal letters is na', kinds('הַלְלוּ', 'shvaNa') === 1);
check('מְדַבְּרִים — shva under dagesh chazak is na (and the first letter)', kinds('מְדַבְּרִים', 'shvaNa') === 2);
check('כּוֹתְבִים — a shva after a long vowel (holam) is na', kinds('כּוֹתְבִים', 'shvaNa') === 1);
check('אַתְּ — shvas at the end of a word are nach', kinds('אַתְּ', 'shvaNa') === 0);
check('לֶךְ — shva in final kaf is nach', kinds('לֶךְ', 'shvaNa') === 0);
// dagesh
check('הַשָּׁמַיִם — dagesh after a vowel is chazak', kinds('הַשָּׁמַיִם', 'dageshChazak') === 1);
check('בְּרֵאשִׁית — dagesh at the start of a word is kal', kinds('בְּרֵאשִׁית', 'dageshChazak') === 0);
check('יִשְׁבֹּר — dagesh in ב after shva nach is kal', kinds('יִשְׁבֹּר', 'dageshChazak') === 0);
check('אַרְצָהּ — a dot in final ה is a mappiq', kinds('אַרְצָהּ', 'dageshChazak') === 0);
check('וּבָא — shuruk is not a dagesh', kinds('וּבָא', 'dageshChazak') === 0);
// kamatz katan
check('חָכְמָה — kamatz before shva nach is katan', kinds('חָכְמָה', 'kamatzKatan') === 1);
check('חָֽכְמָה — with a meteg it is long (and the shva is na)', kinds('חָֽכְמָה', 'kamatzKatan') === 0 && kinds('חָֽכְמָה', 'shvaNa') === 1);
check('צָהֳרַיִם — kamatz before chataf kamatz is katan', kinds('צָהֳרַיִם', 'kamatzKatan') === 1);
check('כָּל־הָעָם — kol with a maqaf is katan', kinds('כָּל־הָעָם', 'kamatzKatan') === 1);
check('הָיְתָה — a form of היה keeps a long kamatz', kinds('הָיְתָה', 'kamatzKatan') === 0);
check('a kamatz with a cantillation mark is stressed, so long', kinds('חָ֖כְמָה', 'kamatzKatan') === 0);
check('שָׁרְצוּ — a verb\'s past "they" keeps a long kamatz', kinds('שָׁרְצוּ', 'kamatzKatan') === 0);
check('לְאָכְלָה — kamatz katan after a prefix', kinds('לְאָכְלָה', 'kamatzKatan') === 1);
check('שָׁמַר — an open kamatz stays long', kinds('שָׁמַר', 'kamatzKatan') === 0);
check('חָכְמָה — the shva after a kamatz katan is nach', kinds('חָכְמָה', 'shvaNa') === 0);
// apply
const out = applyGrammarMarks('חָכְמָה וּשְׁמַע', { kamatzKatanAs: 'u05c7' }).text;
check('apply writes kamatz katan as U+05C7', out.includes('\u05C7') && !out.startsWith('חָ'), JSON.stringify(out));
check('exception words are never marked', findGrammarMarks('חָכְמָה', { exceptions: ['חכמה'] }).length === 0);
check('unpointed text is left alone', findGrammarMarks('שמע ישראל').length === 0);
const sign = applyGrammarMarks('שְׁמַע', { shvaNaSign: '\u05BD' }).text;
check('a sign after shva na can be added (once)', sign === 'שְ\u05BDׁמַע' || sign.split('\u05BD').length === 2, JSON.stringify(sign));
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
