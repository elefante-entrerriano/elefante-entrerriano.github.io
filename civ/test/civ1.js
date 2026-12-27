/* The names and technologies of Civ 1, and the interface around cities:
 * node test/civ1.js */
var fs = require('fs'), path = require('path');
require('./screen.js');

/*** Tables ***/
check('67 technologies, 28 units, 21 improvements, 21 wonders, 14 civs of 16 cities',
      TECHS.length === 67 && UNIT_TYPES.length === 28 &&
      IMPROVEMENTS.length === 21 && WONDERS.length === 21 &&
      TRIBES.length === 14 &&
      TRIBES.every(function (t) { return t.cities.length === 16; }));
check('every technology named in the tables exists', [].concat(
  UNIT_TYPES, IMPROVEMENTS, WONDERS, SPACE_PARTS).every(function (x) {
    return (x.tech === null || TECH[x.tech]) && (!x.obsolete || TECH[x.obsolete]);
  }) && TECHS.every(function (t) {
    return t.prereqs.every(function (p) { return !!TECH[p]; });
  }));
check('unit letters are all different', new Set(UNIT_TYPES.map(function (u) {
  return u.glyph; })).size === 28);
var learner = {techs: []};
for (var a; (a = availableResearch(learner)).length > 0;) learner.techs.push(a[0]);
check('the whole tree can be researched', learner.techs.length === 67);
['ai.js', 'game.js', 'economy.js', 'rules.js', 'ui.js'].forEach(function (f) {
  /* Names passed to the lookups must exist */
  var text = fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), m;
  var bad = [], res = [
    [/hasTech\([^'()]*'(\w+)'\)/g, TECH], [/cityHas\([^'()]*'(\w+)'\)/g, IMP],
    [/onderBuilt\([^'()]*'(\w+)'\)/g, WONDER], [/hasWonder\([^'()]*'(\w+)'\)/g, WONDER]];
  res.forEach(function (r) {
    while ((m = r[0].exec(text))) if (!r[1][m[1]]) bad.push(m[1]);
  });
  check('names used in ' + f + ' exist ' + bad, bad.length === 0);
});
check('and those of the AI', AI_RESEARCH.every(function (t) { return TECH[t]; }) &&
      AI_WONDERS.every(function (w) { return WONDER[w]; }) &&
      AI_IMPROVEMENT_ORDER.every(function (i) { return IMP[i]; }) &&
      AI_CARRIERS.every(function (u) { return UNIT[u]; }));

/*** A world of grassland with a sea, two civilizations, three cities ***/
UI.init(fakeCanvas());
function newGame() {
  var g = new Game(2, 128, 64, [
    {tribe: 'Romans', leader: 'Caesar', human: true},
    {tribe: 'Zulus', leader: 'Shaka'}]);
  g.units = [];
  g.map.tiles.forEach(function (t, k) {
    t.type = g.map.xOf(k) >= 60 && g.map.xOf(k) < 90 ? 'Ocean' : 'Grassland';
    t.river = t.road = t.rail = t.irrigation = t.mine = false;
  });
  g.revealAll(0);
  return g;
}
function at(x, y) { return g.map.idx(x, y); }
function found(p, x, y) {
  var s = g.createUnit(p, 'Settlers', at(x, y), null, false);
  if (g.buildCity(p, s.id, '') !== null) throw new Error('no city');
  return g.cityAt(at(x, y));
}
var g = newGame();
UI.ais = [];
UI.installGame(g);
var rome = found(0, 20, 20), second = found(0, 40, 20), edge = found(0, 126, 20);
var enemy = found(1, 20, 40);
check('cities take the names of Civ 1 in order: ' + rome.name + ', ' +
      second.name + ', ' + edge.name + '; ' + enemy.name,
      rome.name === 'Rome' && second.name === 'Caesarea' &&
      edge.name === 'Carthage' && enemy.name === 'Zimbabwe');
check('after 16 cities, the common names', g.cityName(0, 16) === 'Mecca');
g.current = 0;
g.civs[0].researching = 'Alphabet';
UI.startTurn();
check('our turn, with nothing to move', UI.myTurn && UI.endOfTurn &&
      UI.situation === 'ViewingMap');

/* 1. Enter ends the turn, also over an own city; v views it */
UI.passTurnReal = UI.passTurn;
var passed = 0;
UI.passTurn = function () { passed++; };
[second.pos, enemy.pos, at(50, 50)].forEach(function (pos) {
  UI.centerOn(pos);
  key('Enter');
});
check('Enter always ends the turn', passed === 3 &&
      UI.situation === 'ViewingMap');
UI.passTurn = UI.passTurnReal;
UI.centerOn(second.pos);
key('v');
check('v views the city', UI.situation === 'CityView' &&
      UI.viewCity === second.id);
key('Escape');
check('and Esc goes back to the same place on the map',
      UI.situation === 'ViewingMap' && UI.cursorPos() === second.pos);

/* 2. v: the closest city */
[[24, 22, rome], [36, 25, second], [4, 20, edge], [31, 20, second]]
  .forEach(function (c) {
    UI.centerOn(at(c[0], c[1]));
    key('v');
    check('v at (' + c[0] + ',' + c[1] + ') views ' + c[2].name,
          UI.situation === 'CityView' && UI.viewCity === c[2].id);
    key('Escape');
  });

/* 3. Selling */
rome.improvements.push('Temple', 'Library');
g.refresh(0);
var gold = g.civs[0].gold;
UI.centerOn(rome.pos); key('v'); key('x');
check('x opens the list to sell, without the Palace',
      UI.situation === 'Menu' && UI.menu.items.length === 2);
key('j'); key('Enter');
check('selling pays its cost and removes it', !cityHas(rome, 'Library') &&
      cityHas(rome, 'Temple') && g.civs[0].gold === gold + IMP.Library.cost &&
      UI.situation === 'CityView' && rome.report.maintenance === 1);
key('x');
check('one per turn', UI.situation === 'CityView' &&
      g.sellImprovement(0, rome.id, 'Temple') !== null);
check('the Palace cannot be sold', (rome.sold = false,
      g.sellImprovement(0, rome.id, 'Palace')) !== null &&
      cityHas(rome, 'Palace'));
g.upkeepCity(0, rome);
check('next turn another one', g.sellImprovement(0, rome.id, 'Temple') === null);
key('Escape');

/* The frame around the map */
UI.centerOn(at(0, 30));
var fits = true;
for (var vi = VIEW_LEFT; vi < VIEW_LEFT + VIEW_COLS; vi++)
  for (var vj = VIEW_TOP; vj < VIEW_TOP + VIEW_ROWS; vj++) {
    var place = UI.mapToScreen(UI.screenToMap(vi, vj));
    if (!place || place[0] !== vi || place[1] !== vj) fits = false;
  }
check('each cell inside the frame is a tile, also across the edge of the map', fits);
check('and what the frame would hide is out of view',
      UI.mapToScreen(UI.screenToMap(VIEW_LEFT + VIEW_COLS, VIEW_TOP)) === null &&
      UI.mapToScreen(UI.screenToMap(VIEW_LEFT, VIEW_TOP + VIEW_ROWS)) === null);
UI.situation = 'ViewingMap';
UI.draw();
var framed = {};
Screen.ops.forEach(function (o) {
  if (o.k === 1) framed[o.i + ',' + o.j] = o.chr; });
var closed = true, under = VIEW_TOP + VIEW_ROWS;
for (vi = 0; vi < MAP_WIDTH_TILES; vi++)
  if (framed[vi + ',' + under] !== 177) closed = false;
for (vj = 1; vj <= under; vj++)
  if (framed['0,' + vj] !== 177 ||
      framed[(MAP_WIDTH_TILES - 1) + ',' + vj] !== 177) closed = false;
check('the frame goes all around the map', closed && framed['0,0'] === 177);

/* 4. The bare terrain */
g.createUnit(0, 'Militia', at(22, 20), null, false).orders = 'Fortified';
g.map.at(at(23, 20)).road = true;
UI.centerOn(rome.pos);
UI.draw();
var drawn = [];
['putCity', 'putUnit', 'putRoad', 'putCityName'].forEach(function (f) {
  var old = UI[f];
  UI[f] = function () { drawn.push(f); return old.apply(this, arguments); };
});
UI.draw();
check('the map shows cities, units and roads', new Set(drawn).size === 4);
drawn = [];
key('z');
check('z shows only the terrain', UI.situation === 'TerrainView' &&
      drawn.length === 0);
var cx = UI.cx;
key('l'); key('L', true);
check('it scrolls', UI.cx === cx + 11 && UI.situation === 'TerrainView');
key('?'); key('Escape');
key('z');
check('z again: the full map', UI.situation === 'ViewingMap' && drawn.length > 0);
g.createUnit(0, 'Legion', at(24, 24), null, false);
UI.endOfTurn = false;
key('Tab');
var sel = UI.selectedUnit();
key('z'); key('H', true); key('Escape');
check('from a unit, it goes back to the unit', UI.situation ===
      'CurrentUnitActions' && UI.cursorPos() === sel.pos);
g.units.forEach(function (u) { u.orders = 'Fortified'; });

/* 6. Alerts */
UI.alerts = [];
function finish(city, prod) {
  city.production = prod;
  city.turnStartCategory = prodCategory(prod);
  city.shieldsStored = prodCost(prod);
}
g.civs[0].techs.push('BronzeWorking', 'CeremonialBurial');
finish(rome, P('imp', 'Temple'));
finish(second, P('wonder', 'Colossus'));
finish(edge, P('unit', 'Militia'));
finish(enemy, P('imp', 'Barracks'));
UI.centerOn(at(50, 50));
g.upkeep(0);
g.upkeep(1);
UI.situation = 'ViewingMap';
UI.startTurn();
check('an alert box for the improvement', UI.situation === 'Alert' &&
      sees(/^Rome builds Temple\.$/) && sees(/1 more/) &&
      UI.cursorPos() === rome.pos);
check('alerts pending are saved', UI.loadSave().alerts.length === 2);
key('Enter', false, true);
check('a key held down does not dismiss it', UI.situation === 'Alert');
key('Enter');
check('then the city and what to build next', UI.situation === 'Menu' &&
      UI.menuReturn === 'CityView' && UI.viewCity === rome.id);
UI.menu.index = UI.menu.items.findIndex(function (i) { return i.label === 'Settlers'; });
key('Enter');
check('the production changes', prodEq(rome.production, P('unit', 'Settlers')) &&
      UI.situation === 'CityView');
key('Escape');
check('next, the wonder', UI.situation === 'Alert' &&
      sees(/^Caesarea completes the Colossus\.$/) && sees(/WONDER/));
key('Enter'); key('Escape'); key('Escape');
check('units and other civilizations raise no alerts; the turn goes on',
      UI.situation !== 'Alert' && UI.myTurn && UI.alert === null);

/* Ending a real turn raises them too, and a reload keeps them */
UI.situation = 'ViewingMap';
g.units.forEach(function (u) { u.orders = 'Fortified'; });
UI.checkEndOfTurn();
UI.ais[1] = {playTurn: function () {}};
finish(rome, P('imp', 'Barracks'));
key('Enter');
check('at the start of the next turn', UI.situation === 'Alert' &&
      sees(/Rome builds Barracks/));
UI.restore(UI.loadSave());
check('also after a reload', UI.situation === 'Alert' &&
      sees(/Rome builds Barracks/));
g = UI.game;
rome = g.cities[0]; second = g.cities[1]; edge = g.cities[2]; enemy = g.cities[3];

/*** New units ***/
g.units = [];
g.civs[0].techs = [];
var mv = function (u, x, y) {
  var d = g.map.delta(u.pos, at(x, y));
  return g.moveUnit(0, u.id, d[0], d[1]);
};
var f = g.createUnit(0, 'Fighter', at(59, 30), null, false);
check('aircraft fly over the sea', mv(f, 60, 30) === null && f.pos === at(60, 30));
g.upkeepUnits(0);
check('a Fighter that does not land crashes', !g.unitById(f.id));
var b = g.createUnit(0, 'Bomber', at(60, 30), null, false);
g.upkeepUnits(0);
check('a Bomber lasts one turn more', !!g.unitById(b.id));
var cv = g.createUnit(0, 'Carrier', at(61, 30), null, false);
check('and lands on a Carrier', mv(b, 61, 30) === null && b.ship === cv.id);
g.upkeepUnits(0); g.upkeepUnits(0);
check('landing refuels it', b.airborne === 0);
check('where it is safe', !!g.unitById(b.id));
mv(cv, 62, 30);
check('and travels with it', b.pos === at(62, 30));
var m = g.createUnit(0, 'Militia', at(59, 30), null, false);
cv.pos = b.pos = at(60, 30);
check('Carriers take no land units', mv(m, 60, 30) !== null);
check('aircraft do not capture cities', (b.ship = null, b.pos = at(20, 39),
      mv(b, 20, 40)) !== null && enemy.owner === 1);
g.removeUnit(b.id);
var sub = g.createUnit(0, 'Submarine', at(60, 35), null, false);
var shore = g.createUnit(1, 'Militia', at(59, 35), null, false);
check('Submarines do not attack land', mv(sub, 59, 35) ===
      'submarines can only attack at sea');
g.removeUnit(shore.id);

g.civs[1].techs = ['Alphabet', 'Masonry'];
var guard = g.createUnit(1, 'Phalanx', enemy.pos, enemy.id, false);
var dip = g.createUnit(0, 'Diplomat', at(20, 39), rome.id, false);
check('a Diplomat steals a technology', mv(dip, 20, 40) === null &&
      g.civs[0].techs.length === 1 && !g.unitById(dip.id));
enemy.shieldsStored = 9;
dip = g.createUnit(0, 'Diplomat', at(20, 39), rome.id, false);
mv(dip, 20, 40);
check('only once per city; then it sabotages', g.civs[0].techs.length === 1 &&
      enemy.shieldsStored === 0);
gold = g.civs[0].gold;
g.refresh(1); g.refresh(0);
var car = g.createUnit(0, 'Caravan', at(20, 39), rome.id, false);
check('a Caravan trades in a foreign city', mv(car, 20, 40) === null &&
      g.civs[0].gold > gold && !g.unitById(car.id));
car = g.createUnit(0, 'Caravan', rome.pos, rome.id, false);
check('and helps only wonders', g.helpWonder(0, car.id) !== null);
rome.production = P('wonder', 'Pyramids');
rome.shieldsStored = rome.turnStartShields = 10;
UI.alerts = []; UI.alert = null; UI.situation = 'CurrentUnitActions';
UI.myTurn = true; UI.selected = car.id;
key('H', true);
check('H: 50 shields for the wonder', rome.shieldsStored === 60 &&
      !g.unitById(car.id));

g.civs[0].techs.push('Rocketry');
check('Nuclear units need the Manhattan Project',
      !canBuild(g, g.civs[0], rome, P('unit', 'Nuclear')));
g.worldWonders.push({wonder: 'ManhattanProject', owner: 1, city: enemy.id});
check('of anybody', canBuild(g, g.civs[0], rome, P('unit', 'Nuclear')));
enemy.size = 8;
enemy.improvements.push('SDIDefense');
var nuke = g.createUnit(0, 'Nuclear', at(20, 39), rome.id, false);
mv(nuke, 20, 40);
check('an SDI Defense stops them', enemy.size === 8 && !!g.unitById(guard.id) &&
      !g.unitById(nuke.id));
enemy.improvements = [];
nuke = g.createUnit(0, 'Nuclear', at(20, 39), rome.id, false);
mv(nuke, 20, 40);
check('without one: half the city and every unit', enemy.size === 4 &&
      !g.unitById(guard.id) && !g.unitById(nuke.id));

check('wonders become obsolete', (function () {
  g.worldWonders.push({wonder: 'GreatWall', owner: 0, city: rome.id});
  var before = hasWonder(g, 0, 'GreatWall');
  g.civs[0].techs.push('Gunpowder');
  return before && !hasWonder(g, 0, 'GreatWall');
})());
var st = g.createUnit(0, 'Settlers', at(30, 30), null, false);
g.map.at(st.pos).river = true;
check('roads over rivers need Bridge Building',
      g.giveOrders(0, st.id, 'BuildRoad') !== null &&
      (g.civs[0].techs.push('BridgeBuilding'),
       g.giveOrders(0, st.id, 'BuildRoad')) === null);

/*** Nothing on the screens is wider than they are ***/
function tooWide(limit) {
  return shown.filter(function (t) {
    return t[0] + t[2].length > limit(t);
  }).map(function (t) { return t[2]; });
}
UI.game.civs[0].techs = TECHS.map(function (t) { return t.id; });
UI.situation = 'ViewingMap';
var wide = [];
UI.openHelp();
for (var p = 0; p < HELP_PAGES.length; p++) {
  var lines = UI.helpPageLines(p);
  if (lines.length > SCREEN_HEIGHT_TILES - 4)
    wide.push(HELP_PAGES[p] + ' has ' + lines.length + ' lines');
  wide = wide.concat(tooWide(function () { return SCREEN_WIDTH_TILES; }));
  key('ArrowRight');
}
key('Escape');
check('the help fits: ' + wide.join('|'), wide.length === 0);
wide = [];
UI.situation = 'CurrentUnitActions';
UNIT_TYPES.forEach(function (t) {
  var u = g.createUnit(0, t.id, at(30, 31), null, false);
  UI.selected = u.id;
  if (UI.describeCommands().replace(/`/g, '').length >= MAP_WIDTH_TILES)
    wide.push(t.id);
  g.removeUnit(u.id);
});
UI.situation = 'ViewingMap';
UI.centerOn(rome.pos);
if (UI.describeCommands().replace(/`/g, '').length >= MAP_WIDTH_TILES) wide.push('map');
UI.openCityView(rome.id);
wide = wide.concat(tooWide(function () { return SCREEN_WIDTH_TILES; }));
check('the command lines fit: ' + wide.join('|'), wide.length === 0);

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
