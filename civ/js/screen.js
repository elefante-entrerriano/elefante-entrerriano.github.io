/* The text screen: a grid of 8x16 characters drawn with the bitmap font
 * on a canvas, as the original SDL version does. */

var MAP_WIDTH_TILES = 100;
var MAP_HEIGHT_TILES = 30;
var INFO_WIDTH_TILES = 33;
var SCREEN_WIDTH_TILES = MAP_WIDTH_TILES + INFO_WIDTH_TILES;
var SCREEN_HEIGHT_TILES = MAP_HEIGHT_TILES;
var SCREEN_WIDTH = CHAR_WIDTH * SCREEN_WIDTH_TILES;
var SCREEN_HEIGHT = CHAR_HEIGHT * SCREEN_HEIGHT_TILES + 2;

var COL_BLACK = [0, 0, 0];
var COL_GRAY = [128, 128, 128];
var COL_WHITE = [255, 255, 255];
var COL_LIGHTGREEN = [0, 255, 0];
var COL_RED = [255, 0, 0];
var COL_BLUE = [0, 0, 128];
var COL_GREEN = [0, 128, 0];
var COL_YELLOW = [255, 255, 0];
var COL_CYAN = [0, 255, 255];
var COL_DARKBLUE = [0, 0, 96];
/* Terrain colors */
var COLT_BLUE = [64, 64, 128];
var COLT_YELLOW = [128, 128, 64];
var COLT_BROWN = [64, 64, 0];
var COLT_GREEN = [0, 128, 0];
var COLT_LIGHTGREEN = [64, 128, 64];
var COLT_LIGHTCYAN = [64, 128, 128];
var COLT_LIGHTGRAY = [128, 128, 128];
var COL_ROAD = [175, 115, 50];
var COL_RAIL = [210, 210, 210];
/* The frame around the map, and the titles on it */
var COL_FRAME = [118, 118, 118], COL_FRAME_BG = [58, 58, 58];
var COL_TITLE_BG = [192, 192, 192];
var COL_HEADING = [255, 255, 0];
var COL_DIM = [140, 140, 140];
var COL_DISABLED = [85, 85, 85];
var COL_FOOD = [0, 220, 0];
var COL_SHIELDS = [220, 160, 40];
var COL_TRADE = [0, 200, 255];

/* Display styles. 'fill' (the default): any size, drawn at the next whole
 * number of screen pixels per font pixel and scaled down smoothly by the
 * browser: the screen fills the window, with regular letters and slightly
 * soft edges. 'sharp': every pixel of the font is the same whole number of
 * screen pixels, so the letters keep their exact shape; the size goes in
 * steps. */
var DISPLAY_STYLES = ['fill', 'sharp'];

/* The screen records what is drawn on it in logical pixels (CHAR_WIDTH x
 * CHAR_HEIGHT per text cell) and paints it on the canvas at the display's own
 * resolution, so that the text stays sharp at any size or browser zoom.
 * Glyph shapes are built from the bitmap font for each size and cached. */
var Screen = {
  canvas: null, ctx: null,
  ops: [],                  /* display list of the frame being drawn */
  style: 'fill',
  cw: CHAR_WIDTH, ch: CHAR_HEIGHT,   /* cell size in device pixels */
  glyphCache: null, masks: null, atlases: null, tint: null,
  painted: null, paintedSize: null,

  init: function (canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.loadOptions();
    this.resize(1);
  },

  loadOptions: function () {
    try {
      var o = JSON.parse(window.localStorage.getItem('civjs-display') || '{}');
      if (DISPLAY_STYLES.indexOf(o.style) >= 0) this.style = o.style;
    } catch (e) { /* defaults */ }
  },

  saveOptions: function () {
    try {
      window.localStorage.setItem('civjs-display', JSON.stringify(
        {style: this.style}));
    } catch (e) { /* not saved */ }
  },

  /* Sizes the canvas for `scale` (a whole number) canvas pixels per pixel
   * of the font; returns the canvas size */
  resize: function (scale) {
    scale = Math.max(1, Math.round(scale));
    var cw = CHAR_WIDTH * scale, ch = CHAR_HEIGHT * scale;
    if (cw !== this.cw || ch !== this.ch || !this.glyphCache) {
      this.cw = cw;
      this.ch = ch;
      this.glyphCache = {};
      this.masks = null;
      this.atlases = [];
    }
    var dw = SCREEN_WIDTH_TILES * cw, dh = this.dy(SCREEN_HEIGHT);
    if (this.canvas.width !== dw) this.canvas.width = dw;
    if (this.canvas.height !== dh) this.canvas.height = dh;
    return [dw, dh];
  },

  setStyle: function (style) {
    this.style = style;
    this.glyphCache = null;
    this.saveOptions();
  },

  /* Logical pixel coordinates to device pixels: text cells land on whole
   * device pixels and all have the same size */
  dx: function (x) {
    var i = Math.floor(x / CHAR_WIDTH);
    return i * this.cw + Math.round((x - i * CHAR_WIDTH) * this.cw / CHAR_WIDTH);
  },

  dy: function (y) {
    var j = Math.floor(y / CHAR_HEIGHT);
    return j * this.ch +
           Math.round((y - j * CHAR_HEIGHT) * this.ch / CHAR_HEIGHT);
  },

  pack: function (c) {
    return (0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  },

  css: function (c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; },

  clear: function () {
    this.ops = [];
    this.rect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT, COL_BLACK);
  },

  rect: function (x, y, w, h, color) {
    var x1 = Math.min(x + w, SCREEN_WIDTH), y1 = Math.min(y + h, SCREEN_HEIGHT);
    x = Math.max(x, 0);
    y = Math.max(y, 0);
    if (x1 > x && y1 > y) this.ops.push({k: 0, x: x, y: y, x1: x1, y1: y1, c: color});
  },

  rectCoords: function (x0, y0, x1, y1, color) {
    this.rect(x0, y0, x1 + 1 - x0, y1 + 1 - y0, color);
  },

  pixel: function (x, y, color) { this.rect(x, y, 1, 1, color); },

  /* A w x h block of pixels, colors given as [r, g, b] arrays row by row */
  bitmap: function (x, y, w, h, colors) {
    this.ops.push({k: 2, x: x, y: y, w: w, h: h, colors: colors});
  },

  /* A character at text cell (i, j); null colors are transparent */
  putChar: function (i, j, chr, fg, bg) {
    if (i < 0 || j < 0 || i >= SCREEN_WIDTH_TILES || j > SCREEN_HEIGHT_TILES)
      return;
    var x = i * CHAR_WIDTH, y = j * CHAR_HEIGHT;
    if (bg) this.rect(x, y, CHAR_WIDTH, CHAR_HEIGHT, bg);
    chr &= 0xff;
    if (fg && chr !== 0 && chr !== 32 && chr !== 255)
      this.ops.push({k: 1, i: i, j: j, chr: chr, c: fg});
  },

  putText: function (i, j, s, fg, bg) {
    for (var k = 0; k < s.length; k++)
      this.putChar(i + k, j, s.charCodeAt(k), fg, bg);
  },

  /* Text between backquotes is highlighted; '|' is drawn in llcolor */
  putHighlighted: function (i, j, s, fg, ll, hl, bg) {
    var highlight = false, ii = i;
    for (var k = 0; k < s.length; k++) {
      var c = s.charCodeAt(k);
      if (c === 96) { highlight = !highlight; continue; }
      this.putChar(ii++, j, c, c === 124 ? ll : highlight ? hl : fg, bg);
    }
  },

  sameColor: function (u, v) {
    return u === v || (u[0] === v[0] && u[1] === v[1] && u[2] === v[2]);
  },

  /* Whether two display list entries draw the same */
  sameOp: function (p, q) {
    if (p.k !== q.k) return false;
    if (p.k === 0)
      return p.x === q.x && p.y === q.y && p.x1 === q.x1 && p.y1 === q.y1 &&
             this.sameColor(p.c, q.c);
    if (p.k === 1)
      return p.i === q.i && p.j === q.j && p.chr === q.chr &&
             this.sameColor(p.c, q.c);
    if (p.x !== q.x || p.y !== q.y || p.w !== q.w || p.h !== q.h) return false;
    for (var k = 0; k < p.colors.length; k++)
      if (!this.sameColor(p.colors[k], q.colors[k])) return false;
    return true;
  },

  /* The text rows each entry of a display list touches */
  rowsOf: function (ops) {
    var rows = [];
    for (var j = 0; j <= SCREEN_HEIGHT_TILES; j++) rows.push([]);
    for (var n = 0; n < ops.length; n++) {
      var op = ops[n], j0, j1;
      if (op.k === 1) j0 = j1 = op.j;
      else {
        var y1 = op.k === 0 ? op.y1 : op.y + op.h;
        j0 = Math.floor(op.y / CHAR_HEIGHT);
        j1 = Math.min(SCREEN_HEIGHT_TILES, Math.floor((y1 - 1) / CHAR_HEIGHT));
      }
      for (j = j0; j <= j1; j++) rows[j].push(n);
    }
    return rows;
  },

  /* Paints the frame, only the rows that changed since the last one */
  flip: function () {
    if (!this.glyphCache) this.resize(this.cw / CHAR_WIDTH);
    var ops = this.ops, rows = this.rowsOf(ops), old = this.painted;
    var size = this.canvas.width + 'x' + this.canvas.height + this.style;
    var all = size !== this.paintedSize || !old;
    var dirty = [], j, k;
    for (j = 0; j < rows.length; j++) {
      var same = !all && rows[j].length === old.rows[j].length;
      for (k = 0; same && k < rows[j].length; k++)
        same = this.sameOp(ops[rows[j][k]], old.ops[old.rows[j][k]]);
      dirty.push(!same);
    }
    this.painted = {ops: ops, rows: rows};
    this.paintedSize = size;
    /* Repaint each band of changed rows, clipped to it */
    for (j = 0; j < rows.length; j++) {
      if (!dirty[j]) continue;
      var j1 = j;
      while (j1 + 1 < rows.length && dirty[j1 + 1]) j1++;
      var y0 = this.dy(j * CHAR_HEIGHT);
      var y1 = Math.min(this.canvas.height, this.dy((j1 + 1) * CHAR_HEIGHT));
      var seen = {}, list = [];
      for (k = j; k <= j1; k++)
        rows[k].forEach(function (n) {
          if (!seen[n]) { seen[n] = true; list.push(n); }
        });
      list.sort(function (a, b) { return a - b; });
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.rect(0, y0, this.canvas.width, y1 - y0);
      this.ctx.clip();
      this.paint(list);
      this.ctx.restore();
      j = j1;
    }
  },

  paint: function (list) {
    var ctx = this.ctx, ops = this.ops, cw = this.cw, ch = this.ch;
    var lastColor = null;
    for (var m = 0; m < list.length; m++) {
      var op = ops[list[m]];
      if (op.k === 0) {
        if (op.c !== lastColor) {
          ctx.fillStyle = this.css(op.c);
          lastColor = op.c;
        }
        var x0 = this.dx(op.x), y0 = this.dy(op.y);
        ctx.fillRect(x0, y0, this.dx(op.x1) - x0, this.dy(op.y1) - y0);
      } else if (op.k === 1) {
        var g = this.glyph(op.chr, op.c);
        ctx.drawImage(g.canvas, g.x, g.y, cw, ch, op.i * cw, op.j * ch, cw, ch);
      } else {
        this.drawBitmap(op);
      }
    }
  },

  drawBitmap: function (op) {
    var c = document.createElement('canvas');
    c.width = op.w;
    c.height = op.h;
    var cx = c.getContext('2d'), img = cx.createImageData(op.w, op.h);
    var buf = new Uint32Array(img.data.buffer);
    for (var k = 0; k < op.colors.length; k++) buf[k] = this.pack(op.colors[k]);
    cx.putImageData(img, 0, 0);
    var x0 = this.dx(op.x), y0 = this.dy(op.y);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(c, x0, y0, this.dx(op.x + op.w) - x0,
                       this.dy(op.y + op.h) - y0);
  },

  /* A glyph in a color: its place in one of the atlas canvases */
  glyph: function (chr, color) {
    var key = chr + ':' + color[0] + ',' + color[1] + ',' + color[2];
    var g = this.glyphCache[key];
    if (g) return g;
    if (!this.masks) this.buildMasks();
    var cw = this.cw, ch = this.ch, perRow = 32, perAtlas = perRow * 32;
    var n = Object.keys(this.glyphCache).length, a = Math.floor(n / perAtlas);
    if (!this.atlases[a]) {
      var c = document.createElement('canvas');
      c.width = perRow * cw;
      c.height = 32 * ch;
      this.atlases[a] = c;
    }
    var slot = n % perAtlas;
    g = {canvas: this.atlases[a], x: (slot % perRow) * cw,
         y: Math.floor(slot / perRow) * ch};
    /* Tint the white mask */
    var t = this.tint, tc = t.getContext('2d');
    tc.globalCompositeOperation = 'copy';
    tc.drawImage(this.masks, (chr % 16) * cw, Math.floor(chr / 16) * ch, cw, ch,
                 0, 0, cw, ch);
    tc.globalCompositeOperation = 'source-in';
    tc.fillStyle = this.css(color);
    tc.fillRect(0, 0, cw, ch);
    var ac = g.canvas.getContext('2d');
    ac.clearRect(g.x, g.y, cw, ch);
    ac.drawImage(t, 0, 0, cw, ch, g.x, g.y, cw, ch);
    this.glyphCache[key] = g;
    return g;
  },

  /* White shapes of the 256 characters at the current cell size */
  buildMasks: function () {
    var cw = this.cw, ch = this.ch;
    var c = document.createElement('canvas');
    c.width = 16 * cw;
    c.height = 16 * ch;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    for (var chr = 0; chr < 256; chr++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect((chr % 16) * cw, Math.floor(chr / 16) * ch, cw, ch);
      ctx.clip();
      ctx.translate((chr % 16) * cw, Math.floor(chr / 16) * ch);
      ctx.beginPath();
      this.glyphPath(ctx, chr);
      ctx.fill();
      ctx.restore();
    }
    this.masks = c;
    this.tint = document.createElement('canvas');
    this.tint.width = cw;
    this.tint.height = ch;
  },

  /* Whether pixel (x, y) of a character is lit */
  lit: function (chr, x, y) {
    if (x < 0 || y < 0 || y >= CHAR_HEIGHT || x >= CHAR_WIDTH) return false;
    return (CHAR_TABLE[chr][y] >> x & 1) === 1;
  },

  /* The shape of a character within its cell: its lit pixels, each a block
   * of scale x scale canvas pixels */
  glyphPath: function (ctx, chr) {
    var cw = this.cw, ch = this.ch;
    function X(gx) { return Math.round(gx * cw / CHAR_WIDTH); }
    function Y(gy) { return Math.round(gy * ch / CHAR_HEIGHT); }
    var x, y;
    for (y = 0; y < CHAR_HEIGHT; y++) {
      x = 0;
      while (x < CHAR_WIDTH) {
        if (!this.lit(chr, x, y)) { x++; continue; }
        var x1 = x;
        while (x1 < CHAR_WIDTH && this.lit(chr, x1, y)) x1++;
        ctx.rect(X(x), Y(y), X(x1) - X(x), Y(y + 1) - Y(y));
        x = x1;
      }
    }
  }
};

/*** Text helpers ***/

function padRight(s, n) {
  s = String(s);
  while (s.length < n) s += ' ';
  return s;
}

function padLeft(s, n) {
  s = String(s);
  while (s.length < n) s = ' ' + s;
  return s;
}

function signed(n) { return (n >= 0 ? '+' : '') + n; }

function truncate(s, n) { return String(s).slice(0, Math.max(n, 0)); }

function repeat(s, n) { return n > 0 ? new Array(n + 1).join(s) : ''; }

/* Splits a text into lines of at most `width` characters */
function wrapText(text, width) {
  var lines = [], line = '';
  text.split(/\s+/).forEach(function (word) {
    if (!word) return;
    if (line && line.length + 1 + word.length > width) {
      lines.push(line);
      line = '';
    }
    line += (line ? ' ' : '') + word;
  });
  if (line || lines.length === 0) lines.push(line);
  return lines;
}

/* Joins words into lines of at most `width` characters */
function wrapWords(words, sep, width) {
  var lines = [], line = '';
  words.forEach(function (w) {
    var extra = line ? sep.length : 0;
    if (line && line.length + extra + w.length > width) {
      lines.push(line);
      line = '';
    }
    line += (line ? sep : '') + w;
  });
  if (line) lines.push(line);
  return lines;
}

function tribeBg(tribeId) { return TRIBE[tribeId].bg; }

function tribeFg(tribeId) {
  var c = TRIBE[tribeId].bg;
  var luma = 299 * c[0] + 587 * c[1] + 114 * c[2];
  return luma > 128 * 1000 ? COL_BLACK : COL_WHITE;
}
