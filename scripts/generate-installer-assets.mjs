import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUILD_DIR = path.join(__dirname, '..', 'build');

// Folio Blood Orange & Olive Palette
const PALETTE = {
  deepOlive: { r: 0x34, g: 0x3c, b: 0x2c },     // #343C2C
  darkerOlive: { r: 0x24, g: 0x2a, b: 0x1e },   // #242A1E
  cardOlive: { r: 0x2b, g: 0x32, b: 0x24 },     // #2B3224
  oliveBorder: { r: 0x46, g: 0x50, b: 0x3b },   // #46503B
  oliveLeafDark: { r: 0x5d, g: 0x6b, b: 0x42 }, // #5D6B42
  oliveLeafLight: { r: 0x8d, g: 0x98, b: 0x5d },// #8D985D
  bloodOrange: { r: 0xc6, g: 0x5c, b: 0x3b },   // #C65C3B
  deepOrange: { r: 0x9f, g: 0x3f, b: 0x21 },    // #9F3F21
  terracotta: { r: 0xe8, g: 0x8a, b: 0x5b },    // #E88A5B
  warmPaper: { r: 0xfa, g: 0xf9, b: 0xf5 },     // #FAF9F5
  warmCream: { r: 0xf5, g: 0xe9, b: 0xd5 },     // #F5E9D5
  warmBorder: { r: 0xe2, g: 0xe0, b: 0xd6 },    // #E2E0D6
  shadow: { r: 0x17, g: 0x1b, b: 0x14 },        // #171B14
};

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpColor(c1, c2, t) {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: c1.r + (c2.r - c1.r) * k,
    g: c1.g + (c2.g - c1.g) * k,
    b: c1.b + (c2.b - c1.b) * k,
  };
}

function blendOver(dst, src, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  return {
    r: dst.r * (1 - a) + src.r * a,
    g: dst.g * (1 - a) + src.g * a,
    b: dst.b * (1 - a) + src.b * a,
  };
}

function roundedBoxSdf(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - r;
}

/**
 * Evaluates our isometric slice-cut blood orange mark in normalized [0..64] coordinates.
 * Returns { r, g, b, a } where a is in [0..1].
 */
function sampleIsometricOrange(u, v) {
  // 1. Subtle grounded shadow ellipse at bottom
  const shDx = (u - 32) / 23.5;
  const shDy = (v - 54.5) / 6.2;
  const shR2 = shDx * shDx + shDy * shDy;
  let col = { r: 0, g: 0, b: 0, a: 0 };
  if (shR2 <= 1) {
    const shAlpha = 0.24 * (1 - shR2);
    col = { r: PALETTE.shadow.r, g: PALETTE.shadow.g, b: PALETTE.shadow.b, a: shAlpha };
  }

  // 2. Olive leaf tucked at upper-right rim (tilted almond shape)
  // Center ~(49.5, 13.5), rotated -24 deg
  const ldx = u - 49.5;
  const ldy = v - 13.5;
  const cosA = Math.cos(0.42);
  const sinA = Math.sin(0.42);
  const lx = ldx * cosA - ldy * sinA;
  const ly = ldx * sinA + ldy * cosA;
  const leafNormX = lx / 9.2;
  const leafNormY = ly / 4.2;
  // Almond contour: |y| <= (1 - x^2)
  if (Math.abs(leafNormX) <= 1 && Math.abs(leafNormY) <= (1 - leafNormX * leafNormX) * 0.95) {
    const veinDist = Math.abs(ly);
    let leafColor = lerpColor(
      PALETTE.oliveLeafDark,
      PALETTE.oliveLeafLight,
      (leafNormX + 1) * 0.5,
    );
    if (veinDist < 0.45 && Math.abs(leafNormX) < 0.78) {
      leafColor = blendOver(leafColor, PALETTE.warmPaper, 0.38);
    }
    col = { r: leafColor.r, g: leafColor.g, b: leafColor.b, a: 1 };
  }

  // 3. 3D Extruded Isometric Curved Peel Wall (lower body beneath the slice)
  const rxOuter = 24.8;
  const ryOuter = 15.2;
  const topCy = 28.5;
  const botCy = 39.8;
  const dx = (u - 32) / rxOuter;
  if (Math.abs(dx) <= 1) {
    const yTopRim = topCy + ryOuter * Math.sqrt(Math.max(0, 1 - dx * dx));
    const yBotRim = botCy + ryOuter * Math.sqrt(Math.max(0, 1 - dx * dx));
    if (v >= topCy && v <= yBotRim) {
      // Curved lighting across front wall: warm highlight left-center, richer shadow right
      const lightT = 0.5 + 0.5 * Math.cos((dx + 0.22) * Math.PI * 0.85);
      let sideColor = lerpColor(PALETTE.deepOrange, PALETTE.bloodOrange, lightT);
      // Specular rim shine near the lower curve
      const distFromBot = yBotRim - v;
      if (distFromBot >= 2.2 && distFromBot <= 4.0) {
        sideColor = blendOver(sideColor, PALETTE.terracotta, 0.25);
      }
      // Subtle vertical slice crease at front center
      if (Math.abs(u - 32) < 0.7 && v >= yTopRim - 0.5) {
        sideColor = blendOver(sideColor, PALETTE.deepOrange, 0.45);
      }
      col = { r: sideColor.r, g: sideColor.g, b: sideColor.b, a: 1 };
    }
  }

  // 4. Top Isometric Elliptical Cut Face
  const ex = (u - 32) / rxOuter;
  const ey = (v - topCy) / ryOuter;
  const ellR = Math.hypot(ex, ey);

  if (ellR <= 1.0) {
    // Outer rind ring (0.89 .. 1.0)
    if (ellR >= 0.89) {
      const t = (ex + ey + 1.4) / 2.8;
      const rindColor = lerpColor(PALETTE.terracotta, PALETTE.bloodOrange, t);
      col = { r: rindColor.r, g: rindColor.g, b: rindColor.b, a: 1 };
    } else if (ellR >= 0.81) {
      // Crisp Warm Paper outer pith ring
      col = { r: PALETTE.warmPaper.r, g: PALETTE.warmPaper.g, b: PALETTE.warmPaper.b, a: 1 };
    } else if (ellR <= 0.13) {
      // Center pith core
      col = { r: PALETTE.warmPaper.r, g: PALETTE.warmPaper.g, b: PALETTE.warmPaper.b, a: 1 };
    } else {
      // 8 radial citrus segments in isometric space
      const angle = Math.atan2(ey, ex); // -PI..PI
      const normAngle = (angle + Math.PI) / (2 * Math.PI); // 0..1
      const segFloat = normAngle * 8;
      const segIdx = Math.floor(segFloat) % 8;
      const segFrac = segFloat - Math.floor(segFloat);
      // Distance to nearest radial membrane spoke in ellipse space
      const distToSpoke = Math.min(segFrac, 1 - segFrac) * ellR * (2 * Math.PI / 8);

      // Membrane thickness
      if (distToSpoke < 0.048 || ellR > 0.77) {
        const pith = lerpColor(PALETTE.warmPaper, PALETTE.warmCream, ellR);
        col = { r: pith.r, g: pith.g, b: pith.b, a: 1 };
      } else {
        // Alternating juicy blood orange / terracotta / rich crimson segments
        const segmentBase =
          segIdx % 3 === 0
            ? PALETTE.terracotta
            : segIdx % 3 === 1
              ? PALETTE.bloodOrange
              : lerpColor(PALETTE.bloodOrange, PALETTE.deepOrange, 0.45);
        // Inner juicy highlight toward center
        const pulpColor = lerpColor(PALETTE.terracotta, segmentBase, Math.min(1, ellR / 0.76));
        col = { r: pulpColor.r, g: pulpColor.g, b: pulpColor.b, a: 1 };
      }
    }
  }

  return col;
}

// Crisp 5x7 pixel bitmap font for clean, legible installer branding
const FONT_5X7 = {
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  M: ['10001', '11011', '10101', '10001', '10001', '10001', '10001'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function isPixelInBitmapText(x, y, text, startX, startY, scale, letterSpacing = 1) {
  const charPitch = (5 + letterSpacing) * scale;
  const relX = x - startX;
  const relY = y - startY;
  if (relX < 0 || relY < 0 || relY >= 7 * scale) return false;
  const charIdx = Math.floor(relX / charPitch);
  if (charIdx < 0 || charIdx >= text.length) return false;
  const glyph = FONT_5X7[text[charIdx]];
  if (!glyph) return false;
  const localX = Math.floor((relX - charIdx * charPitch) / scale);
  const localY = Math.floor(relY / scale);
  if (localX < 0 || localX >= 5 || localY < 0 || localY >= 7) return false;
  return glyph[localY][localX] === '1';
}

function measureBitmapText(text, scale, letterSpacing = 1) {
  if (!text.length) return 0;
  return (text.length * 5 + (text.length - 1) * letterSpacing) * scale;
}

/**
 * Encodes a 24-bit uncompressed Windows BMP with 2x2 supersampling anti-aliasing.
 */
function encode24BitBmp(width, height, samplePixel) {
  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelArraySize = rowStride * height;
  const fileSize = 54 + pixelArraySize;
  const buf = Buffer.alloc(fileSize, 0);

  // BMP File Header (14 bytes)
  buf.write('BM', 0, 2, 'ascii');
  buf.writeUInt32LE(fileSize, 2);
  buf.writeUInt32LE(0, 6);
  buf.writeUInt32LE(54, 10);

  // BITMAPINFOHEADER (40 bytes)
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(0, 30);
  buf.writeUInt32LE(pixelArraySize, 34);
  buf.writeInt32LE(2835, 38);
  buf.writeInt32LE(2835, 42);

  const offsets = [
    [-0.25, -0.25],
    [0.25, -0.25],
    [-0.25, 0.25],
    [0.25, 0.25],
  ];

  for (let y = 0; y < height; y++) {
    const bmpRow = height - 1 - y;
    const rowOffset = 54 + bmpRow * rowStride;
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (const [ox, oy] of offsets) {
        const s = samplePixel(x + 0.5 + ox, y + 0.5 + oy, width, height);
        r += s.r;
        g += s.g;
        b += s.b;
      }
      const pxOffset = rowOffset + x * 3;
      buf[pxOffset] = Math.round(b / 4);
      buf[pxOffset + 1] = Math.round(g / 4);
      buf[pxOffset + 2] = Math.round(r / 4);
    }
  }

  return buf;
}

/**
 * Modern 164x314 NSIS Installer Sidebar in Blood Orange & Olive with Isometric Sliced Orange emblem.
 */
function createSidebarBmp() {
  const folioWidth = measureBitmapText('FOLIO', 2, 2);
  const folioX = Math.round((164 - folioWidth) / 2);

  const subText = 'CLIENT CRM';
  const subWidth = measureBitmapText(subText, 1, 2);
  const subX = Math.round((164 - subWidth) / 2);

  return encode24BitBmp(164, 314, (x, y, w, h) => {
    // Rich architectural Deep Olive gradient
    let color = lerpColor(PALETTE.deepOlive, PALETTE.darkerOlive, y / h);

    // Subtle geometric diagonal architectural hairline pattern in background
    const diag = Math.abs(((x * 0.5 + y) % 28) - 14);
    if (diag < 0.55) {
      color = blendOver(color, PALETTE.oliveBorder, 0.14);
    }

    // Top 5px Blood Orange -> Terracotta gradient rule
    if (y < 5) {
      return lerpColor(PALETTE.bloodOrange, PALETTE.terracotta, x / w);
    }

    // Subtle right divider
    if (x >= w - 1) {
      return PALETTE.oliveBorder;
    }

    // Elevated isometric emblem card (centered at 82, 74, 88x88)
    const cardSdf = roundedBoxSdf(x, y, 82, 74, 44, 44, 14);
    if (cardSdf <= 0) {
      let cardBg = lerpColor(PALETTE.cardOlive, PALETTE.darkerOlive, (y - 30) / 88);
      if (y >= 30 && y <= 33 && Math.abs(x - 82) <= 32) {
        cardBg = PALETTE.bloodOrange;
      }
      // Map card inner box (x: 44..120, y: 36..112) into orange 0..64 space
      const u = ((x - 44) / 76) * 64;
      const v = ((y - 37) / 76) * 64;
      if (u >= 0 && u <= 64 && v >= 0 && v <= 64) {
        const orange = sampleIsometricOrange(u, v);
        if (orange.a > 0) {
          cardBg = blendOver(cardBg, orange, orange.a);
        }
      }
      return cardBg;
    }
    if (cardSdf > 0 && cardSdf <= 1.2) {
      return PALETTE.oliveBorder;
    }

    // Crisp "FOLIO" wordmark below emblem
    if (isPixelInBitmapText(x, y, 'FOLIO', folioX, 134, 2, 2)) {
      return PALETTE.warmPaper;
    }

    // Crisp "CLIENT CRM" subtitle
    if (isPixelInBitmapText(x, y, subText, subX, 155, 1, 2)) {
      return PALETTE.terracotta;
    }

    // Hairline architectural divider
    if (y >= 174 && y <= 175 && x >= 24 && x <= 140) {
      return PALETTE.oliveBorder;
    }

    // Three clean modern feature rows representing Docs, Notes & Reminders
    const rows = [
      { y: 194, accent: PALETTE.bloodOrange, w1: 72, w2: 46 },
      { y: 222, accent: PALETTE.terracotta, w1: 82, w2: 52 },
      { y: 250, accent: PALETTE.oliveLeafLight, w1: 68, w2: 58 },
    ];
    for (const row of rows) {
      const rowBox = roundedBoxSdf(x, y, 82, row.y + 5, 60, 10, 4);
      if (rowBox <= 0) {
        let rowBg = blendOver(color, PALETTE.cardOlive, 0.72);
        // Small crisp square indicator
        if (x >= 29 && x <= 35 && y >= row.y + 2 && y <= row.y + 8) {
          return row.accent;
        }
        // Two clean editorial skeleton lines
        if (x >= 43 && x <= 43 + row.w1 && y >= row.y + 1 && y <= row.y + 3.5) {
          return PALETTE.warmCream;
        }
        if (x >= 43 && x <= 43 + row.w2 && y >= row.y + 6.5 && y <= row.y + 8.5) {
          return PALETTE.oliveBorder;
        }
        return rowBg;
      }
    }

    // Bottom live-sync status footer bar
    if (y >= 288 && y <= 290 && x >= 24 && x <= 140) {
      return lerpColor(PALETTE.oliveBorder, PALETTE.bloodOrange, (x - 24) / 116);
    }

    return color;
  });
}

/**
 * Modern 150x57 NSIS Header Banner in Warm Paper (#FAF9F5) with Isometric Sliced Orange badge.
 */
function createHeaderBmp() {
  const folioWidth = measureBitmapText('FOLIO', 1, 2);
  return encode24BitBmp(150, 57, (x, y, w, h) => {
    let color = PALETTE.warmPaper;

    // Top 3px Blood Orange -> Terracotta bar
    if (y < 3) {
      return lerpColor(PALETTE.bloodOrange, PALETTE.terracotta, x / w);
    }

    // Bottom 1px hairline border
    if (y >= h - 1) {
      return PALETTE.warmBorder;
    }

    // Elevated Deep Olive square tile on the right containing the isometric sliced orange
    const badgeSdf = roundedBoxSdf(x, y, 121, 30, 18, 18, 6);
    if (badgeSdf <= 0) {
      let badgeBg = PALETTE.deepOlive;
      const u = ((x - 104) / 34) * 64;
      const v = ((y - 13) / 34) * 64;
      if (u >= 0 && u <= 64 && v >= 0 && v <= 64) {
        const orange = sampleIsometricOrange(u, v);
        if (orange.a > 0) {
          badgeBg = blendOver(badgeBg, orange, orange.a);
        }
      }
      return badgeBg;
    }

    // Crisp "FOLIO" label to the left of the emblem
    const textX = 95 - folioWidth;
    if (isPixelInBitmapText(x, y, 'FOLIO', textX, 21, 1, 2)) {
      return PALETTE.deepOlive;
    }
    if (y >= 33 && y <= 35 && x >= textX + 8 && x <= 95) {
      return PALETTE.bloodOrange;
    }

    return color;
  });
}

/**
 * Renders a single 32-bit ARGB icon frame (DIB + AND mask) for Windows .ico.
 */
function renderIconFrame(size) {
  const xorMaskSize = size * size * 4;
  const andRowStride = Math.ceil(size / 32) * 4;
  const andMaskSize = andRowStride * size;
  const dibHeaderSize = 40;
  const buf = Buffer.alloc(dibHeaderSize + xorMaskSize + andMaskSize, 0);

  buf.writeUInt32LE(40, 0);
  buf.writeInt32LE(size, 4);
  buf.writeInt32LE(size * 2, 8);
  buf.writeUInt16LE(1, 12);
  buf.writeUInt16LE(32, 14);
  buf.writeUInt32LE(0, 16);
  buf.writeUInt32LE(xorMaskSize + andMaskSize, 20);

  const offsets = [
    [-0.25, -0.25],
    [0.25, -0.25],
    [-0.25, 0.25],
    [0.25, 0.25],
  ];

  const pixelOffset = dibHeaderSize;

  for (let y = 0; y < size; y++) {
    const bmpRow = size - 1 - y;
    for (let x = 0; x < size; x++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (const [ox, oy] of offsets) {
        const px = ((x + 0.5 + ox) / size) * 256;
        const py = ((y + 0.5 + oy) / size) * 256;

        // Rounded Deep Olive architectural icon tile
        const tileSdf = roundedBoxSdf(px, py, 128, 128, 114, 114, 44);
        if (tileSdf > 0) {
          continue;
        }

        let sample = lerpColor(PALETTE.deepOlive, PALETTE.darkerOlive, py / 256);
        // Subtle top blood-orange hairline rim inside tile
        if (py >= 14 && py <= 26) {
          sample = lerpColor(PALETTE.bloodOrange, PALETTE.terracotta, px / 256);
        } else if (tileSdf > -4.5) {
          sample = blendOver(sample, PALETTE.oliveBorder, 0.6);
        }

        // Isometric sliced orange centered inside the tile (padding 26px)
        const u = ((px - 26) / 204) * 64;
        const v = ((py - 30) / 204) * 64;
        if (u >= 0 && u <= 64 && v >= 0 && v <= 64) {
          const orange = sampleIsometricOrange(u, v);
          if (orange.a > 0) {
            sample = blendOver(sample, orange, orange.a);
          }
        }

        accR += sample.r;
        accG += sample.g;
        accB += sample.b;
        accA += 1;
      }

      const idx = pixelOffset + (bmpRow * size + x) * 4;
      if (accA === 0) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
      } else {
        buf[idx] = Math.round(accB / accA);
        buf[idx + 1] = Math.round(accG / accA);
        buf[idx + 2] = Math.round(accR / accA);
        buf[idx + 3] = Math.round((accA / 4) * 255);
      }
    }
  }

  return buf;
}

/**
 * Builds a multi-resolution Windows .ico containing 256x256, 64x64, 48x48, and 32x32 frames.
 */
function createFolioIco() {
  const sizes = [256, 64, 48, 32];
  const frames = sizes.map((size) => ({ size, data: renderIconFrame(size) }));
  const headerSize = 6 + frames.length * 16;
  const totalSize =
    headerSize + frames.reduce((sum, f) => sum + f.data.length, 0);
  const buf = Buffer.alloc(totalSize, 0);

  // ICONDIR header
  buf.writeUInt16LE(0, 0);
  buf.writeUInt16LE(1, 2);
  buf.writeUInt16LE(frames.length, 4);

  let dataOffset = headerSize;
  frames.forEach((frame, index) => {
    const entryOffset = 6 + index * 16;
    buf.writeUInt8(frame.size >= 256 ? 0 : frame.size, entryOffset);
    buf.writeUInt8(frame.size >= 256 ? 0 : frame.size, entryOffset + 1);
    buf.writeUInt8(0, entryOffset + 2);
    buf.writeUInt8(0, entryOffset + 3);
    buf.writeUInt16LE(1, entryOffset + 4);
    buf.writeUInt16LE(32, entryOffset + 6);
    buf.writeUInt32LE(frame.data.length, entryOffset + 8);
    buf.writeUInt32LE(dataOffset, entryOffset + 12);

    frame.data.copy(buf, dataOffset);
    dataOffset += frame.data.length;
  });

  return buf;
}

/**
 * Modern, high-craft NSIS installer script with editorial copy and smooth finish flow.
 * Uses properly escaped $\r$\n line breaks and !ifdef/!undef guards so makensis never fails.
 */
function createCustomNsisScript() {
  const nl = '$\\r$\\n';
  const safeDefine = (name, value) =>
    [
      `  !ifdef ${name}`,
      `    !undef ${name}`,
      `  !endif`,
      value !== undefined ? `  !define ${name} "${value}"` : `  !define ${name}`,
    ].join('\n');

  return [
    '; Folio - Modern Blood Orange & Olive Custom NSIS Installer',
    '!macro customHeader',
    '  BrandingText "Folio Desktop  |  Client CRM & Knowledgebase"',
    '',
    safeDefine('MUI_WELCOMEPAGE_TITLE', 'Welcome to Folio'),
    safeDefine('MUI_WELCOMEPAGE_TITLE_3LINES'),
    safeDefine(
      'MUI_WELCOMEPAGE_TEXT',
      `Set up your focused desktop workspace for client directories, collaborative documents, team notes, and smart reminders.${nl}${nl}Once installed, Folio stays automatically synced with your latest live updates.${nl}${nl}Click Next to begin.`,
    ),
    '',
    safeDefine(
      'MUI_DIRECTORYPAGE_TEXT_TOP',
      'Choose where Folio should be installed on your computer. Your team data remains safely synced in the cloud.',
    ),
    '',
    safeDefine('MUI_FINISHPAGE_TITLE', 'Folio is Ready'),
    safeDefine(
      'MUI_FINISHPAGE_TEXT',
      `Folio has been installed on your computer with Desktop and Start Menu shortcuts.${nl}${nl}Click Finish to launch your workspace right away.`,
    ),
    safeDefine('MUI_FINISHPAGE_RUN_TEXT', 'Launch Folio Desktop now'),
    '!macroend',
    '',
    '!macro customInit',
    '  ; Clean, zero-clutter install initialization',
    '!macroend',
    '',
  ].join('\n');
}

export function generateInstallerAssets() {
  fs.mkdirSync(BUILD_DIR, { recursive: true });

  const sidebarBmp = createSidebarBmp();
  const headerBmp = createHeaderBmp();
  const iconIco = createFolioIco();
  const nsisScript = createCustomNsisScript();

  fs.writeFileSync(path.join(BUILD_DIR, 'installerSidebar.bmp'), sidebarBmp);
  fs.writeFileSync(path.join(BUILD_DIR, 'uninstallerSidebar.bmp'), sidebarBmp);
  fs.writeFileSync(path.join(BUILD_DIR, 'installerHeader.bmp'), headerBmp);
  fs.writeFileSync(path.join(BUILD_DIR, 'icon.ico'), iconIco);
  fs.writeFileSync(path.join(BUILD_DIR, 'installerIcon.ico'), iconIco);
  fs.writeFileSync(path.join(BUILD_DIR, 'uninstallerIcon.ico'), iconIco);
  fs.writeFileSync(path.join(BUILD_DIR, 'installer.nsh'), nsisScript, 'utf8');

  return {
    sidebarBytes: sidebarBmp.length,
    headerBytes: headerBmp.length,
    iconBytes: iconIco.length,
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const result = generateInstallerAssets();
  console.log(
    `[Folio Installer Assets] Generated isometric orange icon & modern NSIS graphics in /build (icon: ${result.iconBytes}B, sidebar: ${result.sidebarBytes}B, header: ${result.headerBytes}B)`,
  );
}
