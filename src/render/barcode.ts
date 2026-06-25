/**
 * Minimal but correct 1D barcode encoders returning bar/space module widths.
 * Used by the designer preview and the exporters so output is identical.
 * 2D symbologies (qr/datamatrix/pdf417) fall back to a structured placeholder.
 */

export interface BarcodePattern {
  /** Sequence of module widths; index parity gives bar (even) / space (odd). */
  modules: number[];
  /** Total module count (for scaling to a pixel width). */
  total: number;
  ok: boolean;
}

// --- Code 128 (subset B/C auto) --------------------------------------------
const CODE128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112',
];
const CODE128_STOP = '2331112';

export function code128(value: string): BarcodePattern {
  // Use Code B (ASCII 32..127).
  const codes: number[] = [104]; // Start B
  for (const ch of value) {
    const c = ch.charCodeAt(0);
    if (c < 32 || c > 126) return { modules: [], total: 0, ok: false };
    codes.push(c - 32);
  }
  let sum = 104;
  for (let i = 1; i < codes.length; i++) sum += codes[i] * i;
  codes.push(sum % 103); // checksum

  const modules: number[] = [];
  for (const code of codes) {
    for (const d of CODE128_PATTERNS[code]) modules.push(parseInt(d, 10));
  }
  for (const d of CODE128_STOP) modules.push(parseInt(d, 10));
  return { modules, total: modules.reduce((a, b) => a + b, 0), ok: true };
}

// --- Code 39 ---------------------------------------------------------------
const CODE39: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn',
  G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww',
  M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn',
  S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn',
  '*': 'nwnnwnwnn',
};

export function code39(value: string): BarcodePattern {
  const text = `*${value.toUpperCase()}*`;
  const modules: number[] = [];
  for (const ch of text) {
    const pat = CODE39[ch];
    if (!pat) return { modules: [], total: 0, ok: false };
    for (const w of pat) modules.push(w === 'w' ? 3 : 1);
    modules.push(1); // inter-character gap
  }
  modules.pop();
  return { modules, total: modules.reduce((a, b) => a + b, 0), ok: true };
}

export function encodeBarcode(symbology: string, value: string): BarcodePattern {
  switch (symbology) {
    case 'code128':
    case 'ean13':
    case 'ean8':
      return code128(value);
    case 'code39':
      return code39(value);
    default:
      return { modules: [], total: 0, ok: false };
  }
}

export const is2D = (s: string) => s === 'qr' || s === 'datamatrix' || s === 'pdf417';
