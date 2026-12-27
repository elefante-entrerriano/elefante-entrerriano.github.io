/* Governments and the greetings of the leaders: node test/government.js */
require('./screen.js');
UI.init(fakeCanvas());
var g = new Game(3, 128, 64, [
  {tribe: 'Romans', leader: 'Caesar', human: true},
  {tribe: 'Zulus', leader: 'Shaka'}, {tribe: 'Mongols', leader: 'Genghis Khan'}]);
g.units = [];
g.civs.forEach(function (c) { c.known.fill(0); });
g.map.tiles.forEach(function (t) {
  t.type = 'Grassland'; t.special = false;
  t.river = t.road = t.rail = t.irrigation = t.mine = false;
});
function at(x, y) { return g.map.idx(x, y); }
function unit(p, type, x, y, home) {
  return g.createUnit(p, type, at(x, y), home ? home.id : null, false);
}
function found(p, x, y) {
  g.buildCity(p, unit(p, 'Settlers', x, y).id, '');
  return g.cityAt(at(x, y));
}
UI.installGame(g);
UI.ais = [null, {playTurn: function () {}}, {playTurn: function () {}}];
var rome = found(0, 20, 20), far = found(0, 40, 20), me = g.civs[0];
me.researching = 'Alphabet';

/*** Governments ***/
check('we begin under Despotism', me.government === 'Despotism');
check('Monarchy needs its technology', g.setGovernment(0, 'Monarchy') ===
      'Monarchy needs the Monarchy technology' && me.government === 'Despotism');
g.map.at(at(21, 20)).irrigation = true;
function yieldAt(c, pos) {
  g.refresh(0);
  return c.report.tiles.filter(function (t) { return t.pos === pos; })[0].yld;
}
check('Despotism: 3 food become 2', yieldAt(rome, at(21, 20)).food === 2);
g.grantTech(0, 'Monarchy');
check('a message tells of the new government',
      me.messages.some(function (m) { return /government to Monarchy/.test(m); }));
g.current = 0;
UI.startTurn();
key('g');
check('g opens the list', UI.situation === 'Menu' && UI.menu.items.length === 5 &&
      sees(/needs Democracy/) && sees(/current/));
key('j'); key('Enter');
check('the change is immediate, without anarchy', me.government === 'Monarchy' &&
      yieldAt(rome, at(21, 20)).food === 3 && UI.situation === 'ViewingMap');
key('g');
check('those not discovered are grayed', UI.menu.items.map(function (i) {
  return i.disabled ? 0 : 1; }).join('') === '11000');
var visited = {};
for (var n = 0; n < 6; n++) { key(n < 3 ? 'j' : 'k'); visited[UI.menu.index] = 1; }
key('PageDown'); visited[UI.menu.index] = 1;
check('and the cursor skips them', Object.keys(visited).join() === '0,1');
key('Escape');
key('e'); key('g');
check('also from the empire overview', UI.situation === 'Menu');
key('Escape'); key('Escape');

g.map.at(at(21, 20)).road = true;
me.techs.push('TheRepublic', 'Democracy', 'Communism');
var trade = yieldAt(rome, at(21, 20)).trade;
g.setGovernment(0, 'Republic');
check('Republic: +1 trade', yieldAt(rome, at(21, 20)).trade === trade + 1 &&
      yieldAt(rome, at(22, 20)).trade === 0);
var limit = rome.report.contentLimit;
var out = unit(0, 'Legion', 24, 20, rome);
g.refresh(0);
check('troops away upset a citizen', rome.report.contentLimit === limit - 1);
g.setGovernment(0, 'Democracy');
check('two in a Democracy', rome.report.contentLimit === limit - 2);
g.worldWonders.push({wonder: 'WomensSuffrage', owner: 0, city: rome.id});
g.refresh(0);
check('one less with Women\'s Suffrage', rome.report.contentLimit === limit - 1);
g.worldWonders = [];
far.size = 8; far.improvements = [];
g.map.tiles.forEach(function (t) { t.road = true; });
g.refresh(0);
check('no corruption in a Democracy', far.report.trade > 5 &&
      far.report.corruption === 0);
g.setGovernment(0, 'Monarchy');
check('there is in a Monarchy', far.report.corruption > 0);
limit = rome.report.contentLimit;
for (var k = 0; k < 5; k++) unit(0, 'Phalanx', 20, 20, rome).orders = 'Fortified';
g.refresh(0);
check('martial law, up to three', rome.report.contentLimit === limit + 3);

g.setGovernment(0, 'Democracy');
check('science can take 100% in a Democracy', g.setRates(0, 0, 0) === null);
g.setGovernment(0, 'Monarchy');
check('and the rates adapt to the next government', me.taxRate === 3 &&
      me.luxRate === 0 && sciRate(me) === 7);
me.techs = [];
me.government = 'Despotism'; clampRates(me);
g.worldWonders.push({wonder: 'Pyramids', owner: 0, city: rome.id});
GOVERNMENTS.forEach(function (a) {
  if (a.tech === null) return;
  me.techs = TECHS.map(function (t) { return t.id; }).filter(function (t) {
    return t !== a.tech;
  });
  var before = g.setGovernment(0, a.id);
  me.techs = [a.tech];
  check(a.name + ' only after discovering it, even with the Pyramids',
        before !== null && g.setGovernment(0, a.id) === null);
  me.government = 'Despotism'; clampRates(me);
});
GOVERNMENTS.forEach(function (a) {
  me.techs = TECHS.map(function (t) { return t.id; });
  for (var tax = 0; tax <= 10; tax++)
    for (var lux = 0; tax + lux <= 10; lux++) {
      me.government = a.id; me.taxRate = tax; me.luxRate = lux;
      clampRates(me);
      if (g.setRates(0, me.taxRate, me.luxRate) !== null || sciRate(me) < 0)
        check('rates ' + tax + ' ' + lux + ' under ' + a.id, false);
    }
});

/*** Greetings ***/
check('every civilization has a greeting', TRIBES.every(function (t) {
  return GREETINGS[t.id].length > 20; }));
g.units.forEach(function (u) { u.orders = 'Fortified'; });
UI.situation = 'ViewingMap';
out.orders = 'None'; out.moves = 3; out.pos = at(28, 20);
g.reveal(0, out.pos, VISIBILITY);
UI.endOfTurn = false; UI.selected = null; UI.centerOn(out.pos);
key('Tab');
var zulu = unit(1, 'Militia', 34, 20);
key('l');
check('Shaka greets us when we first see a unit of his', UI.situation ===
      'Alert' && sees(/^Shaka, leader of the Zulus:$/) && sees(/warriors/) &&
      UI.cursorPos() === zulu.pos && out.pos === at(29, 20));
key('ArrowRight');
check('moving keys do not dismiss it', UI.situation === 'Alert');
key('Enter');
check('then our turn goes on', UI.situation !== 'Alert' && UI.myTurn &&
      UI.cursorPos() === out.pos);
unit(1, 'Militia', 35, 20);
out.moves = 3; out.orders = 'None'; UI.selected = out.id;
UI.situation = 'CurrentUnitActions'; UI.endOfTurn = false;
key('h');
check('only the first time', UI.situation !== 'Alert' && out.pos === at(28, 20));
/* A unit that comes to us, in the turn of its owner, and leaves */
UI.ais[2] = {playTurn: function () {
  var m = unit(2, 'Cavalry', 24, 24);
  UI.meetCivs();
  g.removeUnit(m.id);
}};
g.units.forEach(function (u) { if (u.owner === 0) u.orders = 'Fortified'; });
UI.situation = 'ViewingMap'; UI.checkEndOfTurn();
key('Enter');
check('those who come to us greet us at the start of the turn',
      UI.situation === 'Alert' && sees(/Genghis Khan/));
check('the greeting is in the saved game', UI.loadSave().alerts.length === 1);
key('Enter');
check('and the turn begins', UI.situation !== 'Alert' && UI.myTurn);

/* A game saved before all this */
UI.save();
var old = UI.loadSave();
old.civs.forEach(function (c) { delete c.government; delete c.met;
                                c.taxRate = 1; c.luxRate = 1; });
UI.restore(old);
check('old games go on under Despotism, without greetings from civilizations ' +
      'in sight', UI.game.civs[0].government === 'Despotism' &&
      sciRate(UI.game.civs[0]) === 6 && UI.situation !== 'Alert' &&
      UI.game.civs[0].met.indexOf(1) >= 0);

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
