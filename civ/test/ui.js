/* Drives the browser client headless with a fake canvas and key events:
 * node test/ui.js */
var fs = require('fs'), vm = require('vm'), path = require('path');
var handlers = [], storage = {};
global.window = {
  addEventListener: function (type, f) { if (type === 'keydown') handlers.push(f); },
  confirm: function () { return true; },
  innerWidth: 1200, innerHeight: 800
};
global.localStorage = {
  getItem: function (k) { return k in storage ? storage[k] : null; },
  setItem: function (k, v) { storage[k] = String(v); },
  removeItem: function (k) { delete storage[k]; }
};
global.setInterval = function () { return 0; };   /* No blinking */
var timers = [];
global.setTimeout = function (f, ms) { timers.push(f); return 0; };
function runTimers() {
  for (var n = 0; timers.length > 0 && n < 100000; n++) timers.shift()();
}
['font.js', 'tables.js', 'rules.js', 'map.js', 'economy.js', 'game.js', 'ai.js',
 'screen.js', 'music.js', 'ui.js', 'views.js', 'powergraph.js', 'help.js'].forEach(function (f) {
  var file = path.join(__dirname, '..', 'js', f);
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), {filename: file});
});
/* Canvases whose 2D contexts accept any drawing call */
function fakeCanvas() {
  var ctx = new Proxy({}, {
    get: function (target, name) {
      if (name in target) return target[name];
      if (name === 'createImageData')
        return function (w, h) { return {data: new Uint8ClampedArray(w * h * 4)}; };
      return function () {};
    }
  });
  return {width: 0, height: 0, style: {}, getContext: function () { return ctx; }};
}
global.document = {createElement: function () { return fakeCanvas(); }};
var canvas = fakeCanvas();
UI.lock = function (ms, then) { then(); };     /* No pauses */
UI.init(canvas);

var CODES = {ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1};
function key(k, shift) {
  var e = {key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k,
           shiftKey: !!shift, preventDefault: function () {}};
  handlers.forEach(function (h) { h(e); });
  runTimers();
}
function type(s) { for (var i = 0; i < s.length; i++) key(s[i]); }
/* The text on a screen row, read back from the pixels is hard: instead
 * check the state */
function expect(cond, what) {
  if (!cond) { console.log('FAILED:', what); process.exitCode = 1; }
  else console.log('ok:', what);
}

expect(UI.situation === 'Setup', 'setup screen first');
key('ArrowDown'); key('ArrowRight');
key('Tab'); type('Pablito'); key('Backspace');
key('Tab'); key('ArrowRight'); key('ArrowRight'); key('ArrowRight');
expect(UI.setup.nplayers === 7 && UI.setup.leader === 'Pablit',
       'setup fields: ' + UI.setup.leader + ', ' + UI.setup.nplayers);
key('Enter');
expect(UI.game && UI.game.civs.length === 7, 'game created with 7 civs');
expect(UI.myTurn && UI.situation === 'Menu', 'our turn: research menu first');
key('ArrowDown'); key('Enter');
expect(UI.civ().researching !== null && UI.situation === 'CurrentUnitActions',
       'research chosen (' + UI.civ().researching + '), unit mode');
var colors = UI.game.civs.map(function (c) { return TRIBE[c.tribe].color; });
expect(new Set(colors).size === 7, 'one civilization per color');

/* Found the capital with the selected Settlers */
var u = UI.selectedUnit();
if (u.type !== 'Settlers') { key('Tab'); u = UI.selectedUnit(); }
while (UI.selectedUnit().type !== 'Settlers') key('Tab');
key('c');
expect(UI.situation === 'Prompt', 'city name prompt: ' + UI.prompt.text);
type('Xyz'); key('Enter');
expect(UI.game.cities.some(function (c) { return c.name === 'Xyz'; }),
       'city founded with the typed name');

/* Look at every screen */
key('v'); expect(UI.situation === 'CityView', 'city view');
key('l'); key(' '); key('p');
expect(UI.situation === 'Menu', 'production menu');
key('j'); key('Enter'); key('s'); key('g'); key('Tab'); key('Escape');
key('e'); expect(UI.situation === 'EmpireView', 'empire view');
key('x'); key('s'); key('a'); key('Escape');
key('o'); expect(UI.situation === 'MessageLog', 'message log');
key('ArrowUp'); key('Home'); key('Escape');
key('?'); expect(UI.situation === 'Help', 'help');
for (var k = 0; k < 10; k++) { key('ArrowRight'); }
type('1234567890'); key('Escape');

/* Play many turns: other units skip, fortify the militia */
var turn0 = UI.game.turn, alerts = 0;
for (var t = 0; t < 120 && !UI.gameOver; t++) {
  for (var guard = 0; guard < 80 && UI.myTurn && !UI.endOfTurn; guard++) {
    if (UI.situation === 'Alert') { alerts++; key('Enter'); continue; }
    if (UI.situation === 'CityView') { key('Escape'); continue; }
    if (UI.situation === 'Menu') { key('Enter'); continue; }
    var s = UI.selectedUnit();
    if (!s) { key('Escape'); key('Tab'); continue; }
    if (s.type === 'Settlers' && t % 7 === 3) { key('c'); key('Enter'); }
    else if (s.type === 'Settlers') key('r');
    else if (t % 2) key('f');
    else key(['h', 'j', 'k', 'l', 'y', 'u', 'b', 'n'][t % 8]);
    if (UI.situation === 'Prompt') key('Escape');
    var after = UI.selectedUnit();
    if (after && after.id === s.id && needsOrders(after) &&
        UI.situation === 'CurrentUnitActions') key(' ');
  }
  if (UI.situation === 'Menu') key('Enter');
  if (UI.situation === 'CurrentUnitActions') key('Escape');
  key('Enter');
}
expect(UI.game.turn > turn0 + 50, 'played to turn ' + UI.game.turn + ' (' +
       year(UI.game.turn) + '), ' + UI.game.ownCities(0).length + ' cities');
console.log('messages:', UI.messages().slice(-4));

/* Saving and resuming */
var saved = UI.loadSave();
expect(saved && saved.turn === UI.game.turn, 'saved at the start of the turn');
var cities = UI.game.ownCities(0).length;
handlers.length = 0;     /* A page reload */
UI.init(canvas);
expect(UI.situation === 'Resume', 'resume screen on reload');
key('c');
expect(UI.game.ownCities(0).length === cities && UI.myTurn,
       'resumed game, our turn: ' + UI.game.ownCities(0).length + ' ' + cities +
       ' ' + UI.myTurn + ' ' + UI.situation);
for (var g2 = 0; g2 < 30 && !UI.endOfTurn; g2++) {
  if (UI.situation === 'Menu') key('Enter');
  else if (UI.situation === 'CityView') key('Escape');
  else key(' ');
}
key('Enter');
expect(UI.game.turn === saved.turn + 1 || UI.gameOver,
       'turns go on after resuming: ' + saved.turn + ' -> ' + UI.game.turn +
       ' ' + UI.situation + ' eot=' + UI.endOfTurn);
/* The view follows the focused unit only when it nears the edges */
var map = UI.game.map, c0 = UI.cursorPos();
UI.centerOn(c0);
var near = map.wrap(c0, 5, 2), far = map.wrap(c0, 45, 0);
UI.focusOn(near);
expect(UI.vx === map.xOf(c0) && UI.vy === map.yOf(c0) && UI.cursorPos() === near,
       'a unit near the center does not move the view');
UI.focusOn(far);
expect(UI.vx === map.xOf(far) && UI.cursorPos() === far,
       'a unit near the edge recenters the view');
var vx = UI.vx;
while (UI.situation !== 'ViewingMap') key('Escape');
key('l');
expect(UI.vx === (vx + 1) % map.width, 'map mode scrolls the view with the cursor');

if (UI.situation === 'Menu') key('Escape');
key('Escape'); key('Q', true);
expect(UI.situation === 'Setup', 'Q leaves to the setup screen');
