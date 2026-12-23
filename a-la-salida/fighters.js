/* The fighters: ASCII art puppets.
 *
 * Each one is made of flat pieces of text that never change: they are only
 * moved and turned around their joints. The long things (necks, tails,
 * trunks...) are ropes: rows or columns of characters that follow a curve.
 *
 * Coordinates: the unit is the width of a character, and characters are 2
 * units tall. (0, 0) is the ground between the feet, and y goes down. Each one
 * is written looking to one side (dir); to look to the
 * other they are mirrored, but not the letters.
 *
 * What moves them (see Fighter in scene.js):
 *   punch, kick   how extended the attack is, from about -0.2 (windup) to 1
 *   walk, phase   how much it is walking, and the angle of the step
 *   hurt, win     from 0 to 1
 *   crouch, block, air   from 0 to 1 too
 *   time          in ms, for breathing, tails, etc. */

/*** The pieces ***/

/* The characters of the font from 128 */
var CP437 = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■";
var BLANK = '`';                 /* black; a space is transparent */
var DETAIL = 3;                  /* the pieces are kept bigger, to turn well */

function char_code(c) {
    if (c == '◄') return 17;
    if (c == '♥') return 3;
    if (c == '♫') return 14;
    var i = CP437.indexOf(c);
    return i >= 0 ? 128 + i : c.charCodeAt(0);
}

/* lines: the characters; pivot: [column, row] of the joint; colors: lines with
 * hexadecimal digits, where a space means the color of the figure */
function piece(lines, pivot, colors) {
    var cols = Math.max.apply(null, lines.map(function (l) { return l.length; }));
    return {lines: lines, cols: cols, rows: lines.length, pivot: pivot || [cols / 2, 0], colors: colors || [], images: {}};
}

/* The characters that make sense when they are mirrored. The others are
 * mirrored twice, so that they can be read */
var MIRRORED = "()[]{}<>/\\◄▌▐╔╗╚╝╠╣┌┐└┘├┤╞╡,`";

/* And these ones are read from left to right in any case */
var WORDS = /10|16|SNM|F40|\$1/g;

/* tint: a color for everything, or null. mirror: if it will be seen in a
 * mirror. wounds: how many of the characters are red, from 0 to 4; always the
 * same ones. film: in black and white; if it is 'negative', the other way round */
function piece_image(p, color, tint, mirror, wounds, film) {
    var key = (tint === null ? color : 't' + tint) + (mirror ? 'm' : '') + (wounds || '') + (film ? film == 'negative' ? 'n' : 'f' : '');
    if (p.images[key]) return p.images[key];
    var c = make_canvas(p.cols * FW * DETAIL, p.rows * FH * DETAIL), ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    p.lines.forEach(function (line, y) {
        if (mirror) line = line.replace(WORDS, function (w) { return w.split('').reverse().join(''); });
        for (var x = 0; x < line.length; x++) {
            if (line[x] == ' ') continue;
            var digit = (p.colors[y] || '')[x];
            var own = digit && digit != ' ' ? parseInt(digit, 16) : color;
            if (tint !== null) own = tint;
            else if ((x * 7 + y * 13 + p.cols * 5 + x * y * 3) % 23 < 2.2 * wounds) own = film ? 8 : (x + y) % 3 ? 4 : 12;
            /* Black behind the characters, but the edges made of half blocks
             * keep their shape */
            var beyond = line[x] == '▄' ? p.lines[y - 1] : line[x] == '▀' ? p.lines[y + 1] : 'x';
            ctx.save();
            ctx.translate(x * FW * DETAIL, y * FH * DETAIL);
            if (beyond == 'x' || (beyond || '')[x] > ' ') {
                ctx.fillStyle = '#000';
                ctx.fillRect(0, 0, FW * DETAIL, FH * DETAIL);
            }
            if (mirror && MIRRORED.indexOf(line[x]) < 0) {
                ctx.translate(FW * DETAIL, 0);
                ctx.scale(-1, 1);
            }
            if (line[x] != BLANK) draw_char(ctx, char_code(line[x]), own, 0, 0, DETAIL);
            ctx.restore();
        }
    });
    if (film == 'negative' && tint === null) {
        /* What was transparent must still be */
        var shape = make_canvas(c.width, c.height);
        shape.getContext('2d').drawImage(c, 0, 0);
        ctx.globalCompositeOperation = 'difference';
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(shape, 0, 0);
    }
    return p.images[key] = c;
}

/*** Drawing ***/

/* o: tint, mirror and wounds, as in piece_image(), and record: a list where
 * the pieces are put instead of drawing them */
function Puppeteer(ctx, color, o) {
    var that = this;

    function image_of(p) { return piece_image(p, color, o.tint === undefined ? null : o.tint, o.mirror, o.wounds, o.film); }

    function draw(p, image, sx, sy, sw, sh, x, y, w, h) {
        if (o.record) o.record.push({piece: p, image: image, from: [sx, sy, sw, sh], to: [x, y, w, h], matrix: ctx.getTransform()});
        else ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
    }

    /* tall: 1 is its height */
    that.put = function (p, x, y, angle, tall) {
        ctx.save();
        ctx.translate(x, y);
        if (angle) ctx.rotate(angle);
        if (tall) ctx.scale(1, tall);
        var image = image_of(p);
        draw(p, image, 0, 0, image.width, image.height, -p.pivot[0], -2 * p.pivot[1], p.cols, 2 * p.rows);
        ctx.restore();
    };

    /* A piece that hangs from (x0, y0) towards (x1, y1) */
    that.hang = function (p, a, b) {
        that.put(p, a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2);
    };

    /* An arm or a leg. bend: to which side the joint goes, 1 or -1. Returns
     * where it ends, and its angle */
    that.limb = function (upper, lower, from, to, bend) {
        var l1 = 2 * upper.rows - 0.5, l2 = 2 * lower.rows - 0.5;
        var dx = to[0] - from[0], dy = to[1] - from[1], d = Math.max(0.01, Math.hypot(dx, dy));
        var reach = clamp(d, Math.abs(l1 - l2) + 0.1, l1 + l2 - 0.02);
        var end = [from[0] + dx / d * reach, from[1] + dy / d * reach];
        var a = Math.atan2(dy, dx) + bend * Math.acos(clamp((l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach), -1, 1));
        var joint = [from[0] + l1 * Math.cos(a), from[1] + l1 * Math.sin(a)];
        that.hang(lower, joint, end);
        that.hang(upper, from, joint);
        return {at: end, angle: Math.atan2(end[1] - joint[1], end[0] - joint[0]) - Math.PI / 2};
    };

    /* The text follows a line of points: its rows, from top to bottom, if
     * down; otherwise its columns, from left to right. It stretches */
    that.rope = function (p, points, down) {
        var image = image_of(p), n = down ? p.rows : p.cols;
        var along = [0], i, k = 0;
        for (i = 1; i < points.length; i++) along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
        var step = along[along.length - 1] / n, w = image.width / p.cols, h = image.height / p.rows;
        for (i = 0; i < n; i++) {
            var s = (i + 0.5) * step;
            while (k < points.length - 2 && along[k + 1] < s) k++;
            var a = points[k], b = points[k + 1], u = (s - along[k]) / (along[k + 1] - along[k] || 1);
            ctx.save();
            ctx.translate(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u);
            ctx.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]) - (down ? Math.PI / 2 : 0));
            if (down) draw(p, image, 0, i * h, image.width, h, -p.cols / 2, -step / 2 - 0.05, p.cols, step + 0.1);
            else draw(p, image, i * w, 0, w, image.height, -step / 2 - 0.05, -p.rows, step + 0.1, 2 * p.rows);
            ctx.restore();
        }
    };
}

/* A smooth line that goes through some points */
function smooth(points, n) {
    var out = [], last = points.length - 1;
    for (var i = 0; i < last; i++) {
        var a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(last, i + 2)];
        for (var j = 0; j < (n || 6); j++) {
            var t = j / (n || 6), q = [0, 1].map(function (k) {
                return 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
            });
            out.push(q);
        }
    }
    out.push(points[last]);
    return out;
}

function mid(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
function turn(v, a) { return [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)]; }

/* Where a foot is in a step: [forward, up], from -1 to 1 */
function step_of(phase) { return [Math.cos(phase), Math.max(0, -Math.sin(phase))]; }

/*** People ***/

/* o: the pieces, and
 *   dir       1 if it looks to the right, -1 to the left
 *   hip       height of the hip
 *   shoulder  where the shoulders and the neck are, from the hip
 *   guard     where the front fist is, from the shoulder, forward
 *   legs      function that draws something else instead of legs
 *   skirt     what goes over them
 *   held      function that draws what is in the front hand */
function draw_person(p, s, o) {
    var d = o.dir, t = s.time * 0.001, pu = s.punch, ki = s.kick, ph = s.phase, w = s.walk;
    var hit = Math.max(0, pu), kicked = Math.max(0, ki);
    var breath = 0.22 * Math.sin(t * 3.2);
    var low = s.crouch, air = s.air, bl = s.block;
    var hip = [d * (1.6 * pu + 0.5 * ki - 1.6 * s.hurt - 0.8 * low), -o.hip * (1 - 0.45 * low) + 0.35 * hit + 0.3 * Math.abs(Math.cos(ph)) * w];
    var lean = d * (0.05 + 0.06 * w + 0.2 * pu - 0.3 * ki - 0.32 * s.hurt - 0.08 * s.win + 0.22 * low * (1 - kicked) - 0.1 * bl);
    var neck = add(hip, turn([0, -o.neck + breath], lean));
    function shoulder(k) { return add(hip, turn([d * k * o.wide, -o.shoulder + breath], lean)); }

    function arm(back) {
        var from = shoulder(back ? 0.75 : -0.6), g = o.guard;
        var sway = [0.25 * Math.sin(t * 3.2 + (back ? 1 : 0)) - (back ? -1 : 1) * 1.2 * Math.cos(ph) * w, 0.3 * Math.cos(t * 3.2)];
        var to = back ? [g[0] + 0.6, g[1] + 1.4] : [g[0] - 0.4, g[1]];
        to = add(to, sway);
        to = mid(to, back ? [-1.5, 3] : [30, 0.6], back ? kicked * 0.7 : pu);
        /* Covering the face */
        to = mid(to, back ? [5, -4.4] : [4.4, -1.4], bl * (1 - hit));
        to = mid(to, back ? [3, -8] : [-1.6, -8], s.win);
        var end = p.limb(o.arm, o.forearm, from, [from[0] + d * to[0], from[1] + to[1]], d);
        if (o.hand) p.put(o.hand, end.at[0], end.at[1], end.angle);
        if (!back && o.held) o.held(end);
    }

    function leg(back) {
        var from = add(hip, [d * (back ? 1.5 : -1.4), -0.4]), f = step_of(ph + (back ? Math.PI : 0));
        var to = mid([back ? o.stance : -o.stance, 0], [3 * f[0], -2.4 * f[1]], w);
        var turned = -0.5 * f[1] * w;
        to = mid(to, back ? [-2.4, -3.4] : [2.2, -4.6], air);
        if (!back) {
            /* To the feet, to the front, or down from the air */
            to = mid(to, air > 0.5 ? [13, 0.5] : [16, mid([0, -o.hip - 1.5], [0, -0.6], low)[1]], ki);
            turned -= (air > 0.5 ? 0.5 : 1.25 - 1.1 * low) * kicked;
        }
        var end = p.limb(o.thigh, o.shin, from, [d * to[0] + (back ? 0 : 0), to[1] - 1.7], -d);
        p.put(o.foot, end.at[0], end.at[1], d * turned);
    }

    arm(true);
    if (o.behind) o.behind(neck, lean);
    if (o.legs) o.legs(hip);
    else if (ki > 0.2) { leg(true); } else { leg(true); leg(false); }
    if (o.skirt) p.put(o.skirt, hip[0], hip[1], lean * 0.3 + 0.06 * Math.sin(ph) * w, (1 - 0.4 * low) * (1 - 0.25 * air));
    p.put(o.torso, hip[0], hip[1], lean);
    if (!o.legs && ki > 0.2) leg(false);
    p.put(o.head, neck[0], neck[1], lean * 0.5 - d * (0.35 * s.hurt - 0.05 * Math.sin(t * 1.7)));
    if (o.hat) o.hat(neck, lean * 0.5 - d * 0.35 * s.hurt);
    arm(false);
}

/* What someone holds, from the hand: it follows a slightly curved line. idle:
 * its angle when nothing happens (0: forward; negative: up). back: how much of
 * it is behind the hand */
function wield(p, s, tool, at, idle, curve, back) {
    var pu = Math.max(0, s.punch), a = idle + 0.05 * Math.sin(s.time * 0.003);
    a += (0.1 - a) * pu - 5 * Math.max(0, -s.punch);
    a += (-1.5 - a) * Math.max(s.win, s.block * (1 - pu));
    var n = tool.cols, b = back || 0;
    p.rope(tool, smooth([[-b, 0], [n * 0.45 - b, curve || 0], [n - b, 0]].map(function (q) { return add(at, turn(q, a)); })));
}

/* o.skirt: something over the legs, down to the floor */
function suit(chars, tie) {
    return piece(["▄" + chars + "\\V/" + chars + "▄", chars + chars + "\\|/" + chars + chars, chars + chars + chars + "|" + chars + chars + chars,
                  " " + chars + chars + "|" + chars + chars + " ", " " + chars + chars + chars + chars + chars + " "], [3.5, 4.6], ["  fff", "  f" + tie + "f", "   " + tie, "   " + tie]);
}

/* What everyone has, unless they say something else */
var BODY = {
    dir: 1, hip: 9, shoulder: 7, neck: 7.6, wide: 2.6, guard: [6.4, -0.2], stance: 2.7,
    hand: piece(["▒▒", "▀▀"], [1, 0.3], ["77", "77"])
};

function someone(o) { return Object.assign({}, BODY, o); }

function limbs(chars, color, skin) {
    var c = color || '';
    return {arm: piece([chars, chars], [1, 0.3], [c + c, c + c]), forearm: piece(skin ? [chars, "▒▒", "▒▒"] : [chars, chars, chars], [1, 0.2], skin ? [c + c, "77", "77"] : [c + c, c + c, c + c])};
}

var SAN_MARTIN = someone(Object.assign(limbs("MM"), {
    head: piece(["   ▄▄██▄▄   ", "▄████■█████▄", "▀██▀▀▀▀▀▀██▀", "   ##▒▒°▒▒  ", "   #▒▒▒▒▒   ", "    ▒▒▒▒    "], [5.8, 5.7], ["   888888", "88888b888888", "888eeeeee888", "   88777777", "   877777", "    7777"]),
    torso: piece(["█MM|MM█", "MMo|oMM", "MMo|oMM", " Mo|oM ", " ===== "], [3.5, 4.6], ["ee c ee", "  ece", "  ece", "  ece", " fffff"]),
    thigh: piece(["HHH", "HHH"], [1.5, 0.3], ["fff", "fff"]), shin: piece(["HHH", "███", "███"], [1.5, 0.2], ["fff", "888", "888"]), foot: piece(["███▄"], [1.6, 0.2], ["8888"]),
    sabre: piece(["#+▄▄▄▄▄▄▄▄▄▄▄▄"], null, ["6efffffffffff7"])
}));

/* To write with */
var QUILL = piece(["   ,≈≈ ", "  ≈≈/≈≈", " ≈≈/≈≈ ", " ≈/≈≈  ", "  /'   ", " /     "], [1.4, 5.6], ["   fff", "  ff7ff", " ff7ff", " f7ff", "  77", " e"]);

/* Without a hat, so that they are not taken for each other */
var BOLIVAR = someone(Object.assign(limbs("MM"), {
    head: piece(["  ▄@@@@▄  ", " @@@@@@▒▒ ", " @@@▒▒°▒▒ ", "  @@▒▒▒▒▒ ", "  @▒▒▄▄▒  ", "   ▒▒▒▒   "], [4.8, 5.7], ["  888888", " 88888877", " 88877877", "  8877777", "  877887", "   7777"]),
    torso: piece(["█MM|MM█", "MMo|oMM", "MMo|oMM", " Mo|oM ", " ===== "], [3.5, 4.6], ["eeccc ee", "44ecec4", "44ecec4", " 4ece4", " eeeee"]),
    forearm: piece(["MM", "MM", "WW"], [1, 0.2], ["", "", "cc"]),
    thigh: piece(["HHH", "HHH"], [1.5, 0.3], ["fff", "fff"]), shin: piece(["███", "███", "███"], [1.5, 0.2], ["888", "888", "888"]), foot: piece(["███▄"], [1.6, 0.2], ["8888"])
}));

var FIERRO = someone(Object.assign(limbs("WW", 'f'), {
    wide: 3,
    head: piece(["    ▄▄▄▄    ", "    ████    ", "▄▄▄▄████▄▄▄▄", "   ##▒▒°▒▒  ", "  ###▒▒▒▒▒  ", "  ########  ", "   ######   "], [5.8, 6.1], ["    6666", "    4444", "666666666666", "   88777777", "  88877777", "  88888888", "   888888"]),
    torso: piece(["  ▄▄≡≡≡▄▄  ", " ▄≡╬≡╬≡╬≡▄ ", " ≡≡≡≡≡≡≡≡≡ ", "≡╬≡╬≡╬≡╬≡╬≡", "≡≡≡≡≡≡≡≡≡≡≡", "\\/\\/\\/\\/\\/\\"], [5.5, 5], ["", "   e e e", "", " e e e e e", "", "eeeeeeeeeee"]),
    thigh: piece(["WWWW", "WWWW"], [2, 0.3], ["7777", "7777"]), shin: piece(["WWW", "▒▒▒", "▒▒▒"], [1.5, 0.2], ["777", "666", "666"]), foot: piece(["▒▒▒▄"], [1.6, 0.2], ["6666"]),
    knife: piece(["#+▄▄▄▄▄▄"], null, ["6effffff"])
}));

var MARADONA = someone(Object.assign(limbs("HH", '', true), {
    hip: 8.4,
    head: piece(["  ▄@@@@@▄ ", " @@@@@@@@@", " @@@@▒▒°▒ ", " @@@▒▒▒▒▒ ", "  @@▒▒▒▒  "], [4.6, 4.7], ["  8888888", " 888888888", " 88886666", " 88866666", "  886666"]),
    torso: piece(["▄HHHHH▄", "HH10HHH", "HHHHHHH", " HHHHH ", " WWWWW "], [3.5, 4.6], ["  fff", "  ff", "", "", " 88888"]),
    thigh: piece(["WWW", "▒▒▒"], [1.5, 0.3], ["888", "666"]), shin: piece(["▒▒▒", "HHH", "HHH"], [1.5, 0.2], ["666", "fff", "fff"]), foot: piece(["███▄"], [1.6, 0.2], ["8888"]),
    hand: piece(["▒▒", "▀▀"], [1, 0.3], ["66", "66"]),
    ball: piece(["/*\\", "\\*/"], [1.5, 1], ["fff", "fff"])
}));
MARADONA.forearm = piece(["HH", "▒▒", "▒▒"], [1, 0.2], ["", "66", "66"]);

/* The same one, at sixteen: with more curls, thinner, and with the red shirt of
 * Argentinos Juniors and the number of his first match */
var YOUNG_MARADONA = Object.assign({}, MARADONA, {
    head: piece(["  ▄@@@@@@▄ ", " @@@@@@@@@@", "@@@@@▒▒°▒@ ", "@@@@▒▒▒▒▒  ", "@@@@▒▒▒▒   ", "@@@@       ", " @@@       "], [5.4, 4.7], ["  88888888", " 8888888888", "8888866f68", "888866666", "88886666", "8888", " 888"]),
    torso: piece(["▄HHHHH▄", "HH16HHH", " HHHHH ", " HHHHH ", " █|█|█ "], [3.5, 4.6], ["ccfffcc", "ccffccc", " ccccc", " ccccc", " cfcfc"]),
    arm: piece(["HH", "HH"], [1, 0.3], ["cc", "cc"]), forearm: piece(["HH", "▒▒", "▒▒"], [1, 0.2], ["ff", "66", "66"]),
    thigh: piece(["█|█", "▒▒▒"], [1.5, 0.3], ["cfc", "666"]), shin: piece(["▒▒▒", "█|█", "█|█"], [1.5, 0.2], ["666", "cfc", "cfc"])
});

var MESSI = someone({
    hip: 8.6,
    head: piece(["  ▄####▄  ", " ########▄", " ###▒▒°▒▒ ", "  ##▒▒▒▒▒ ", "  ;;;;;;; ", "   ;;;;;  "], [4.8, 5.7], ["  666666", " 666666666", " 666777777", "  6677777", "  6666666", "   66666"]),
    torso: piece(["▄█║█║█▄", "██10║██", "██║█║██", " █║█║█ ", " WWWWW "], [3.5, 4.6], ["bbfbfbb", "bb00fbb", "bbfbfbb", " bfbfb", " 88888"]),
    arm: piece(["█║", "█║"], [1, 0.3], ["bf", "bf"]), forearm: piece(["█║", "▒▒", "▒▒"], [1, 0.2], ["bf", "77", "77"]),
    thigh: piece(["WWW", "▒▒▒"], [1.5, 0.3], ["888", "777"]), shin: piece(["▒▒▒", "HHH", "HHH"], [1.5, 0.2], ["777", "fff", "fff"]), foot: piece(["███▄"], [1.6, 0.2], ["eeee"]),
    cup: piece([" ▄██▄ ", " ████ ", "  ██  ", " ▄██▄ "], [3, 3.6], ["eeeeee", "eeeeee", "eeeeee", "aaaaaa"])
});
MESSI.torso.colors[1] = "bb88fbb";

/* The other shirt of the national team, the blue one */
var MESSI_AWAY = Object.assign({}, MESSI, {
    torso: piece(["▄█████▄", "██10███", "███████", " █████ ", " WWWWW "], [3.5, 4.6], ["99fff99", "99ff999", "9999999", " 99999", " fffff"]),
    arm: piece(["██", "██"], [1, 0.3], ["99", "99"]), forearm: piece(["██", "▒▒", "▒▒"], [1, 0.2], ["ff", "77", "77"]),
    thigh: piece(["WWW", "▒▒▒"], [1.5, 0.3], ["fff", "777"]), shin: piece(["▒▒▒", "HHH", "HHH"], [1.5, 0.2], ["777", "999", "999"])
});

var BORGES = someone(Object.assign(limbs("##"), {
    head: piece(["  ▄≈≈≈≈▄ ", " ≈≈≈≈▒▒▒▒", " ≈≈▒▒▒-▒▒", "  ▒▒▒▒▒▒ ", "   ▒▒▒▒  "], [4.6, 4.7], ["  ffffff", " ffff7777", " ff777877", "  777777", "   7777"]),
    torso: suit("#", '4'),
    thigh: piece(["###", "###"], [1.5, 0.3]), shin: piece(["###", "###", "###"], [1.5, 0.2]), foot: piece(["███▄"], [1.6, 0.2], ["6666"]),
    cane: piece(["(#▄▄▄▄▄▄▄▄▄▄▄▄"], null, ["66666666666666"])
}));

/* The same one, fifty years before: he can see, and has no cane */
var YOUNG_BORGES = Object.assign({}, BORGES, {
    head: piece(["  ▄▓▓▓▓▄ ", " ▓▓▓▓▒▒▒▒", " ▓▓▒▒▒°▒▒", "  #▒▒▒▒▒ ", "   ▒▒▒▒  "], [4.6, 4.7], ["  666666", " 66667777", " 667777f7", "  677777", "   7777"]),
    torso: suit("#", 'f'),
    foot: piece(["███▄"], [1.6, 0.2], ["8888"]),
    novel: piece(["▄▄▄▄", "█≡≡█", "████"], [1.6, 1.6], ["4444", "4ee4", "4444"])
});

/* As in the newsreels: in black and white */
var PERON = someone(Object.assign(limbs("TT"), {
    head: piece([" ▄█████▄  ", " ████o███ ", "  ▀▀▀▀████", "  ##▒▒°▒▒ ", "  #▒▒▒▒▒▒ ", "   ▒▒≡≡▒  "], [4.8, 5.7], [" 7777777", " 7777f777", "  88888888", "  88777777", "  8777777", "   77ff7"]),
    torso: piece(["█TT\\VT█", "\\\\TT|TT", "T\\\\T|oT", " T\\\\|o ", " =====o"], [3.5, 4.6], ["ff  f ff", "8f  8", " 8f 8f", "  8f8f", " 88888f"]),
    thigh: piece(["TTT", "TTT"], [1.5, 0.3]), shin: piece(["███", "███", "███"], [1.5, 0.2], ["888", "888", "888"]), foot: piece(["███▄"], [1.6, 0.2], ["8888"])
}));

var MENEM = someone(Object.assign(limbs("HH"), {
    hip: 4.8,
    head: piece(["  ▄%%%%▄  ", " %%%%%%%%▄", " %%%▒▒°▒▒ ", " %%%▒▒▒▒▒ ", "  %%%▒▒▒  "], [4.6, 4.7], ["  888888", " 888888888", " 888666666", " 88866666", "  888666"]),
    torso: suit("H", '9'),
    hand: piece(["▒▒", "▀▀"], [1, 0.3], ["66", "66"]),
    car: piece(["    ▄▄▄▄▄▄▄▄▄           ", "  ▄██░░██░░░██▄▄        ", "▄███████████████████▄▄▄ ", "██══════ F40 ═════════█▌", "▀█████████████████████▀ "], [11, 4.8],
               ["    ccccccccc", "  ccbbccbbbcccc", "cccccccccccccccccccccccc", "cc444444 eee 444444444ce", "444444444444444444444444"]),
    wheel: piece(["▄▄▄", "(X)"], [1.5, 1], ["888", "777"])
}));

var SUSANA = someone(Object.assign(limbs("▒▒", '7'), {
    head: piece(["   ▄$$$$▄  ", " $$$$$$$$$ ", "$$$$$▒▒°▒▒ ", "$$$$▒▒▒▒▒▒ ", "$$$$▒▒▒♥▒  ", " $$$ ▒▒▒   "], [5.4, 5.7], ["   eeeeee", " eeeeeeeee", "eeeee77b77", "eeee777777", "eeee777c7", " eee 777"]),
    torso: piece([" ▒▒ ▒▒ ", "▄##v##▄", " ##### ", " ##### ", " ##### "], [3.5, 4.6], [" 77 77"]),
    skirt: piece(["  #####  ", " ##*#### ", " ####*## ", "##*######", "#####*###"], [4.5, 0.4], ["", "   f", "     f", "  f", "     f"]),
    thigh: piece(["▒▒▒", "▒▒▒"], [1.5, 0.3], ["777", "777"]), shin: piece(["▒▒▒", "▒▒▒", "▒▒▒"], [1.5, 0.2], ["777", "777", "777"]), foot: piece(["▀█▄"], [1.4, 0.2], ["ccc"]),
    phone: piece(["▄██▄", "█  █"], [2, 1.2], ["ffff", "f  f"])
}));

var MORIA = someone(Object.assign(limbs("▒▒", '7'), {
    head: piece(["   ▄▄*▄▄  ", "  ▄$$$$$▄ ", " $$$$▒▒°▒ ", " $$$▒▒▒▒▒ ", " $$ ▒▒♥▒  "], [4.8, 4.7], ["   eefee", "  fffffff", " ffff7787", " fff77777", " ff 77c7"]),
    torso: piece([" ▒▒ ▒▒ ", "▄*#*#*▄", " #*#*# ", " *#*#* ", " #*#*# "], [3.5, 4.6], [" 77 77", " e e e", "  e e", " e e e", "  e e"]),
    thigh: piece(["▒▒▒", "▒▒▒"], [1.5, 0.3], ["777", "777"]), shin: piece(["▒▒▒", "▒▒▒", "▒▒▒"], [1.5, 0.2], ["777", "777", "777"]), foot: piece(["▀█▄"], [1.4, 0.2], ["eee"]),
    plumes: ['c', 'e', 'a', 'b', 'd', 'c', 'e'].map(function (c) { var l = new Array(12).join(c); return piece(["§≈§≈§≈§≈§≈O"], null, [l]); })
}));

var CRISTINA = someone(Object.assign(limbs("NN"), {
    head: piece(["  ▄|||||▄ ", " |||||||||", " ||||▒▒°▒ ", " |||▒▒▒▒▒ ", " |||▒▒♥▒  ", "||||▒▒▒   ", "|||       "], [4.8, 5.7], ["  6666666", " 666666666", " 66667787", " 66677777", " 66677c7", "6666777", "666"]),
    torso: piece(["▄\\\\NNN▄", "N\\\\NNNN", " N\\\\NN ", " NN\\\\N ", " NNN\\\\ "], [3.5, 4.6], [" bf", " bf", "  bf", "   bf", "    bf"]),
    skirt: piece([" NNNNNN ", " NNNNNN ", " NNNNNN ", "NNNNNNNN"], [4, 0.4]),
    thigh: piece(["▒▒▒", "▒▒▒"], [1.5, 0.3], ["777", "777"]), shin: piece(["▒▒▒", "▒▒▒", "▒▒▒"], [1.5, 0.2], ["777", "777", "777"]), foot: piece(["▀█▄"], [1.4, 0.2], ["888"]),
    mic: piece(["==O"], [0.4, 0.5], ["88f"])
}));

var CHARLY = someone(Object.assign(limbs("::", '8'), {
    guard: [7.6, 1], shoulder: 7.6,
    hip: 9.6,
    head: piece(["  ▄≈≈≈≈≈▄ ", " ≈≈≈≈≈≈≈≈ ", " ≈≈≈≈▒▒°▒ ", " ≈≈≈▒▒▒▒▒▄", " ≈≈≈▒████ ", " ≈≈ ▒█▒▒█ ", " ≈        "], [4.8, 5.7], ["  6666666", " 66666666", " 66667777", " 666777777", " 666700ff", " 66 7077f", " 6"]),
    torso: piece(["▄█████▄", "███████", "███████", "██SNM██", " ===== "], [3.5, 4.6], ["8888888", "8888888", "8888888", "88ccc88", " 77777"]),
    thigh: piece(["||", "||"], [1, 0.3], ["99", "99"]), shin: piece(["||", "||", "||"], [1, 0.2], ["99", "99", "99"]), foot: piece(["▀██▄"], [1.4, 0.2], ["cccc"])
}));

var FRANCISCO = someone(Object.assign(limbs("NN"), {
    head: piece(["   ▄▄▄    ", "  ≈≈≈▒▒▒  ", "  ≈▒▒▒o▒o ", "  ≈▒▒▒▒▒▒ ", "   ▒▒▒≡▒  "], [4.8, 4.7], ["   fff", "  fff777", "  7777877", "  7777777", "   777f7"]),
    torso: piece([" ▄NNN▄ ", "NNN|NNN", "NN-+-NN", "NNN|NNN", " ===== "], [3.5, 4.6], ["", "   e", "  eee", "   e", " 77777"]),
    skirt: piece([" NNN|NNN ", " NNN|NNN ", " NNN|NNN ", "NNNN|NNNN", "NNNN|NNNN"], [4.5, 0.4], ["    7", "    7", "    7", "    7", "    7"]),
    thigh: piece(["NNN", "NNN"], [1.5, 0.3]), shin: piece(["NNN", "NNN", "NNN"], [1.5, 0.2]), foot: piece(["███▄"], [1.6, 0.2], ["8888"]),
    staff: piece(["▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄┼"], null, ["77777777777777777e"])
}));

var EVITA = someone(Object.assign(limbs("▒▒", '7'), {
    head: piece(["   ▄$$$▄  ", "▄$$$$$$$  ", "$@@$▒▒°▒  ", "▀@@▒▒▒▒▒  ", "   ▒▒▒♥   ", "   ▒▒▒    "], [4.8, 5.7], ["   eeeee", "eeeeeeee", "e66e7787", "e6677777", "   777c", "   777"]),
    torso: piece([" ▒▒·▒▒ ", "▄NN*NN▄", " NNNNN ", " *N*N* ", " NNNNN "], [3.5, 4.6], [" 77f77", "   f", "", " f f f"]),
    skirt: piece(["  NNNNN  ", " N*NNN*N ", " NNN*NNN ", "N*NNNNN*N", "NNN*N*NNN"], [4.5, 0.4], ["", "  f   f", "    f", " f     f", "   f f"]),
    thigh: piece(["▒▒▒", "▒▒▒"], [1.5, 0.3], ["777", "777"]), shin: piece(["▒▒▒", "▒▒▒", "▒▒▒"], [1.5, 0.2], ["777", "777", "777"]), foot: piece(["▀█▄"], [1.4, 0.2], ["fff"])
}));

var MIRTHA = {
    gown: piece(["   ▄NN*NN▄   ", "  NNN*N*NNN  ", "   NNNNNNN   ", "   *N*N*N*   ", "  NNNNNNNNN  ", "  N*NNN*NNN  ", " NNNNN*NNNNN ", " N*NNNNNN*NNN", "NNNN*NNN*NNNNN"], [6.5, 8.6],
                ["     f", "     f f", "", "   f f f f", "", "   f   f", "      f", "  f      f", "    f   f"]),
    head: piece(["   ▄$$$$$▄ ", "  $$$$$$$$$", "  ▒°▒▒$$$$$", "  ▒▒▒▒▒$$$▀", "   ▒♥▒▒o▀  ", "   oooooo  "], [5.6, 5.4], ["   eeeeeee", "  eeeeeeeee", "  7877eeeee", "  77777eeee", "   7c77fe", "   ffffff"]),
    arm: piece(["▒▒", "▒▒"], [1, 0.3], ["77", "77"]), forearm: piece(["▒▒", "WW"], [1, 0.2], ["77", "ff"]),
    scythe: piece(["  ▄▄█████▄", " ███▀▀▀▀█│", "██▀      │", "█        │", "         │", "         │", "         │", "         │", "         │", "         │", "         │"], [9.5, 6.2],
        ["  77fffff7", " 777fffff6", "777      6", "7        6", "         6", "         6", "         6", "         6", "         6", "         6", "         6"])
};

function draw_mirtha(p, s) {
    var t = s.time * 0.001, pu = s.punch, ki = s.kick, k = Math.max(0, ki);
    var x = -2.4 * pu - 1.6 * ki + 1.8 * s.hurt, lift = -0.4 + 0.4 * Math.sin(t * 2);
    var lean = -0.14 * pu - 0.1 * ki + 0.22 * s.hurt + 0.05 * s.walk * Math.sin(s.phase);
    var top = add([x, lift - 0.6], turn([0, -17 * (1 - 0.34 * s.crouch)], lean));
    /* Both hands hold the scythe */
    var hold = add(mid(mid([-7 + x, -10.4 + lift], [-13, -12], pu), [-12, -7], ki), [1.6 * s.hurt, 0]);
    hold = mid(hold, [-6, -17], s.win);
    hold = add(mid(hold, [-10, -9], s.block), [0, 3.4 * s.crouch * (1 - s.block)]);
    var angle = 0.06 * Math.sin(t * 1.6) + 0.1 * s.hurt + 0.5 * s.block;
    if (pu != 0) angle += pu < 0 ? -1.6 * pu : -0.95 * pu;
    angle -= 1.45 * k - Math.max(0, -ki) * 1.5;
    var grip = add(hold, turn([0, 4], angle));
    p.limb(MIRTHA.arm, MIRTHA.forearm, add(top, [2, 2]), grip, -1);
    p.put(MIRTHA.gown, x, lift, lean, 1 - 0.34 * s.crouch);
    p.put(MIRTHA.head, top[0], top[1] + 0.8, lean + 0.05 * Math.sin(t * 1.3) + 0.25 * s.hurt);
    p.put(MIRTHA.scythe, hold[0], hold[1], angle);
    p.limb(MIRTHA.arm, MIRTHA.forearm, add(top, [-2.4, 2]), hold, -1);
}

/*** The list ***/

/* extra: what else is drawn: a function that returns behind, held, legs... */
function person(o, extra) {
    return function (p, s) { draw_person(p, s, extra ? Object.assign(extra(p, s), o) : o); };
}

function with_tool(o, tool, idle, curve, back) {
    return person(o, function (p, s) { return {held: function (end) { wield(p, s, tool, end.at, idle, curve, back); }}; });
}

/* It moves while they talk */
function with_quill(p, s) {
    return {held: function (end) { p.put(QUILL, end.at[0], end.at[1], 0.45 + 0.05 * Math.sin(s.time * 0.003) + 0.2 * s.talk * Math.sin(s.time * 0.011)); }};
}

/* color: the main one, and the one of the second fighter if both are the same;
 * dir: to where it looks as it is written; width: of the shadow, in units of
 * the screen; size: compared to the others, which must agree with 'tall' in
 * roster.js; fall: how they end, 'back' or 'flat';
 * film: in black and white, even the blood */
function with_cup(p, s) {
    return {held: function (end) { if (s.win > 0.3) p.put(MESSI.cup, end.at[0], end.at[1] - 0.5, 0); }};
}

function with_ball(p, s) {
    /* It never goes away from its foot */
    return {behind: function () {
        if (s.kick < 0.1 && s.air < 0.3) p.put(MARADONA.ball, 7 + 0.8 * Math.sin(s.phase), -1.9 - 1.4 * Math.abs(Math.sin(s.time * 0.004)) * (0.3 + s.walk), s.phase + s.time * 0.001);
    }};
}

/* away: how it is drawn when it fights against itself, if another color is not
 * enough. unarmed: when they only talk */
var LOOKS = {
    charly: {draw: person(CHARLY), color: 7, other: 13},
    evita: {draw: person(EVITA), color: 11, other: 13},
    fierro: {draw: with_tool(FIERRO, FIERRO.knife, -0.7, 0.3), color: 4, other: 1},
    messi: {draw: person(MESSI, with_cup), away: person(MESSI_AWAY, with_cup), color: 11, other: 13},
    susana: {draw: person(SUSANA, function (p, s) { return {held: function (end) { p.put(SUSANA.phone, end.at[0] + 0.6, end.at[1] - 0.4, 0.5 - 0.9 * Math.max(0, s.punch)); }}; }), color: 12, other: 9},
    borges: {draw: with_tool(BORGES, BORGES.cane, 1.25, 0), color: 7, other: 6},
    otro: {draw: person(YOUNG_BORGES, function (p, s) { return {held: function (end) { p.put(YOUNG_BORGES.novel, end.at[0], end.at[1], end.angle * 0.3); }}; }), color: 3, other: 8},
    maradona: {draw: person(MARADONA, with_ball), away: person(YOUNG_MARADONA, with_ball), color: 9, other: 14},
    cristina: {draw: person(CRISTINA, function (p, s) { return {held: function (end) { p.put(CRISTINA.mic, end.at[0], end.at[1], -0.9 + 0.8 * Math.max(0, s.punch)); }}; }), color: 5, other: 2},
    sanmartin: {draw: with_tool(SAN_MARTIN, SAN_MARTIN.sabre, -0.95, 1.6), unarmed: person(SAN_MARTIN, with_quill), color: 9, other: 12},
    bolivar: {draw: person(BOLIVAR, with_quill), color: 1, other: 4},
    moria: {draw: person(MORIA, function (p, s) {
        return {behind: function (neck) {
            var t = s.time * 0.0016;
            MORIA.plumes.forEach(function (plume, i) {
                var a = -1.2 - 0.33 * i + 0.05 * Math.sin(t + i) - 0.25 * s.hurt, root = add(neck, [-1, 1.5]);
                p.rope(plume, smooth([root, add(root, turn([6, 0], a)), add(root, turn([12, 1.6 * Math.sin(t * 1.3 + i * 0.7)], a - 0.12))]));
            });
        }};
    }), color: 10, other: 14, size: 1.22, width: 36},
    francisco: {draw: with_tool(FRANCISCO, FRANCISCO.staff, -1.5, 0, 7), color: 15, other: 14},
    menem: {draw: person(MENEM, function (p, s) {
        return {legs: function () {
            var x = 7 * s.kick - 1.5 * s.hurt, a = -0.12 * Math.max(0, s.kick);
            p.put(MENEM.car, x, 0, a);
            [-7, 7.4].forEach(function (w) { p.put(MENEM.wheel, x + w, -1.4 + (w > 0 ? 8 * a : 0), 0); });
        }};
    }), color: 15, other: 14, width: 66, fall: 'flat'},
    peron: {draw: person(PERON), color: 7, other: 8, film: true},
    mirtha: {draw: draw_mirtha, dir: -1, color: 13, other: 11, width: 42, fall: 'flat'}
};

Object.keys(LOOKS).forEach(function (id) { LOOKS[id] = Object.assign({dir: 1, width: 30, fall: 'back', size: 1}, LOOKS[id]); });

/* ctx: with (0, 0) between the feet, and scaled so that characters have a
 * width of 1. f: a Fighter. record: see Puppeteer */
function draw_fighter(ctx, f, record) {
    var look = f.look, fx = f.body.fx, d = look.dir;
    /* To the other side. It turns as a sheet of paper */
    var mirror = f.face * d < 0;
    ctx.scale(f.face * d * (fx.sx || 1), fx.sy || 1);
    if (fx.rot) {
        /* Around the middle of the body */
        ctx.translate(0, -10);
        ctx.rotate(fx.rot * (mirror ? -1 : 1));
        ctx.translate(0, 10);
    }
    if (f.fall > 0) {
        /* Falls with a small bounce */
        var u = f.fall, k = u < 0.7 ? (u / 0.7) * (u / 0.7) : 1 - 0.09 * Math.sin((u - 0.7) / 0.3 * Math.PI);
        if (look.fall == 'back') {
            ctx.translate(-3 * d * k, -2.6 * k);
            ctx.rotate(-1.5 * d * k);
        } else {
            ctx.rotate(-0.1 * d * k);
            ctx.scale(1 + 0.1 * k, 1 - 0.62 * k);
        }
    }
    ctx.translate(0, -1.2 * f.win * Math.abs(Math.sin(f.time * 0.006)));
    look.draw(new Puppeteer(ctx, f.color, {tint: f.body.color, mirror: mirror, wounds: f.wounds, film: look.film && (f.negative ? 'negative' : true), record: record}), f);
}
