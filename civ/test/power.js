/* The powergraph: node test/power.js */
require('./screen.js');
UI.init(fakeCanvas());
var names = ['Romans', 'Zulus', 'Egyptians', 'Greeks'];
var g = new Game(4, 80, 48, names.map(function (t, k) {
  return {tribe: t, leader: TRIBE[t].leader, human: k === 0}; }));
var ais = g.civs.map(function (c) { return new AIPlayer(g, c.id); });
function playTo(turn) {
  while (g.turn < turn && g.winner === null) {
    var p = g.nextPlayer();
    if (p === null) break;
    ais[p].playTurn();
  }
}
playTo(60);
check('every turn is recorded', g.history.length === 60 &&
      g.history.every(function (r, k) { return r.turn === k + 1; }));
var r = g.measureCivs();
check('with what each civilization has', r.civs.every(function (c, p) {
  return c.techs === g.civs[p].techs.length && c.population ===
    g.ownCities(p).reduce(function (s, x) { return s + x.size; }, 0); }));
check('power adds it all', civPower({population: 10, techs: 5, army: 21,
                                     wonders: 2}) === 20 + 15 + 11 + 10);
while (g.current !== 0) { var q = g.nextPlayer(); if (q) ais[q].playTurn(); }
UI.installGame(g);
UI.ais = [null].concat(ais.slice(1));
UI.startTurn();
g.civs[0].met = [];
UI.alerts = []; UI.alert = null; UI.menu = null;
UI.situation = 'ViewingMap';
key('p');
check('p opens it', UI.situation === 'Power' && sees(/POWERGRAPH/));
check('with every civilization, though we have not met them',
      g.civs[0].met.length === 0 && names.every(function (n) {
        return sees(new RegExp('^' + n)); }) && sees(/Shaka/));
check('and a line of the color of each', names.every(function (n) {
  return Screen.ops.some(function (o) { return o.k === 0 && o.c === TRIBE[n].bg; }); }));
var x0 = PLOT_LEFT * CHAR_WIDTH, x1 = x0 + PLOT_COLS * CHAR_WIDTH;
var y0 = PLOT_TOP * CHAR_HEIGHT, y1 = y0 + PLOT_ROWS * CHAR_HEIGHT;
function inside() {
  return Screen.ops.every(function (o) {
    return o.k !== 0 || !names.some(function (n) { return o.c === TRIBE[n].bg; }) ||
           (o.x >= x0 && o.x1 <= x1 && o.y >= y0 && o.y1 <= y1); });
}
var good = inside();
key('ArrowRight');
check('the right arrow changes the graph', UI.powerGraph === 1);
good = good && inside();
key('3'); good = good && inside();
check('and so do the numbers', UI.powerGraph === 2 && sees(/Technologies known/));
key('4'); good = good && inside();
check('the lines stay inside the plot', good);
key('ArrowRight'); key('ArrowLeft');
check('the graphs go around', UI.powerGraph === 3);
key('Escape');
check('Esc goes back', UI.situation === 'ViewingMap');
key('e'); key('p'); key('p');
check('also from the empire overview', UI.situation === 'EmpireView');
key('Escape');

/* The strongest come first */
key('p'); key('1');
var order = shown.filter(function (t) { return t[0] === PLOT_LEFT + PLOT_COLS + 6 &&
                                               /\d$/.test(t[2]); })
                 .map(function (t) { return +t[2].match(/(\d+)$/)[1]; });
check('the strongest come first', order.length === 4 && order.every(function (v, k) {
  return k === 0 || v <= order[k - 1]; }));
key('Escape');

/* A civilization that is destroyed: its line ends */
g.civs[2].alive = false;
check('those destroyed have no more records', g.measureCivs().civs[2] === null);
key('p');
check('and are shown as such', sees(/^destroyed$/));
key('Escape');
g.civs[2].alive = true;

/* Saved games */
UI.save();
var data = UI.loadSave();
check('it is saved', JSON.stringify(data.history) === JSON.stringify(g.history));
delete data.history;
UI.restore(data);
UI.alerts = []; UI.menu = null; UI.situation = 'ViewingMap';
key('p');
check('a game from before begins to record now', UI.situation === 'Power' &&
      UI.game.history.length === 0 && inside());

/* The end of the game */
key('Escape');
UI.endGame('The end.', false);
key('p');
check('it can be seen when the game ends', UI.situation === 'Power');
key('Escape');
check('and then goes back to the end', UI.situation === 'GameOver');
check('marks are round numbers', [1, 7, 30, 99, 450, 5000].every(function (m) {
  var s = axisStep(m, 6); return m / s <= 6 && /^[125]0*$/.test(String(s)); }));

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
