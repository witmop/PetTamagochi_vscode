#!/usr/bin/env node
/**
 * Generates the pixel-art sprite sheets used by the webview.
 *
 * Both sheets are 4 × 6 grids of 64 × 64 cells (256 × 384 in total).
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

const C = {
  outline: '#2b2438',
  body: '#a8e6cf',
  bodyLight: '#d8f8ea',
  bodyShade: '#6fc7aa',
  belly: '#fff4d6',
  bellyShade: '#efd9ae',
  pink: '#ff9fb2',
  pinkDark: '#e97891',
  eye: '#241f35',
  white: '#ffffff',
  gold: '#ffd166',
  blue: '#7ee8fa',
  tear: '#7ec8ff',
  red: '#ff6b8a',
  zzz: '#dbe4ff',
  penguinBody: '#35406b',
  penguinBodyLight: '#4d5c8f',
  penguinBodyShade: '#232a49',
  penguinWhite: '#f7fbff',
  penguinWhiteShade: '#c9d8ef',
  beak: '#ffb347',
  beakShade: '#e08b2c',
  foot: '#ffb347',
  footShade: '#e08b2c',
};

const bodyRows = [
  [8, 23, 12],
  [6, 25, 13],
  [5, 26, 14],
  [5, 26, 15],
  [5, 26, 16],
  [5, 26, 17],
  [5, 26, 18],
  [5, 26, 19],
  [5, 26, 20],
  [5, 26, 21],
  [5, 26, 22],
  [5, 26, 23],
  [6, 25, 24],
  [7, 24, 25],
  [8, 23, 26],
];

const uprightEar = [
  [7, 10, 6],
  [6, 11, 7],
  [6, 11, 8],
  [5, 11, 9],
  [5, 12, 10],
  [5, 12, 11],
];

const droopyEar = [
  [8, 10, 7],
  [6, 10, 8],
  [5, 11, 9],
  [4, 10, 10],
  [4, 9, 11],
  [4, 8, 12],
];

const penguinBodyRows = [
  [13, 18, 5],
  [10, 21, 6],
  [8, 23, 7],
  [7, 24, 8],
  [6, 25, 9],
  [6, 25, 10],
  [5, 26, 11],
  [5, 26, 12],
  [5, 26, 13],
  [5, 26, 14],
  [5, 26, 15],
  [5, 26, 16],
  [5, 26, 17],
  [5, 26, 18],
  [5, 26, 19],
  [5, 26, 20],
  [5, 26, 21],
  [6, 25, 22],
  [7, 24, 23],
  [8, 23, 24],
];

const penguinWhiteRows = [
  [12, 19, 7],
  [10, 21, 8],
  [9, 22, 9],
  [9, 22, 10],
  [9, 22, 11],
  [9, 22, 12],
  [9, 22, 13],
  [9, 22, 14],
  [9, 22, 15],
  [9, 22, 16],
  [9, 22, 17],
  [9, 22, 18],
  [9, 22, 19],
  [9, 22, 20],
  [10, 21, 21],
  [11, 20, 22],
  [12, 19, 23],
];

function mirror(x) {
  return GRID - 1 - x;
}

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

function drawTail(frame, phase, dy) {
  const poses = [
    [
      [27, 20, 2, 4],
      [28, 18, 2, 3],
      [29, 16, 2, 3],
      [29, 15, 2, 2],
    ],
    [
      [27, 19, 2, 5],
      [28, 17, 2, 3],
      [28, 15, 2, 3],
      [29, 14, 2, 2],
    ],
    [
      [26, 21, 2, 4],
      [27, 19, 2, 3],
      [29, 18, 2, 3],
      [30, 17, 2, 2],
    ],
    [
      [27, 20, 2, 4],
      [28, 18, 2, 4],
      [28, 16, 3, 3],
      [27, 15, 2, 2],
    ],
  ];
  const pose = poses[phase % poses.length];
  for (const [x, y, w, h] of pose) {
    frame.rect(x, y + dy, w, h, C.outline);
  }
  // Mint core of the tail, inset by one pixel.
  for (const [x, y, w, h] of pose.slice(0, 3)) {
    if (w > 2) {
      frame.rect(x + 1, y + dy, w - 2, Math.max(1, h - 1), C.body);
    } else {
      frame.rect(x, y + 1 + dy, 1, Math.max(1, h - 2), C.body);
    }
  }
  frame.px(pose[3][0] + (phase % 2), pose[3][1] + 1 + dy, C.bodyShade);
}

function drawEar(frame, side, earRows, dy) {
  for (const [x1, x2, y] of earRows) {
    if (side === 'left') {
      frame.span(x1, x2, y + dy, C.outline);
    } else {
      frame.span(mirror(x2), mirror(x1), y + dy, C.outline);
    }
  }
  const inner = [
    [7, 9, 8],
    [7, 10, 9],
    [6, 11, 10],
    [6, 11, 11],
  ];
  for (const [x1, x2, y] of inner) {
    if (side === 'left') {
      frame.span(x1, x2, y + dy, C.pink);
    } else {
      frame.span(mirror(x2), mirror(x1), y + dy, C.pink);
    }
  }
}

function drawBody(frame, { dy = 0, ears = 'up', feet = true } = {}) {
  for (const [x1, x2, y] of bodyRows) {
    frame.span(x1, x2, y + dy, C.outline);
  }
  for (const [x1, x2, y] of bodyRows) {
    if (y >= 13 && y <= 24) {
      frame.span(x1 + 1, x2 - 1, y + dy, C.body);
    }
  }
  // Soft highlight and shade give the flat blob some pixel volume.
  frame.span(9, 13, 13 + dy, C.bodyLight);
  frame.span(7, 9, 14 + dy, C.bodyLight);
  frame.px(7, 15 + dy, C.bodyLight);
  frame.span(24, 25, 17 + dy, C.bodyShade);
  frame.span(23, 25, 18 + dy, C.bodyShade);

  drawEar(frame, 'left', ears === 'droop' ? droopyEar : uprightEar, dy);
  drawEar(frame, 'right', ears === 'droop' ? droopyEar : uprightEar, dy);

  // Cream belly patch.
  frame.span(13, 18, 20 + dy, C.belly);
  frame.span(11, 20, 21 + dy, C.belly);
  frame.span(10, 21, 22 + dy, C.belly);
  frame.span(10, 21, 23 + dy, C.belly);
  frame.span(11, 20, 24 + dy, C.belly);
  frame.span(13, 18, 25 + dy, C.bellyShade);

  if (feet) {
    frame.rect(8, 25 + dy, 5, 3, C.outline);
    frame.rect(9, 25 + dy, 3, 2, C.body);
    frame.rect(19, 25 + dy, 5, 3, C.outline);
    frame.rect(20, 25 + dy, 3, 2, C.body);
    frame.px(10, 27 + dy, C.bodyShade);
    frame.px(21, 27 + dy, C.bodyShade);
  }
}

function drawFace(frame, { dy = 0, eyes = 'open', mouth = 'smile', tear = false } = {}) {
  const eyeY = 16 + dy;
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
  frame.span(15, 16, 19 + dy, C.pinkDark);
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

function drawSleeping(frame, { dy = 0 } = {}) {
  const rows = [
    [9, 26, 19],
    [6, 28, 20],
    [5, 29, 21],
    [5, 29, 22],
    [5, 29, 23],
    [6, 28, 24],
    [7, 27, 25],
    [9, 25, 26],
  ];

  // Curled tail on the left.
  frame.rect(2, 22 + dy, 4, 2, C.outline);
  frame.rect(1, 20 + dy, 2, 3, C.outline);
  frame.rect(3, 19 + dy, 3, 2, C.outline);
  frame.rect(2, 22 + dy, 2, 1, C.body);
  frame.rect(3, 19 + dy, 2, 1, C.bodyShade);

  // Ears poke out of the right side of the sleeping mound.
  const sleepEarLeft = [
    [20, 22, 16],
    [19, 23, 17],
    [19, 23, 18],
    [19, 22, 19],
  ];
  const sleepEarRight = [
    [26, 28, 16],
    [25, 29, 17],
    [25, 29, 18],
    [26, 29, 19],
  ];
  for (const [x1, x2, y] of sleepEarLeft) {
    frame.span(x1, x2, y + dy, C.outline);
  }
  for (const [x1, x2, y] of sleepEarRight) {
    frame.span(x1, x2, y + dy, C.outline);
  }
  frame.span(21, 22, 17 + dy, C.pink);
  frame.span(20, 22, 18 + dy, C.pink);
  frame.span(26, 28, 17 + dy, C.pink);
  frame.span(26, 28, 18 + dy, C.pink);

  // Body.
  for (const [x1, x2, y] of rows) {
    frame.span(x1, x2, y + dy, C.outline);
  }
  for (const [x1, x2, y] of rows) {
    if (y >= 20 && y <= 25) {
      frame.span(x1 + 1, x2 - 1, y + dy, C.body);
    }
  }
  frame.span(9, 14, 20 + dy, C.bodyLight);
  frame.span(7, 9, 21 + dy, C.bodyLight);
  frame.span(24, 27, 25 + dy, C.bodyShade);

  // Belly and closed face.
  frame.span(14, 21, 23 + dy, C.belly);
  frame.span(12, 23, 24 + dy, C.belly);
  frame.span(14, 21, 25 + dy, C.bellyShade);

  frame.span(23, 25, 20 + dy, C.eye);
  frame.px(22, 21 + dy, C.eye);
  frame.span(27, 28, 21 + dy, C.pinkDark);
  frame.span(26, 27, 22 + dy, C.eye);
  frame.span(20, 21, 21 + dy, C.pink);
  frame.px(21, 22 + dy, C.pinkDark);
  frame.px(27, 19 + dy, C.white);
  // Breathing highlight.
  frame.px(12, 19 + dy, C.bodyLight);
}

function drawPenguinFlippers(frame, flap, dy) {
  // Flippers sit just outside the body silhouette so they read as wings even
  // on the 32 px grid. `flap` lifts them a pixel for a tiny bit of motion.
  const lift = [0, 0, 1, 1][flap % 4];
  const top = 12 - lift;
  frame.rect(3, top + dy, 3, 8, C.outline);
  frame.rect(4, top + 1 + dy, 1, 6, C.penguinBody);
  frame.rect(26, top + dy, 3, 8, C.outline);
  frame.rect(27, top + 1 + dy, 1, 6, C.penguinBody);
  frame.px(4, top + 7 + dy, C.penguinBodyShade);
  frame.px(27, top + 7 + dy, C.penguinBodyShade);
}

function drawPenguinBody(frame, { dy = 0, flap = 0 } = {}) {
  drawPenguinFlippers(frame, flap, dy);

  // Dark navy silhouette with a dark cap that stays visible around the face.
  for (const [x1, x2, y] of penguinBodyRows) {
    frame.span(x1, x2, y + dy, C.outline);
  }
  const top = penguinBodyRows[0][2];
  const bottom = penguinBodyRows[penguinBodyRows.length - 1][2];
  for (const [x1, x2, y] of penguinBodyRows) {
    if (y > top && y < bottom) {
      frame.span(x1 + 1, x2 - 1, y + dy, C.penguinBody);
    }
  }

  // Flank highlights and shade keep the flat body from looking like a blob.
  frame.span(6, 8, 9 + dy, C.penguinBodyLight);
  frame.span(6, 7, 10 + dy, C.penguinBodyLight);
  frame.span(24, 25, 13 + dy, C.penguinBodyShade);
  frame.span(24, 25, 14 + dy, C.penguinBodyShade);

  // White face-and-belly patch.
  for (const [x1, x2, y] of penguinWhiteRows) {
    frame.span(x1, x2, y + dy, C.penguinWhite);
  }
  frame.px(11, 22 + dy, C.penguinWhiteShade);
  frame.px(20, 22 + dy, C.penguinWhiteShade);
  frame.span(12, 19, 23 + dy, C.penguinWhiteShade);

  // Orange feet.
  frame.rect(8, 25 + dy, 5, 3, C.outline);
  frame.rect(9, 25 + dy, 3, 2, C.foot);
  frame.rect(19, 25 + dy, 5, 3, C.outline);
  frame.rect(20, 25 + dy, 3, 2, C.foot);
  frame.px(10, 27 + dy, C.footShade);
  frame.px(21, 27 + dy, C.footShade);
}

function drawPenguinFace(
  frame,
  { dy = 0, eyes = 'open', beak = 'normal', tear = false, blush = false } = {},
) {
  const eyeY = 10 + dy;
  const leftX = 11;
  const rightX = 18;

  function eyePair(draw) {
    draw(leftX);
    draw(rightX);
  }

  if (eyes === 'open') {
    eyePair((x) => {
      frame.rect(x, eyeY, 2, 3, C.eye);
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
    frame.span(15, 16, 14 + dy, C.beak);
    frame.span(15, 16, 15 + dy, C.beakShade);
    frame.px(15, 16 + dy, C.eye);
    frame.px(16, 16 + dy, C.eye);
  } else if (beak === 'down') {
    frame.span(15, 16, 14 + dy, C.beak);
    frame.px(16, 15 + dy, C.beakShade);
  } else {
    frame.span(15, 16, 14 + dy, C.beak);
    frame.px(15, 15 + dy, C.beakShade);
    frame.px(16, 15 + dy, C.beakShade);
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

function drawPenguinSleeping(frame, { dy = 0 } = {}) {
  const rows = [
    [9, 25, 19],
    [7, 27, 20],
    [6, 28, 21],
    [6, 28, 22],
    [6, 28, 23],
    [6, 28, 24],
    [7, 27, 25],
    [9, 25, 26],
  ];

  frame.rect(2, 23 + dy, 4, 2, C.outline);
  frame.rect(2, 23 + dy, 2, 1, C.penguinBodyShade);

  for (const [x1, x2, y] of rows) {
    frame.span(x1, x2, y + dy, C.outline);
  }
  for (const [x1, x2, y] of rows) {
    if (y >= 20 && y <= 25) {
      frame.span(x1 + 1, x2 - 1, y + dy, C.penguinBody);
    }
  }
  frame.span(9, 13, 20 + dy, C.penguinBodyLight);
  frame.span(8, 10, 21 + dy, C.penguinBodyLight);
  frame.span(24, 27, 25 + dy, C.penguinBodyShade);

  // White belly and the tucked head.
  frame.span(12, 18, 22 + dy, C.penguinWhite);
  frame.span(11, 20, 23 + dy, C.penguinWhite);
  frame.span(11, 20, 24 + dy, C.penguinWhite);
  frame.span(12, 19, 25 + dy, C.penguinWhiteShade);
  frame.span(21, 25, 20 + dy, C.penguinWhite);
  frame.span(20, 26, 21 + dy, C.penguinWhite);
  frame.span(20, 25, 22 + dy, C.penguinWhite);

  frame.span(22, 24, 20 + dy, C.eye);
  frame.px(21, 21 + dy, C.eye);
  frame.span(25, 26, 21 + dy, C.beak);
  frame.px(26, 22 + dy, C.beakShade);
  frame.span(9, 11, 26 + dy, C.foot);
  frame.px(12, 19 + dy, C.penguinBodyLight);
}

function buildPenguinFrame(row, col) {
  const frame = new Frame();

  if (row === 0) {
    // idle — breathing and a single blink
    const bounce = [0, 1, 0, -1][col];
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
    const bounce = [0, -1, -2, -1][col];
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
    const bounce = [0, 0, 1, 0][col];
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
  } else if (row === 3) {
    // sleeping — curled up and breathing slowly
    drawPenguinSleeping(frame, { dy: [0, 0, 1, 1][col] });
    if (col === 2) {
      frame.px(27, 18, C.penguinBodyLight);
    }
  } else if (row === 4) {
    // sad — droopy flippers, a tear, tiny rain
    const bounce = [1, 1, 2, 1][col];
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
    const bounce = [0, -1, -2, -1][col];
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

  if (row === 0) {
    // idle — gentle breathing, one blink
    const bounce = [0, 1, 0, -1][col];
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
    const bounce = [0, -1, -2, -1][col];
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
    const bounce = [0, 0, 1, 0][col];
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
  } else if (row === 3) {
    // sleeping — static curled-up frames
    drawSleeping(frame, { dy: [0, 0, 1, 1][col] });
    if (col === 2) {
      frame.px(26, 18, C.bodyLight);
    }
  } else if (row === 4) {
    // sad — droopy, a tear, tiny rain
    const bounce = [1, 1, 2, 1][col];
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
    const bounce = [0, -1, -2, -1][col];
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
