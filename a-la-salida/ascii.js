/* Text mode: everything on the screen is made of characters of the font, in
 * 16 colors. There are two sizes: the text of the game is a grid of 80x24
 * characters, and the figures and the background use characters of half that
 * size, that is, 160x48.
 *
 * Sizes: a small character is CW x CH (4x8) units, and FW x FH (8x16) pixels
 * of the font. The screen is 640x384 units. */

var CW = 4, CH = 8, FW = CHAR_WIDTH, FH = CHAR_HEIGHT;
var PX = FW / CW;                /* pixels per unit */

var RGB = [];
for (var i = 0; i < 16; i++) RGB.push(hex_color(PALETTE[i]));

function hex_color(s) {
    return [parseInt(s.substr(1, 2), 16), parseInt(s.substr(3, 2), 16), parseInt(s.substr(5, 2), 16)];
}

function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function css(c) {
    return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')';
}

function pack_color(c) {
    return (0xff000000 | (Math.round(c[2]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[0])) >>> 0;
}

var PACKED = RGB.map(pack_color);

function make_canvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}

/* Draws one character in an array of pixels. Colors are packed; 0 is
 * transparent */
function blit_glyph(pixels, width, x, y, ch, fg, bg) {
    var rows = CHAR_TABLE[ch];
    for (var j = 0; j < FH; j++) {
        var bits = rows[j], p = (y + j) * width + x;
        for (var i = 0; i < FW; i++, bits >>= 1) pixels[p + i] = bits & 1 ? fg : bg;
    }
}

/* All the characters in the 16 colors */
var atlas = (function () {
    var c = make_canvas(256 * FW, 16 * FH), ctx = c.getContext('2d');
    var image = ctx.createImageData(c.width, c.height), px = new Uint32Array(image.data.buffer);
    for (var color = 0; color < 16; color++) {
        for (var ch = 0; ch < 256; ch++) blit_glyph(px, c.width, ch * FW, color * FH, ch, PACKED[color], 0);
    }
    ctx.putImageData(image, 0, 0);
    return c;
})();

/* ctx is in pixels; size: 1 for small characters, 2 for the text */
function draw_char(ctx, ch, color, x, y, size) {
    ctx.drawImage(atlas, ch * FW, color * FH, FW, FH, Math.round(x), Math.round(y), FW * size, FH * size);
}

/*** From drawings to characters ***/

/* The shape of a character, as 32 bits: one for each unit of its cell */
function glyph_shape(ch) {
    var shape = 0;
    for (var y = 0; y < CH; y++) {
        for (var x = 0; x < CW; x++) {
            var n = 0;
            for (var k = 0; k < 4; k++) n += CHAR_TABLE[ch][2 * y + (k >> 1)] >> (2 * x + (k & 1)) & 1;
            if (n >= 2) shape |= 1 << (y * CW + x);
        }
    }
    return shape;
}

function count_bits(n) {
    n -= n >>> 1 & 0x55555555;
    n = (n & 0x33333333) + (n >>> 2 & 0x33333333);
    return Math.imul(n + (n >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/* The characters for the edges of the figures */
var EDGE_CHARS = [];
(function () {
    var s = "!\"'()*+,-./:;<=>?@LJTVY[\\]^_`bdjlqpt{|}~#%&oO08mMwWvuUnAX";
    for (var i = 0; i < s.length; i++) EDGE_CHARS.push(s.charCodeAt(i));
    [219, 220, 221, 222, 223, 254].forEach(function (c) { EDGE_CHARS.push(c); });
})();
var EDGE_SHAPES = new Int32Array(EDGE_CHARS.map(glyph_shape));

var best_cache = new Map();

/* The character that looks more like some shape */
function best_char(shape) {
    var found = best_cache.get(shape);
    if (found !== undefined) return found;
    var best = 0, best_error = 99;
    for (var i = 0; i < EDGE_SHAPES.length; i++) {
        var error = count_bits(EDGE_SHAPES[i] ^ shape);
        if (error < best_error) {
            best = i;
            best_error = error;
        }
    }
    if (best_cache.size > 60000) best_cache.clear();
    best_cache.set(shape, EDGE_CHARS[best]);
    return EDGE_CHARS[best];
}

/* Which of the 16 colors is used for each one, for colors of 5 bits per
 * component. The hue comes first: a dark green is green and not gray, and it
 * is the character that makes it dark */
var NEAREST = (function () {
    var table = new Uint8Array(32768);
    for (var k = 0; k < 32768; k++) {
        var r = (k & 31) / 31, g = (k >> 5 & 31) / 31, b = (k >> 10) / 31;
        var hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, c;
        if (hi < 0.17) {
            c = 0;
        } else if (d / hi < (b == hi ? (hi < 0.42 ? 0.55 : 0.36) : 0.2)) {
            c = hi > 0.84 ? 15 : hi > 0.5 ? 7 : 8;
        } else {
            var hue = hi == r ? (g - b) / d : hi == g ? 2 + (b - r) / d : 4 + (r - g) / d;
            if (hue < 0) hue += 6;
            if (hue < 0.27 || hue > 5.6) c = hi > 0.75 ? 12 : 4;
            else if (hue < 1.25) c = hi > 0.86 && (hue > 0.72 || d / hi > 0.68) && hue > 0.45 ? 14 : 6;
            else if (hue < 2.65) c = hi > 0.7 ? 10 : 2;
            else if (hue < 3.4) c = hi > 0.74 ? 11 : 3;
            else if (hue < 4.4) c = hi > 0.5 ? 9 : 1;
            else c = hi > 0.82 ? 13 : 5;
        }
        table[k] = c;
    }
    return table;
})();

/* How the inside of the figures is filled, from light to dark: how much light
 * it needs, compared to the color, and the character */
var FILL = [[0.84, 219], [0.72, 178], [0.6, 35 /* # */], [0.48, 37 /* % */], [0.36, 43 /* + */], [0, 58 /* : */]];

var LUMA = RGB.map(function (c) { return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; });

/* A drawing of cols x rows small characters, that is made with the usual
 * operations of a canvas (in units) and then becomes text */
function Sprite(cols, rows) {
    var that = this;
    var source = make_canvas(cols * CW, rows * CH);
    var ctx = source.getContext('2d', {willReadFrequently: true});
    var target = make_canvas(cols * FW, rows * FH), target_ctx = target.getContext('2d');
    var image = target_ctx.createImageData(target.width, target.height);
    var out = new Uint32Array(image.data.buffer);
    var index = new Int8Array(CW * CH), counts = new Uint8Array(17);

    that.cols = cols;
    that.rows = rows;
    that.canvas = target;

    that.begin = function () {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, source.width, source.height);
        ctx.lineCap = ctx.lineJoin = 'round';
        return ctx;
    };

    that.end = function () {
        var px = ctx.getImageData(0, 0, source.width, source.height).data, stride = source.width * 4;
        out.fill(0);
        for (var row = 0; row < rows; row++) {
            for (var col = 0; col < cols; col++) convert(px, stride, col, row);
        }
        target_ctx.putImageData(image, 0, 0);
    };

    function convert(px, stride, col, row) {
        var x, y, n = 0, k, luma = 0, solid = 0;
        counts.fill(0);
        for (y = 0; y < CH; y++) {
            var p = (row * CH + y) * stride + col * CW * 4;
            for (x = 0; x < CW; x++, p += 4, n++) {
                if (px[p + 3] < 128) {
                    index[n] = 16;
                } else {
                    index[n] = NEAREST[px[p] >> 3 | (px[p + 1] >> 3) << 5 | (px[p + 2] >> 3) << 10];
                    luma += 0.3 * px[p] + 0.59 * px[p + 1] + 0.11 * px[p + 2];
                    solid++;
                }
                counts[index[n]]++;
            }
        }
        if (solid < 3) return;
        /* The two most common colors (16: nothing) */
        var a = 0, b = -1;
        for (k = 1; k < 17; k++) if (counts[k] > counts[a]) a = k;
        for (k = 0; k < 17; k++) if (k != a && counts[k] > 0 && (b < 0 || counts[k] > counts[b])) b = k;
        var ch, fg, bg;
        if (b < 0 || counts[b] < 3) {
            if (a == 16) return;
            /* Inside */
            fg = a;
            bg = 0;
            if (a == 0) {
                ch = 32;
            } else {
                var light = luma / solid / LUMA[a];
                for (k = 0; light < FILL[k][0]; k++) { /* the next one */ }
                ch = FILL[k][1];
            }
        } else {
            if (b == 16) {
                b = a;
                a = 16;
            }
            /* An edge. The character is of color b, over a */
            var shape = 0;
            for (n = 0; n < CW * CH; n++) {
                k = index[n];
                if (k != a && k != b) k = nearer(k, a, b);
                if (k == b) shape |= 1 << n;
            }
            if (a == 0 || a == 16 || count_bits(shape ^ glyph_shape_of(shape)) <= count_bits(~shape ^ glyph_shape_of(~shape))) {
                ch = best_char(shape);
                fg = b;
                bg = a;
            } else {
                ch = best_char(~shape);
                fg = a;
                bg = b;
            }
        }
        blit_glyph(out, target.width, col * FW, row * FH, ch, PACKED[fg], bg == 16 ? 0 : PACKED[bg]);
    }

    function nearer(k, a, b) {
        if (a == 16 || k == 16) return k == 16 ? (a == 16 ? a : b) : b;
        function d(p, q) {
            return Math.abs(RGB[p][0] - RGB[q][0]) + Math.abs(RGB[p][1] - RGB[q][1]) + Math.abs(RGB[p][2] - RGB[q][2]);
        }
        return d(k, a) < d(k, b) ? a : b;
    }
}

var SHAPE_OF = {};
EDGE_CHARS.forEach(function (c, i) { SHAPE_OF[c] = EDGE_SHAPES[i]; });

function glyph_shape_of(shape) { return SHAPE_OF[best_char(shape)]; }

/*** The text of the game ***/

/* A character with a black outline, so that it can be read over anything:
 * [canvas, margin]. size: pixels of the screen per pixel of the font */
var OUTLINE = 1;                 /* in pixels of the font */

function outlined(ch, color, size) {
    var key = ch + ',' + color + ',' + size;
    if (outlined[key]) return outlined[key];
    var m = OUTLINE * size, c = make_canvas(FW * size + 2 * m, FH * size + 2 * m), ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (var y = -1; y <= 1; y++) {
        for (var x = -1; x <= 1; x++) draw_char(ctx, ch, 0, m + x * m, m + y * m, size);
    }
    draw_char(ctx, ch, color, m, m, size);
    return outlined[key] = c;
}

function TextScreen(cols, rows) {
    var that = this;
    var cells = {}, changed = false;
    var canvas = make_canvas(cols * 2 * FW, rows * 2 * FH), ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    that.clear = function () {
        cells = {};
        changed = true;
    };

    /* row and col start from 1. The spaces are transparent */
    that.print = function (row, col, string, color) {
        for (var i = 0; i < string.length; i++, col++) {
            if (row < 1 || row > rows || col < 1 || col > cols) continue;
            var ch = string.charCodeAt(i), n = row * (cols + 1) + col, old = cells[n];
            if (ch == 32) {
                if (!old) continue;
                delete cells[n];
            } else {
                if (old && old[2] == ch && old[3] == color) continue;
                cells[n] = [(col - 1) * 2 * FW, (row - 1) * 2 * FH, ch, color];
            }
            changed = true;
        }
    };

    /* The picture. First all the outlines: they go under the other characters */
    that.canvas = function () {
        if (!changed) return canvas;
        changed = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        var list = Object.keys(cells).map(function (n) { return cells[n]; });
        list.forEach(function (c) { ctx.drawImage(outlined(c[2], 0, 2), c[0] - 2 * OUTLINE, c[1] - 2 * OUTLINE); });
        list.forEach(function (c) { draw_char(ctx, c[2], c[3], c[0], c[1], 2); });
        return canvas;
    };
}
