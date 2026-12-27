/* The computer players building and using Caravans, Diplomats, aircraft,
 * warships and Nuclear units: node test/aiunits.js */
require('./load.js')();
var failures = 0, g, ai;
function check(what, ok) {
  console.log((ok ? 'ok   ' : 'FAIL ') + what);
  if (!ok) failures++;
}
function at(x, y) { return g.map.idx(x, y); }
/* Two civilizations on grassland, with seas in columns 30-59 and 100-127 */
function world() {
  g = new Game(2, 128, 64, [{tribe: 'Romans', leader: 'A'},
                            {tribe: 'Zulus', leader: 'B'}]);
  g.units = [];
  g.map.tiles.forEach(function (t, k) {
    var x = g.map.xOf(k);
    t.type = (x >= 30 && x < 60) || x >= 100 ? 'Ocean' : 'Grassland';
    t.special = true;
    t.river = t.road = t.rail = t.irrigation = t.mine = false;
  });
  g.revealAll(0);
  g.civs[0].techs = TECHS.map(function (t) { return t.id; });
  g.civs[0].gold = 0;
  ai = new AIPlayer(g, 0);
}
function city(p, x, y, size) {
  var s = g.createUnit(p, 'Settlers', at(x, y), null, false);
  g.buildCity(p, s.id, '');
  var c = g.cityAt(at(x, y));
  c.size = size;
  return c;
}
function unit(p, type, x, y, home) {
  return g.createUnit(p, type, at(x, y), home ? home.id : null, false);
}
/* A city with nothing else left to build */
function developed(p, x, y) {
  var c = city(p, x, y, 8);
  c.improvements = IMPROVEMENTS.map(function (i) { return i.id; });
  for (var k = 0; k < 3; k++) unit(p, 'Riflemen', x, y).orders = 'Fortified';
  return c;
}
function noWonders(except) {
  WONDERS.forEach(function (w) {
    if (w.id !== except) g.worldWonders.push({wonder: w.id, owner: 0, city: 0});
  });
}
function wants(c) {
  g.refresh(0); g.refresh(1);
  ai.survey(); ai.colonyTurn = undefined; ai.planColonies();
  var p = ai.specialUnit(c, ai.empire());
  return p ? p.id : null;
}
function play() { g.current = 0; g.refresh(0); g.refresh(1); ai.playTurn(); }
function next() { g.turn++; g.upkeep(0); play(); }

/*** Caravans ***/
world();
var a = developed(0, 10, 10), b = developed(0, 16, 10);
noWonders('CureForCancer');
a.production = P('wonder', 'CureForCancer');
check('a Caravan for a wonder in another city', wants(b) === 'Caravan');
a.shieldsStored = 580;
check('not for one almost finished', wants(b) !== 'Caravan');
a.shieldsStored = a.turnStartShields = 100;
var car = unit(0, 'Caravan', 14, 10, b);
for (var k = 0; k < 6 && g.unitById(car.id); k++) { play(); car.moves = 3; }
check('it goes there and adds its shields', !g.unitById(car.id) &&
      a.production.id === 'CureForCancer' && a.shieldsStored === 150);

world(); a = developed(0, 10, 10); noWonders();
var e = city(1, 18, 10, 5); unit(1, 'Phalanx', 18, 10);
check('a Diplomat for a foreign city', wants(a) === 'Diplomat');
e.stolenBy = [0];
/* (Neither aircraft nor bombs) */
g.civs[0].techs = ['Alphabet', 'CodeOfLaws', 'BronzeWorking', 'Currency',
                   'Trade', 'Writing'];
unit(0, 'Legion', 12, 10); unit(0, 'Legion', 12, 10);
check('or a Caravan to trade with it', wants(a) === 'Caravan');
car = unit(0, 'Caravan', 16, 10, a);
for (k = 0; k < 6 && g.unitById(car.id); k++) { play(); car.moves = 3; }
check('the Caravan trades', !g.unitById(car.id) &&
      g.civs[1].messages.some(function (m) { return /Caravan/.test(m); }));

/*** Diplomats ***/
world(); a = developed(0, 10, 10); e = city(1, 18, 10, 5);
unit(1, 'Phalanx', 18, 10);
g.civs[0].techs.pop(); g.civs[1].techs = ['FusionPower'];
var dip = unit(0, 'Diplomat', 15, 10, a);
for (k = 0; k < 6 && g.unitById(dip.id); k++) { play(); dip.moves = 6; }
check('the Diplomat steals', hasTech(g.civs[0], 'FusionPower') && ai.robbed(e));

/*** Bombers and Fighters ***/
world(); a = developed(0, 10, 10); noWonders();
e = city(1, 10, 17, 5); var ph = unit(1, 'Phalanx', 10, 17);
unit(0, 'Caravan', 10, 10, a); unit(0, 'Diplomat', 10, 10, a);
g.worldWonders = g.worldWonders.filter(function (w) {
  return w.wonder !== 'ManhattanProject'; });
check('Bombers for an enemy city in range', wants(a) === 'Bomber');
function many(type, n) {
  for (var k = 0; k < n; k++) unit(0, type, 10, 10);
}
many('Bomber', 2);
unit(1, 'Militia', 13, 10);
check('and Fighters', wants(a) === 'Fighter');

world(); a = developed(0, 10, 10); e = city(1, 10, 17, 5);
ph = unit(1, 'Phalanx', 10, 17); ph.hp = 1;
var bo = unit(0, 'Bomber', 10, 10, a);
ai.survey(); ai.moveAircraft();
check('the Bomber strikes', !g.unitById(ph.id) && g.map.distance(bo.pos, at(10, 17)) === 1 &&
      bo.moves === 0);
g.upkeepUnits(0); ai.survey(); ai.moveAircraft();
check('and is back the next turn', bo.pos === a.pos && !!g.unitById(bo.id));
var mi = unit(1, 'Militia', 14, 10); mi.hp = 1;
g.removeUnit(bo.id);
var fi = unit(0, 'Fighter', 10, 10, a);
ai.survey(); ai.moveAircraft();
check('a Fighter strikes and is back on the same turn',
      !g.unitById(mi.id) && fi.pos === a.pos);
mi = unit(1, 'Militia', 17, 10); mi.hp = 1;
fi.moves = g.fullMoves(fi);
ai.survey(); ai.moveAircraft();
check('but not farther than it can return from', !!g.unitById(mi.id) &&
      fi.pos === a.pos);

/*** Nuclear units ***/
world(); a = developed(0, 10, 10); e = city(1, 10, 22, 10);
ph = unit(1, 'Phalanx', 10, 22); noWonders();
unit(0, 'Caravan', 10, 10, a); unit(0, 'Diplomat', 10, 10, a);
check('a Nuclear unit for a big city', wants(a) === 'Nuclear');
var nu = unit(0, 'Nuclear', 10, 10, a);
ai.survey(); ai.moveAircraft();
check('it is launched', !g.unitById(nu.id) && e.size === 5 &&
      !g.unitById(ph.id));
e.size = 10; e.improvements.push('SDIDefense');
nu = unit(0, 'Nuclear', 10, 10, a);
ai.survey(); ai.moveAircraft();
nu = unit(0, 'Nuclear', 10, 10, a);
ai.survey(); ai.moveAircraft();
check('only one is wasted on an SDI Defense', !!g.unitById(nu.id) &&
      e.size === 10);
g.removeUnit(nu.id); e.improvements = []; ai.shielded = {};
nu = unit(0, 'Nuclear', 10, 10, a); unit(0, 'Armor', 10, 21); unit(0, 'Armor', 10, 21);
city(0, 11, 24, 3);
g.cities[2].pos = at(11, 23);
ai.survey(); ai.moveAircraft();
check('nor launched next to our own city', !!g.unitById(nu.id));

/*** Submarines ***/
world(); a = developed(0, 29, 10); noWonders();
var tr = unit(1, 'Transport', 45, 10);
check('a Submarine when there are enemies at sea', wants(a) === 'Submarine');
var su = unit(0, 'Submarine', 29, 10, a); tr.hp = 1;
for (k = 0; k < 8 && g.unitById(tr.id); k++) {
  ai.survey(); ai.moveShips(); su.moves = g.fullMoves(su);
}
check('it hunts them', !g.unitById(tr.id));

/*** Carriers ***/
world(); a = developed(0, 29, 10); noWonders();
g.worldWonders = g.worldWonders.filter(function (w) {
  return w.wonder !== 'ManhattanProject'; });
e = city(1, 60, 10, 5); ph = unit(1, 'Militia', 60, 10);
check('aircraft for enemies overseas', wants(a) === 'Bomber');
var fleet = [unit(0, 'Bomber', 29, 10, a), unit(0, 'Bomber', 29, 10, a),
             unit(0, 'Fighter', 29, 10, a)];
check('a Carrier for them', wants(a) === 'Carrier');
var ca = unit(0, 'Carrier', 29, 10, a);
for (k = 0; k < 12 && g.unitById(ph.id); k++) {
  ai.survey(); ai.moveAircraft(); ai.moveShips();
  g.upkeepUnits(0);
}
check('it takes them to the enemy city, and they attack it in ' + k + ' turns',
      !g.unitById(ph.id) && g.map.distance(ca.pos, e.pos) <= 9);
var alive = fleet.filter(function (u) { return g.unitById(u.id); }).length;
for (k = 0; k < 4; k++) {
  ai.survey(); ai.moveAircraft(); ai.moveShips(); g.upkeepUnits(0);
}
check('without running out of fuel', alive > 0 &&
  !g.civs[0].messages.some(function (m) { return /fuel/.test(m); }) &&
  fleet.filter(function (u) { return g.unitById(u.id); }).length === alive);

/*** A whole modern world: every civilization starts with every technology ***/
var made = {}, crashes = 0, nukes = 0, lost = 0;
var tribes = shuffle(TRIBES.slice()).slice(0, 5);
g = new Game(5, 80, 44, tribes.map(function (t) {
  return {tribe: t.id, leader: t.leader};
}));
g.civs.forEach(function (c) {
  c.techs = TECHS.map(function (t) { return t.id; });
});
var create = g.createUnit;
g.createUnit = function (p, type) {
  made[type] = (made[type] || 0) + 1;
  return create.apply(this, arguments);
};
var ais = g.civs.map(function (c) { return new AIPlayer(g, c.id); });
var notify = g.notify;
g.notify = function (p, text) {
  if (/ran out of fuel/.test(text)) crashes++;
  if (/nuclear attack on/.test(text) && p === 0) nukes++;
  notify.apply(this, arguments);
};
g.launchSpaceship = function () { return 'not in this test'; };
var slowest = 0;
while (g.turn < 250) {
  var p = g.nextPlayer();
  if (p === null) break;
  var t0 = Date.now();
  ais[p].playTurn();
  slowest = Math.max(slowest, Date.now() - t0);
}
console.log('turn', g.turn, 'built', JSON.stringify(made), 'nuclear attacks',
            nukes, 'out of fuel', crashes, 'captures', g.captures, 'winner',
            g.victory, 'slowest turn', slowest, 'ms');
check('a modern game sees Caravans', made.Caravan > 0);
check('Diplomats', made.Diplomat > 0);
check('and aircraft', (made.Bomber || 0) + (made.Fighter || 0) > 0);
check('few aircraft are lost for lack of fuel',
      crashes <= 0.1 * ((made.Bomber || 0) + (made.Fighter || 0)) + 1);

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
