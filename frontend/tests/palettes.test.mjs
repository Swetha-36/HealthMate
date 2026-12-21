import test from 'node:test';
import assert from 'node:assert/strict';
import { daylight, night } from '../src/constants/palettes.js';

function luminance(hex) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((value) => {
      const n = parseInt(value, 16) / 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const [name, palette] of Object.entries({ daylight, night })) {
  test(name + ' keeps reading, action and status colours legible', () => {
    const pairs = [
      ['reviewInk', 'reviewFill'],
      ['reviewInk', 'selectedTime'],
      ['primary', 'primaryLight'],
      ['successText', 'successBg'],
      ['warningText', 'warningBg'],
      ['dangerText', 'dangerBg'],
      ['infoText', 'infoBg'],
      ['neutralText', 'neutralBg'],
      ['qrInk', 'qrPaper'],
      ['textInverse', 'primaryFill'],
      ['textInverse', 'secondaryFill'],
      ['textInverse', 'neutralFill'],
      ['textInverse', 'dangerFill'],
      ['textInverse', 'navyPrimary'],
      ['textMutedOnDark', 'waveLight'],
      ['tealOnDark', 'waveLight'],
      ['textPrimary', 'depthInputWell'],
    ];
    for (const fg of ['textPrimary', 'textSecondary', 'textMuted', 'primary', 'danger']) {
      for (const bg of ['background', 'surface']) pairs.push([fg, bg]);
    }
    for (const [fg, bg] of pairs) {
      const ratio = (luminance(palette[fg]) + 0.05) / (luminance(palette[bg]) + 0.05);
      assert.ok(Math.max(ratio, 1 / ratio) >= 4.5, fg + ' on ' + bg);
    }
  });
}
