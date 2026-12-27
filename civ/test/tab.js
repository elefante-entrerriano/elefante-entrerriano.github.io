/* Tab goes through every unit without losing the one that waits for orders:
 * node test/tab.js */
require('./screen.js');
UI.init(fakeCanvas());
var g = new Game(2, 128, 64, [
  {tribe: 'Romans', leader: 'Caesar', human: true},
  {tribe: 'Zulus', leader: 'Shaka'}]);
g.units = [];
g.map.tiles.forEach(function (t) {
  t.type = 'Grassland'; t.special = false;
  t.river = t.road = t.rail = t.irrigation = t.mine = false;
});
function at(x, y) { return g.map.idx(x, y); }
function unit(type, x, y, orders) {
  var u = g.createUnit(0, type, at(x, y), null, false);
  u.orders = orders || 'None';
  return u;
}
UI.installGame(g);
UI.ais = [null, {playTurn: function () {}}];
g.civs[0].researching = 'Alphabet';
/* The one to move, among others with orders and another that waits, closer to
 * the far ones */
var current = unit('Settlers', 20, 20);
var fort = unit('Phalanx', 60, 20, 'Fortified');
var guard = unit('Legion', 62, 20, 'Sentry');
var other = unit('Militia', 64, 22);
g.createUnit(1, 'Militia', at(100, 50), null, false);
UI.centerOn(current.pos);
function begin() {
  g.current = 0;
  UI.myTurn = true; UI.endOfTurn = false; UI.situation = 'ViewingMap';
  UI.centerOn(current.pos);
  UI.beginOrders();
}
begin();
check('the turn begins with the closest unit', UI.selected === current.id &&
      UI.situation === 'CurrentUnitActions');
key('Tab');
check('Tab goes to the next one, though fortified', UI.selected === fort.id);
check('the status says where the other waits', sees(/Esc back to Settlers \(20,20\)/));
key('Tab');
check('and then to a sentried one', UI.selected === guard.id);
key('Escape');
check('Esc goes back to the one that waited', UI.selected === current.id &&
      UI.cursorPos() === current.pos && UI.situation === 'CurrentUnitActions' &&
      !sees(/back to/));
key('Escape');
check('Esc again goes to the map', UI.situation === 'ViewingMap');

UI.centerOn(fort.pos);
key('Tab');
check('on the map, Tab selects the closest one', UI.selected === fort.id);
key('w');
check('w goes back too', UI.selected === current.id);

key('Tab'); key('Tab'); key('Tab');
check('passing over another that waits does not change it', UI.selected === other.id);
key('Escape');
check('Esc still goes back to the first', UI.selected === current.id);

key('Tab'); key('Tab');
key('l');
check('a sentried unit can be moved on the way', guard.pos === at(63, 20));
check('and when it finishes, the first one comes back',
      UI.selected === current.id && UI.cursorPos() === current.pos);

key('Tab'); key('Tab'); key('Tab'); key('Tab');
check('Tab all the way around ends where it began', UI.selected === current.id &&
      UI.waitingUnit() === null);
key('Tab', true);
key('Tab', true);
key('Escape');
check('also backwards', UI.selected === current.id);

key(' ');
check('once it is done, the next one that waits', UI.selected === other.id);
key('Tab');
current.moves = 0;
other.moves = 0;
key('Escape');
check('with nobody waiting, Esc goes to the map', UI.situation === 'ViewingMap');

/* The unit that waited may be gone, or belong to an earlier turn */
current.moves = other.moves = 1; begin();
key('Tab');
g.removeUnit(current.id);
key('Escape');
check('a unit that no longer exists is not waited for',
      UI.situation === 'ViewingMap' && UI.waitingUnit() === null);

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
