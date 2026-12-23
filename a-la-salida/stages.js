/* The places where the fights happen: photographs turned into ASCII art (see
 * photos.js), in layers that move at different speeds.
 *
 * Each layer has two lists of rows: the characters, and the number of the
 * color of each one (a space: transparent). f is how much it moves with the
 * camera: 0 if it is infinitely far away, and 1 as the fighters. */

var FLOOR_Y = 312;               /* where the floor starts, in units */
var VANISHING_Y = 264;           /* the floor moves as if it ended here */

/* How out of focus they are, in pixels: the farthest layer and the nearest.
 * More than this, and the characters can not be recognised */
var FAR_BLUR = 1.7, NEAR_BLUR = 0.9;

function render_layer(layer, colors, blur) {
    var cols = layer.chars[0].length, rows = layer.chars.length;
    var canvas = make_canvas(cols * FW, rows * FH), ctx = canvas.getContext('2d');
    var image = ctx.createImageData(canvas.width, canvas.height), px = new Uint32Array(image.data.buffer);
    var black = pack_color([0, 0, 0]);
    for (var y = 0; y < rows; y++) {
        for (var x = 0; x < cols; x++) {
            var tone = layer.tones[y][x];
            if (tone != ' ') blit_glyph(px, canvas.width, x * FW, y * FH, layer.chars[y].charCodeAt(x), colors[tone], black);
        }
    }
    ctx.putImageData(image, 0, 0);
    var out = make_canvas(canvas.width, canvas.height), out_ctx = out.getContext('2d');
    /* The blur makes the thin characters darker; they must be darker than
     * the fighters, but not more than that */
    out_ctx.filter = 'blur(' + blur + 'px) brightness(' + (0.72 + 0.22 * blur) + ')';
    out_ctx.drawImage(canvas, 0, 0);
    return out;
}

function Stage(def) {
    var that = this;
    var colors = def.colors.map(function (c) { return pack_color(hex_color(c)); });
    var layers = def.layers.map(function (l, i) {
        var near = i / (def.layers.length - 1);
        return {f: l.f, canvas: render_layer(l, colors, FAR_BLUR + (NEAR_BLUR - FAR_BLUR) * near)};
    });
    var floor = render_layer(def.floor, colors, NEAR_BLUR);

    that.name = def.name;

    /* ctx is in pixels */
    that.draw = function (ctx, camera) {
        layers.forEach(function (l) {
            ctx.drawImage(l.canvas, Math.round(320 * PX - l.canvas.width / 2 - camera * l.f * PX), 0);
        });
        /* The nearer a row of the floor, the faster it moves */
        for (var row = 0; row * CH < 384 - FLOOR_Y; row++) {
            var y = FLOOR_Y + row * CH, f = (y + CH / 2 - VANISHING_Y) / (GROUND_Y - VANISHING_Y);
            ctx.drawImage(floor, 0, row * FH, floor.width, FH,
                          Math.round(320 * PX - floor.width / 2 - camera * f * PX), y * PX, floor.width, FH);
        }
    };
}
