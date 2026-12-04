#!/usr/bin/env node
/**
 * Generates the pixel-art sprite sheets used by the webview.
 *
 * Base sheets are 4 × 6 grids of 64 × 64 cells (256 × 384 in total).
 * Rows: idle, happy, eating, sleeping, sad, loving.
 * Each frame is drawn on a 32 × 32 logical pixel grid and scaled ×2 for a
 * crisp 64 px cell. The webview then moves `background-position-x` in four
 * CSS steps to animate the frames.
 *
 * Run with: npm run sprites
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const CELL = 64;
const GRID = 32;
const COLS = 4;
const ROWS = 6;
const SLEEPING_ROW = 3;
const BODY_BOUNCE = [
  [0, 1, 0, -1],
  [0, -1, -2, -1],
  [0, 0, 1, 0],
  [0, 0, 1, 1],
  [1, 1, 2, 1],
  [0, -1, -2, -1],
];

const C = {
  outline: '#21172a',
  body: '#9de3cc',
  bodyLight: '#c6f7e9',
  bodyShade: '#72c9ad',
  bodyShadow: '#56af98',
  belly: '#fcf3d4',
  bellyShade: '#eee1b7',
  pink: '#f48da9',
  pinkDark: '#e77294',
  eye: '#21172a',
  white: '#ffffff',
  gold: '#ffd166',
  blue: '#7ee8fa',
  tear: '#7ec8ff',
  red: '#ff6b8a',
  penguinBody: '#41466d',
  penguinBodyLight: '#7286b4',
  penguinBodyMid: '#56648e',
  penguinBodyShade: '#323754',
  penguinWhite: '#f8f6fb',
  penguinWhiteMid: '#e4e6f1',
  penguinWhiteShade: '#c7cee5',
  beak: '#ffb737',
  beakShade: '#ed9f29',
  foot: '#ffb737',
  footShade: '#ed9f29',
};

const mochiColors = {
  o: C.outline,
  M: C.body,
  L: C.bodyLight,
  S: C.bodyShade,
  D: C.bodyShadow,
  B: C.belly,
  b: C.bellyShade,
  P: C.pink,
};

// Each letter is one logical pixel. Dots leave the underlying layer visible.
const mochiBody = [
  '....oooooooooooooo....',
  '...ooLLMMMMMMMMMMoo...',
  '..oLLLMMMMMMMMMMMMMo..',
  '.oLLLMMMMMMMMMMMMMSSo.',
  '.oLLMMMMMMMMMMMMMMSSo.',
  'oLLMMMMMMMMMMMMMMMSSDo',
  'oLMMMMMMMMMMMMMMMMSSDo',
  'oMMMMMMMMMMMMMMMMMSSDo',
  'oMMMMMMMMMMMMMMMMSSSDo',
  'oMMMMMMMBBBBBBMMMSSSDo',
  'oMMMMMBBBBBBBBBBMSSSDo',
  'oMMMMBBBBBBBBBBBBSSDDo',
  'oMMMBBBBBBBBBBBBBBSDDo',
  'oMMMBBBBBBBBBBBBBBDDDo',
  '.oSMBBBBBBBBBBBBBSDDo.',
  '..oSDBBBBBBBBBBbSDDo..',
  '...ooDDbbbbbbbbDDoo...',
  '.....oooooooooooo.....',
];

const mochiEar = [
  '..ooo...',
  '.oPPoo..',
  '.oPPPo..',
  'oPPPPPoo',
  'oPPPPPPo',
  'oPPooooo',
  'ooo.....',
];

const mochiSadEar = [
  '...oooo.',
  '.ooPPPo.',
  'oPPPPPo.',
  'oPPPPPoo',
  'oPPPoooo',
  'oooo....',
];

const penguinColors = {
  o: C.outline,
  N: C.penguinBody,
  H: C.penguinBodyLight,
  J: C.penguinBodyMid,
  S: C.penguinBodyShade,
  W: C.penguinWhite,
  w: C.penguinWhiteMid,
  c: C.penguinWhiteShade,
};

const penguinBody = [
  '......oooooooo......',
  '....ooHJJNNNNNoo....',
  '...oHHJNNNNNNNNNo...',
  '..oHHJNNNNNNNNNNNo..',
  '.oHHJNWWWWWWWWNNNNo.',
  '.oHJWWWWWWWWWWWWNNo.',
  'oHJNWWWWWWWWWWWWWNNo',
  'oJNNWWWWWWWWWWWWWNNo',
  'oNNWWWWWWWWWWWWWWWNo',
  'oNNWWWWWWWWWWWWWWWNo',
  'oNNWWWWWWWWWWWWWWWNo',
  'oNNWWWWWWWWWWWWWWWNo',
  'oNNWWWWWWWWWWWWWWwNo',
  'oSNwWWWWWWWWWWWWccNo',
  'oSNwwWWWWWWWWWWcccNo',
  '.oSNwwWWWWWWWWcccSo.',
  '.oSScccwwwwwwcccSSo.',
  '..oSSccccccccccSSo..',
  '...ooSSccccccSSoo...',
  '.....oooooooooo.....',
];

class Frame {
  constructor() {
    this.parts = [];
  }

  rect(x, y, width, height, fill) {
    this.parts.push(`<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>`);
  }

  px(x, y, fill) {
    this.rect(x, y, 1, 1, fill);
  }

  span(x1, x2, y, fill) {
    this.rect(x1, y, x2 - x1 + 1, 1, fill);
  }

  pattern(x, y, rows, colors, mirrored = false) {
    rows.forEach((row, index) => {
      const pixels = mirrored ? [...row].reverse().join('') : row;
      for (const match of pixels.matchAll(/([^.])\1*/g)) {
        this.rect(x + match.index, y + index, match[0].length, 1, colors[match[1]]);
      }
    });
  }

  heart(x, y, color) {
    this.px(x + 1, y, color);
    this.px(x + 3, y, color);
    this.rect(x, y + 1, 5, 1, color);
    this.rect(x + 1, y + 2, 3, 1, color);
    this.px(x + 2, y + 3, color);
  }

  sparkle(x, y, color) {
    this.px(x, y, color);
    this.px(x - 1, y, color);
    this.px(x + 1, y, color);
    this.px(x, y - 1, color);
    this.px(x, y + 1, color);
  }

  toString() {
    return this.parts.join('');
  }
}

const mochiTails = [
  ['...ooo', '..oMMo', '..oMMo', '.ooooo', '.oMMo.', 'ooMMo.', 'oMMoo.', 'ooo...'],
  ['..ooo.', '.oMMo.', '.oMMoo', '.ooooo', '.oMMo.', 'ooMMo.', 'oMMoo.', 'ooo...'],
  ['...ooo', '..oMMo', '..oMMo', '..oooo', '.oMMo.', 'ooMMo.', 'oMMoo.', 'ooo...'],
  ['.ooo..', 'oMMo..', 'oMMoo.', '.oooo.', '.oMMo.', 'ooMMo.', 'oMMoo.', 'ooo...'],
];

function drawTail(frame, phase, dy) {
  frame.pattern(24, 17 + dy, mochiTails[phase], mochiColors);
}

function drawBody(frame, { dy = 0, ears = 'up' } = {}) {
  frame.pattern(5, 10 + dy, mochiBody, mochiColors);
  const ear = ears === 'droop' ? mochiSadEar : mochiEar;
  const earY = ears === 'droop' ? 8 : 6;
  frame.pattern(6, earY + dy, ear, mochiColors);
  frame.pattern(18, earY + dy, ear, mochiColors, true);

  frame.rect(8, 24 + dy, 5, 4, C.outline);
  frame.rect(9, 24 + dy, 3, 2, C.body);
  frame.span(9, 11, 26 + dy, C.bodyShade);
  frame.rect(19, 24 + dy, 5, 4, C.outline);
  frame.rect(20, 24 + dy, 3, 2, C.bodyShade);
  frame.span(20, 22, 26 + dy, C.bodyShadow);
}

function drawFace(frame, { dy = 0, eyes = 'open', mouth = 'smile', tear = false } = {}) {
  const eyeY = 15 + dy;
  const leftX = 10;
  const rightX = 19;

  function eyePair(draw) {
    draw(leftX);
    draw(rightX);
  }

  if (eyes === 'open') {
    eyePair((x) => {
      frame.rect(x, eyeY, 3, 3, C.eye);
      frame.px(x, eyeY, C.white);
    });
  } else if (eyes === 'blink') {
    eyePair((x) => {
      frame.span(x, x + 2, eyeY + 1, C.eye);
      frame.px(x, eyeY + 2, C.eye);
    });
  } else if (eyes === 'happy') {
    eyePair((x) => {
      frame.px(x, eyeY + 2, C.eye);
      frame.px(x + 1, eyeY + 1, C.eye);
      frame.px(x + 2, eyeY + 2, C.eye);
    });
  } else if (eyes === 'sad') {
    eyePair((x) => {
      frame.span(x, x + 2, eyeY + 1, C.eye);
      frame.px(x, eyeY + 2, C.eye);
      frame.px(x + 1, eyeY + 2, C.eye);
      frame.px(x + 2, eyeY + 1, C.eye);
      frame.px(x - 1, eyeY - 1, C.eye);
      frame.px(x + 3, eyeY - 1, C.eye);
    });
  } else if (eyes === 'heart') {
    eyePair((x) => {
      frame.px(x + 1, eyeY, C.pinkDark);
      frame.px(x + 3, eyeY, C.pinkDark);
      frame.rect(x, eyeY + 1, 5, 1, C.pink);
      frame.rect(x + 1, eyeY + 2, 3, 1, C.pinkDark);
      frame.px(x + 2, eyeY + 3, C.pinkDark);
    });
  }

  // Nose and mouth.
  frame.span(15, 16, 18 + dy, C.pinkDark);
  if (mouth === 'smile') {
    frame.px(14, 20 + dy, C.eye);
    frame.px(15, 21 + dy, C.eye);
    frame.px(16, 21 + dy, C.eye);
    frame.px(17, 20 + dy, C.eye);
  } else if (mouth === 'open') {
    frame.rect(15, 20 + dy, 2, 2, C.eye);
    frame.px(15, 21 + dy, C.pink);
    frame.px(16, 21 + dy, C.pink);
  } else if (mouth === 'frown') {
    frame.px(14, 21 + dy, C.eye);
    frame.px(15, 20 + dy, C.eye);
    frame.px(16, 20 + dy, C.eye);
    frame.px(17, 21 + dy, C.eye);
  } else {
    frame.span(14, 17, 21 + dy, C.eye);
  }

  frame.span(7, 8, 19 + dy, C.pink);
  frame.span(23, 24, 19 + dy, C.pink);
  frame.px(8, 20 + dy, C.pinkDark);
  frame.px(23, 20 + dy, C.pinkDark);

  if (tear) {
    frame.px(9, 20 + dy, C.tear);
    frame.px(9, 21 + dy, C.tear);
    frame.px(9, 22 + dy, C.tear);
    frame.px(10, 23 + dy, C.tear);
  }
}

const mochiAsleep = [
  '................ooo...ooo.',
  '...............oPPoo.oPPo.',
  '.......ooooooo.oPPooooPPo.',
  '.....ooLLLLMMoooLLMMMMMoo.',
  '....oLLLMMMMMMMMMMMMMMMSo.',
  '..oooLMMMMMMMMMMMMMMMMMMSo',
  '.oMooMMMMMMMMMMMMMooMMMSSo',
  'oMSoSMMMMMMMMMMMBBBooPoDSo',
  'oSooDSMMMMMMMBBBBBBBBBDDDo',
  '.oooDDSMMMMBBBBBBBBBBDDoo.',
  '....oooDDMbbbbbbbbDDooo...',
  '.......ooooooooooooo......',
];

function drawSleeping(frame, { dy = 0 } = {}) {
  frame.pattern(2, 16 + dy, mochiAsleep, mochiColors);
}

const penguinFlipper = [
  '..oo',
  '.oHo',
  '.oJo',
  'oJNo',
  'oJNo',
  'oNSo',
  'oNSo',
  'oSSo',
  '.ooo',
];

function drawPenguinBody(frame, { dy = 0, flap = 0 } = {}) {
  const lift = [0, 0, 1, 2][flap % 4];
  frame.pattern(3, 13 - lift + dy, penguinFlipper, penguinColors);
  frame.pattern(25, 13 - lift + dy, penguinFlipper, penguinColors, true);
  frame.pattern(6, 5 + dy, penguinBody, penguinColors);

  frame.rect(8, 24 + dy, 6, 4, C.outline);
  frame.rect(9, 25 + dy, 4, 2, C.footShade);
  frame.rect(9, 25 + dy, 3, 2, C.foot);
  frame.rect(18, 24 + dy, 6, 4, C.outline);
  frame.rect(19, 25 + dy, 4, 2, C.footShade);
  frame.rect(19, 25 + dy, 3, 2, C.foot);
}

function drawPenguinFace(
  frame,
  { dy = 0, eyes = 'open', beak = 'normal', tear = false, blush = false } = {},
) {
  const eyeY = 12 + dy;
  const leftX = 11;
  const rightX = 18;

  function eyePair(draw) {
    draw(leftX);
    draw(rightX);
  }

  if (eyes === 'open') {
    eyePair((x) => {
      frame.rect(x, eyeY, 3, 3, C.eye);
      frame.px(x, eyeY, C.white);
    });
  } else if (eyes === 'blink') {
    eyePair((x) => {
      frame.span(x, x + 1, eyeY + 1, C.eye);
      frame.px(x, eyeY + 2, C.eye);
    });
  } else if (eyes === 'happy') {
    eyePair((x) => {
      frame.px(x, eyeY + 2, C.eye);
      frame.px(x + 1, eyeY + 1, C.eye);
      frame.px(x + 2, eyeY + 2, C.eye);
    });
  } else if (eyes === 'sad') {
    eyePair((x) => {
      frame.span(x, x + 1, eyeY + 1, C.eye);
      frame.px(x, eyeY + 2, C.eye);
      frame.px(x + 1, eyeY + 2, C.eye);
      frame.px(x - 1, eyeY - 1, C.eye);
      frame.px(x + 2, eyeY - 1, C.eye);
    });
  } else if (eyes === 'heart') {
    eyePair((x) => {
      frame.px(x + 1, eyeY, C.pinkDark);
      frame.px(x + 3, eyeY, C.pinkDark);
      frame.rect(x, eyeY + 1, 5, 1, C.pink);
      frame.rect(x + 1, eyeY + 2, 3, 1, C.pinkDark);
      frame.px(x + 2, eyeY + 3, C.pinkDark);
    });
  }

  // Beak, in three expressions.
  if (beak === 'open') {
    frame.span(15, 16, 16 + dy, C.beak);
    frame.span(15, 16, 17 + dy, C.beakShade);
    frame.px(15, 18 + dy, C.eye);
    frame.px(16, 18 + dy, C.eye);
  } else if (beak === 'down') {
    frame.span(15, 16, 16 + dy, C.beak);
    frame.px(16, 17 + dy, C.beakShade);
  } else {
    frame.span(15, 16, 16 + dy, C.beak);
    frame.px(15, 17 + dy, C.beakShade);
    frame.px(16, 17 + dy, C.beakShade);
  }

  if (blush) {
    frame.span(8, 9, 13 + dy, C.pink);
    frame.span(21, 22, 13 + dy, C.pink);
  }

  if (tear) {
    frame.px(9, 13 + dy, C.tear);
    frame.px(9, 14 + dy, C.tear);
    frame.px(10, 15 + dy, C.tear);
  }
}

const penguinAsleep = [
  '..............ooooooo....',
  '...........oooHHJJJNNoo..',
  '......oooooHHHJWWWWWJNNo.',
  '....ooJJJNNNJWWWWWWWNNNo.',
  '...oJJNNNNNNWWWWooooWNNo.',
  '..oJNNNNNNNWWWWWWoWWWWNNo',
  '.oSNJNNNNNwwWWWWWWWWccNSo',
  '.oSNNSNNNNccccwwwwwcccSSo',
  '..ooSSNNNScccccccccccSSo.',
  '...ooooSSSSSSSSSSSSSSoo..',
  '.......oooooooooooooo....',
];

function drawPenguinSleeping(frame, { dy = 0 } = {}) {
  frame.pattern(3, 17 + dy, penguinAsleep, penguinColors);
  frame.span(24, 25, 22 + dy, C.beak);
  frame.px(25, 23 + dy, C.beakShade);
  frame.span(8, 10, 26 + dy, C.footShade);
  frame.span(8, 9, 26 + dy, C.foot);
}

function buildPenguinFrame(row, col) {
  const frame = new Frame();
  const bounce = BODY_BOUNCE[row][col];

  if (row === 0) {
    // idle — breathing and a single blink
    drawPenguinBody(frame, { dy: bounce, flap: col });
    drawPenguinFace(frame, {
      dy: bounce,
      eyes: col === 2 ? 'blink' : 'open',
      beak: col === 1 ? 'open' : 'normal',
      blush: col === 2,
    });
    if (col === 3) {
      frame.px(4, 9, C.penguinWhite);
    }
  } else if (row === 1) {
    // happy — bouncing, sparkles
    drawPenguinBody(frame, { dy: bounce, flap: col + 1 });
    drawPenguinFace(frame, {
      dy: bounce,
      eyes: 'happy',
      beak: col % 2 === 0 ? 'open' : 'normal',
    });
    frame.sparkle(3 + (col % 2), 8, C.gold);
    frame.sparkle(28 - (col % 2), 6 + col, C.blue);
    if (col === 1 || col === 2) {
      frame.px(4, 15, C.gold);
      frame.px(27, 14, C.gold);
    }
  } else if (row === 2) {
    // eating — crumbs and a happy wiggle
    drawPenguinBody(frame, { dy: bounce, flap: col });
    drawPenguinFace(frame, {
      dy: bounce,
      eyes: col === 1 ? 'happy' : 'open',
      beak: col % 2 === 0 ? 'open' : 'normal',
    });
    if (col === 0 || col === 1) {
      frame.px(19, 15 + bounce, C.gold);
      frame.px(21, 13 + bounce, C.gold);
    } else {
      frame.px(12, 16 + bounce, C.gold);
      frame.px(10, 14 + bounce, C.pink);
    }
    if (col === 2) {
      frame.px(17, 17 + bounce, C.pinkDark);
    }
  } else if (row === SLEEPING_ROW) {
    // sleeping — curled up and breathing slowly
    drawPenguinSleeping(frame, { dy: bounce });
    if (col === 2) {
      frame.px(27, 18, C.penguinBodyLight);
    }
  } else if (row === 4) {
    // sad — droopy flippers, a tear, tiny rain
    drawPenguinBody(frame, { dy: bounce, flap: 3 });
    drawPenguinFace(frame, {
      dy: bounce,
      eyes: 'sad',
      beak: 'down',
      tear: col === 1 || col === 3,
      blush: true,
    });
    if (col === 2) {
      frame.px(3, 8, C.tear);
      frame.px(28, 10, C.tear);
    }
    frame.px(4, 17, '#6474a8');
  } else {
    // loving — heart eyes and floating hearts
    drawPenguinBody(frame, { dy: bounce, flap: col + 1 });
    drawPenguinFace(frame, {
      dy: bounce,
      eyes: 'heart',
      beak: col % 2 === 0 ? 'open' : 'normal',
      blush: true,
    });
    const heartY = [8, 7, 6, 7][col];
    frame.heart(3, heartY, C.pink);
    frame.heart(25, heartY + 3, C.pinkDark);
    if (col === 2) {
      frame.heart(15, 1, C.red);
    }
  }

  return frame.toString();
}

function buildMochiFrame(row, col) {
  const frame = new Frame();
  const bounce = BODY_BOUNCE[row][col];

  if (row === 0) {
    // idle — gentle breathing, one blink
    drawTail(frame, [0, 1, 0, 2][col], bounce);
    drawBody(frame, { dy: bounce });
    drawFace(frame, {
      dy: bounce,
      eyes: col === 2 ? 'blink' : 'open',
      mouth: col === 1 ? 'open' : 'smile',
    });
    if (col === 3) {
      frame.px(5, 12, C.bodyLight);
    }
  } else if (row === 1) {
    // happy — bouncing, sparkles
    drawTail(frame, [1, 2, 3, 2][col], bounce);
    drawBody(frame, { dy: bounce });
    drawFace(frame, {
      dy: bounce,
      eyes: 'happy',
      mouth: col % 2 === 0 ? 'open' : 'smile',
    });
    frame.sparkle(3 + (col % 2), 12, C.gold);
    frame.sparkle(28 - (col % 2), 9 + col, C.blue);
    if (col === 1 || col === 2) {
      frame.px(4, 18, C.gold);
      frame.px(27, 17, C.gold);
    }
  } else if (row === 2) {
    // eating — chewing, crumb particles
    drawTail(frame, [0, 1, 1, 0][col], bounce);
    drawBody(frame, { dy: bounce });
    drawFace(frame, {
      dy: bounce,
      eyes: col === 1 ? 'happy' : 'open',
      mouth: col % 2 === 0 ? 'open' : 'smile',
    });
    if (col === 0 || col === 1) {
      frame.px(18, 23 + bounce, C.gold);
      frame.px(20, 21 + bounce, C.gold);
    } else {
      frame.px(6, 23 + bounce, C.gold);
      frame.px(7, 24 + bounce, C.pink);
    }
    if (col === 2) {
      frame.px(19, 25 + bounce, C.pinkDark);
    }
  } else if (row === SLEEPING_ROW) {
    // sleeping — static curled-up frames
    drawSleeping(frame, { dy: bounce });
    if (col === 2) {
      frame.px(26, 18, C.bodyLight);
    }
  } else if (row === 4) {
    // sad — droopy, a tear, tiny rain
    drawTail(frame, [2, 0, 2, 0][col], bounce);
    drawBody(frame, { dy: bounce, ears: 'droop' });
    drawFace(frame, {
      dy: bounce,
      eyes: 'sad',
      mouth: 'frown',
      tear: col === 1 || col === 3,
    });
    if (col === 2) {
      frame.px(3, 13, C.tear);
      frame.px(28, 15, C.tear);
    }
    frame.px(4, 20, '#6474a8');
  } else {
    // loving — heart eyes and floating hearts
    drawTail(frame, [1, 3, 2, 3][col], bounce);
    drawBody(frame, { dy: bounce });
    drawFace(frame, {
      dy: bounce,
      eyes: 'heart',
      mouth: col % 2 === 0 ? 'open' : 'smile',
    });
    const heartY = [11, 10, 9, 10][col];
    frame.heart(3, heartY, C.pink);
    frame.heart(25, heartY + 3, C.pinkDark);
    if (col === 2) {
      frame.heart(15, 6, C.red);
    }
  }

  return frame.toString();
}

function buildSheet(buildFrame) {
  const cells = [];
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const x = col * CELL;
      const y = row * CELL;
      cells.push(
        `<g transform="translate(${x} ${y}) scale(2)">${buildFrame(row, col)}</g>`,
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${COLS * CELL}" height="${ROWS * CELL}" viewBox="0 0 ${COLS * CELL} ${ROWS * CELL}" shape-rendering="crispEdges">
  <!-- Generated by tools/generate-sprites.js. Do not edit by hand. -->
  <!-- Rows: idle, happy, eating, sleeping, sad, loving. Columns: 4 frames. -->
${cells.map((cell) => `  ${cell}`).join('\n')}
</svg>
`;
}

const sheets = [
  { file: 'pet-sprite.svg', build: buildMochiFrame },
  { file: 'penguin-sprite.svg', build: buildPenguinFrame },
];

for (const sheet of sheets) {
  const outFile = path.join(__dirname, '..', 'media', sheet.file);
  fs.writeFileSync(outFile, buildSheet(sheet.build), 'utf8');
  console.log(`Wrote ${outFile} (${Object.keys(C).length} colours, ${COLS * ROWS} frames)`);
}
