/* The powergraph: how strong every civilization has been since the beginning,
 * known to us or not. Opened with `p`. */

/* What can be seen; `value` takes the record of a civilization in a turn */
var POWER_GRAPHS = [
  {name: 'Power', about: 'Population x2, technologies x3, half the army and ' +
   '5 for each wonder', value: civPower},
  {name: 'Population', about: 'Citizens in all its cities',
   value: function (r) { return r.population; }},
  {name: 'Technology', about: 'Technologies known',
   value: function (r) { return r.techs; }},
  {name: 'Army', about: 'Attack and defense of all its units',
   value: function (r) { return r.army; }}
];

/* The plot, in cells */
var PLOT_LEFT = 8, PLOT_TOP = 4, PLOT_COLS = 88, PLOT_ROWS = 21;
var COL_GRID = [45, 45, 45];

UI.powerGraph = 0;
UI.powerReturn = 'ViewingMap';

UI.openPower = function () {
  this.powerReturn = this.situation;
  this.situation = 'Power';
  this.draw();
};

UI.handlePowerKey = function (p) {
  var n = POWER_GRAPHS.length, d = keypadDirection(p);
  if (p.key === 'Escape' || p.key === 'p' || p.key === 'Enter')
    this.situation = this.powerReturn;
  else if (p.key === 'Tab') this.powerGraph += p.shift ? n - 1 : 1;
  else if (p.text && p.text >= '1' && p.text <= String(n))
    this.powerGraph = +p.text - 1;
  else if (p.key === 'l' || (d && d[0] > 0)) this.powerGraph++;
  else if (p.key === 'h' || (d && d[0] < 0)) this.powerGraph += n - 1;
  this.powerGraph %= n;
  this.draw();
};

/* A round number for the marks of an axis: about `count` up to `max` */
function axisStep(max, count) {
  var step = 1;
  while (max / step > count)
    step = String(step)[0] === '2' ? step / 2 * 5 : step * 2;
  return step;
}

UI.drawPower = function () {
  var game = this.game, me = this.me, graph = POWER_GRAPHS[this.powerGraph];
  this.putTitle(0, 'POWERGRAPH   Turn ' + game.turn + ' (' + year(game.turn) + ')');
  var x = 1, self = this;
  POWER_GRAPHS.forEach(function (g, k) {
    var label = ' ' + (k + 1) + ' ' + g.name + ' ';
    if (k === self.powerGraph) Screen.putText(x, 2, label, COL_BLACK, COL_HEADING);
    else Screen.putText(x, 2, label, COL_DIM, null);
    x += label.length + 1;
  });
  Screen.putText(x + 2, 2, graph.about, COL_GRAY, null);

  /* What was recorded, and how things are now */
  var records = game.history.filter(function (r) { return r.turn < game.turn; })
                            .concat(game.measureCivs());
  var first = records[0].turn, turns = Math.max(game.turn - first, 1), max = 1;
  var lines = game.civs.map(function (c, p) {
    var points = [];
    records.forEach(function (r) {
      if (!r.civs[p]) return;
      var v = graph.value(r.civs[p]);
      max = Math.max(max, v);
      points.push([r.turn, v]);
    });
    return points;
  });

  /* The axes */
  var x0 = PLOT_LEFT * CHAR_WIDTH, w = PLOT_COLS * CHAR_WIDTH;
  var y1 = (PLOT_TOP + PLOT_ROWS) * CHAR_HEIGHT, h = PLOT_ROWS * CHAR_HEIGHT - 8;
  var step = axisStep(max, 7), v, t;
  var px = function (t) { return x0 + Math.round((t - first) * (w - 4) / turns); };
  var py = function (v) { return y1 - 3 - Math.round(v * (h - 4) / max); };
  for (v = 0; v <= max; v += step) {
    Screen.rect(x0, py(v), w, 1, COL_GRID);
    /* The mark goes in the row of text closest to its line */
    Screen.putText(PLOT_LEFT - 6, Math.round(py(v) / CHAR_HEIGHT - 0.5),
                   padLeft(v, 5), COL_GRAY, null);
  }
  var every = axisStep(turns, 7);
  for (t = Math.ceil(first / every) * every; t <= game.turn; t += every) {
    Screen.rect(px(t), y1 - h, 1, h, COL_GRID);
    var mark = year(t);
    Screen.putText(Math.min(Math.max(Math.round(px(t) / CHAR_WIDTH -
                   mark.length / 2), PLOT_LEFT - 1), PLOT_LEFT + PLOT_COLS - mark.length),
                   PLOT_TOP + PLOT_ROWS, mark, COL_GRAY, null);
  }
  Screen.rect(x0 - 1, y1 - h, 1, h, COL_GRAY);
  Screen.rect(x0 - 1, y1 - 1, w + 1, 1, COL_GRAY);

  /* The lines; ours is thicker, and over the others */
  var order = game.civs.map(function (c) { return c.id; })
    .filter(function (p) { return p !== me; }).concat(me);
  order.forEach(function (p) {
    self.plotLine(lines[p].map(function (q) { return [px(q[0]), py(q[1])]; }),
                  p === me ? 3 : 2, tribeBg(game.civs[p].tribe));
  });

  /* Who is who, the strongest first */
  var now = records[records.length - 1].civs, left = PLOT_LEFT + PLOT_COLS + 3;
  var value = function (p) { return now[p] ? graph.value(now[p]) : -1; };
  order.sort(function (a, b) { return value(b) - value(a) || a - b; });
  order.forEach(function (p, k) {
    var c = game.civs[p], y = PLOT_TOP + 3 * k;
    Screen.putText(left, y, repeat('\xdb', 2), tribeBg(c.tribe), null);
    Screen.putText(left + 3, y, padRight(game.tribeName(p) + (p === me ? ' (you)' : ''),
                   19) + (now[p] ? padLeft(value(p), 6) : ''),
                   p === me ? COL_WHITE : now[p] ? COL_DIM : COL_DISABLED, null);
    Screen.putText(left + 3, y + 1, now[p] ? truncate(c.leader, 26) : 'destroyed',
                   now[p] ? COL_GRAY : COL_DISABLED, null);
  });

  this.putCommands('`Left`/`Right` or `1`-`' + POWER_GRAPHS.length +
                   '` other graphs  `Esc` back');
};

/* Joins points, given in pixels, with a line of some thickness */
UI.plotLine = function (points, thick, color) {
  var up = Math.floor(thick / 2);
  if (points.length === 1)
    return Screen.rect(points[0][0], points[0][1] - 2, 5, 5, color);
  for (var k = 1; k < points.length; k++) {
    var a = points[k - 1], b = points[k], start = a[0], y = a[1];
    for (var x = a[0]; x <= b[0]; x++) {
      var next = x === b[0] ? b[1] :
                 Math.round(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]));
      if (next === y && x < b[0]) continue;
      /* A level stretch, and the step to the next one */
      Screen.rect(start, y - up, x - start + thick, thick, color);
      if (next !== y)
        Screen.rect(x, Math.min(y, next) - up, thick, Math.abs(next - y) + thick,
                    color);
      start = x;
      y = next;
    }
  }
};
