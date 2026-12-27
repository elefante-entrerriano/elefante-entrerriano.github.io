/* Ships carrying land units: node test/ships.js */
require('./load.js')();
var failures = 0;
function check(what, ok) {
  console.log((ok ? 'ok   ' : 'FAIL ') + what);
  if (!ok) failures++;
}

var g = new Game(2, 64, 32, [{tribe: TRIBES[0].id, leader: 'A', human: true},
                             {tribe: TRIBES[2].id, leader: 'B'}]);
var map = g.map;
/* Start from a clean slate: no units, no cities, all grassland */
g.units = [];
g.cities = [];
map.tiles.forEach(function (t) {
  t.type = 'Grassland'; t.river = false; t.road = false; t.rail = false;
});
/* A sea in columns 10-29, rows 5-25; land elsewhere */
function idx(x, y) { return map.idx(x, y); }
for (var x = 10; x < 30; x++)
  for (var y = 5; y < 26; y++) map.at(idx(x, y)).type = 'Ocean';
function dir(from, to) { return map.delta(from, to); }
function move(u, to) {
  var d = dir(u.pos, to);
  return g.moveUnit(0, u.id, d[0], d[1]);
}
function rest() { g.units.forEach(function (u) { u.moves = g.fullMoves(u); }); }

var ship = g.createUnit(0, 'Trireme', idx(10, 10), null, false);
var a = g.createUnit(0, 'Militia', idx(9, 10), null, false);
var b = g.createUnit(0, 'Settlers', idx(9, 11), null, false);
var c = g.createUnit(0, 'Legion', idx(9, 9), null, false);

check('militia boards the ship', move(a, ship.pos) === null && a.ship === ship.id &&
      a.orders === 'Sentry' && g.aboard(a));
check('settlers board too', move(b, ship.pos) === null && g.cargo(ship).length === 2);
var r = move(c, ship.pos);
check('no room for a third unit on a Trireme (' + r + ')',
      r === 'there is no room on board' && c.pos === idx(9, 10 - 1));
check('cannot found a city at sea', g.buildCity(0, b.id, '') !== null);
check('cannot fortify on board', g.giveOrders(0, a.id, 'Fortified') !== null);
a.moves = MOVE_FRAC;
check('land units cannot walk on the sea',
      g.moveUnit(0, a.id, 1, 0) === 'cannot move over this kind of terrain');

rest();
move(ship, idx(11, 10));
move(ship, idx(12, 10));
check('cargo sails with the ship', a.pos === idx(12, 10) && b.pos === idx(12, 10));
check('cargo sleeps at sea', a.orders === 'Sentry' && b.orders === 'Sentry');

/* Sail to the far shore: column 29 is next to land at 30 */
rest();
for (var k = 13; k <= 15; k++) move(ship, idx(k, 10));
rest();
ship.pos = idx(28, 10); a.pos = b.pos = ship.pos;
ship.moves = MOVE_FRAC;
move(ship, idx(29, 10));
check('cargo wakes when the ship stops next to land',
      a.orders === 'None' && b.orders === 'None');
check('cargo keeps its moves', a.moves > 0 && b.moves > 0);
check('a unit cannot attack from a ship', (function () {
  var e = g.createUnit(1, 'Militia', idx(30, 11), null, false);
  var res = move(a, e.pos);
  g.removeUnit(e.id);
  return res === 'units must land before attacking';
})());
check('landing works', move(a, idx(30, 10)) === null && a.ship === null &&
      !g.aboard(a) && g.cargo(ship).length === 1);
check('the ship reports one unit left', g.freeSpace(ship) === 1);

/* A port: units sentried there board the next ship that sails */
rest();
g.units = [];
var port = idx(9, 15);
var city = newCity(0, 0, port, 'Port', P('unit', 'Militia'), true);
g.cities.push(city);
var s2 = g.createUnit(0, 'Sail', port, null, false);
var u1 = g.createUnit(0, 'Militia', port, null, false);
var u2 = g.createUnit(0, 'Legion', port, null, false);
var u3 = g.createUnit(0, 'Phalanx', port, null, false);
g.giveOrders(0, u1.id, 'Sentry');
g.giveOrders(0, u2.id, 'Sentry');
g.giveOrders(0, u3.id, 'Fortified');
check('sentry keeps the moves', u1.moves > 0);
move(s2, idx(10, 15));
check('sentried units sail from the port', u1.pos === s2.pos && u2.pos === s2.pos &&
      u1.ship === s2.id && u2.ship === s2.id);
check('the fortified one stays', u3.pos === port && u3.ship === null);
move(s2, port);
check('entering a city wakes and unloads the cargo',
      u1.orders === 'None' && u1.ship === null && u2.ship === null);
rest();
move(s2, idx(10, 15));
check('woken units stay in the city', u1.pos === port && g.cargo(s2).length === 0);

/* Sinking */
rest();
move(u1, s2.pos);
move(u2, s2.pos);
check('two units on board again', g.cargo(s2).length === 2);
var raider = g.createUnit(1, 'Frigate', idx(11, 15), null, true);
var defender = g.bestDefender(raider, s2.pos);
check('the ship defends, not its cargo', defender === s2);
g.removeUnit(s2.id);
check('the cargo drowns with the ship',
      !g.unitById(u1.id) && !g.unitById(u2.id) && !!g.unitById(u3.id));
check('the owner hears about it', g.civs[0].messages.some(function (m) {
  return /drowned/.test(m.text || m);
}));

/* Sentries wake up when enemies come close */
u3.orders = 'Sentry';
g.createUnit(1, 'Militia', idx(8, 15), null, false);
g.wakeSentries(0);
check('a sentry wakes up next to an enemy', u3.orders === 'None');

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
