/* Game rules: lookups over the tables, production items, tile yields,
 * terrain work and the calendar. */

function indexBy(list) {
  var m = {};
  list.forEach(function (x) { m[x.id] = x; });
  return m;
}

var TECH = indexBy(TECHS);
var IMP = indexBy(IMPROVEMENTS);
var WONDER = indexBy(WONDERS);
var PART = indexBy(SPACE_PARTS);
var UNIT = indexBy(UNIT_TYPES);
var TRIBE = indexBy(TRIBES);
var GOVERNMENT = indexBy(GOVERNMENTS);

var MOVE_FRAC = 3;          /* Moves are counted in thirds: roads cost 1/3 */
var MAX_HP = 10;
var MAX_SPACE_STRUCTURALS = 16;
var FREE_UNITS_PER_CITY = 2;
var BASE_CONTENT = 4;
var VISIBILITY = 5;         /* Radius seen by units and cities */
var MAX_PLAYERS = 7;

/*** Production items: {kind: 'unit'|'imp'|'wonder'|'part', id} ***/

function P(kind, id) { return {kind: kind, id: id}; }

function prodEq(a, b) {
  return a && b && a.kind === b.kind && a.id === b.id;
}

function prodInfo(p) {
  switch (p.kind) {
    case 'unit': return UNIT[p.id];
    case 'imp': return IMP[p.id];
    case 'wonder': return WONDER[p.id];
    default: return PART[p.id];
  }
}

function prodName(p) { return prodInfo(p).name; }
function prodCost(p) { return prodInfo(p).cost; }

/* Switching between categories loses half of the shields */
function prodCategory(p) {
  return {unit: 0, imp: 1, wonder: 2, part: 3}[p.kind];
}

function prodDescribe(p) {
  var info = prodInfo(p);
  switch (p.kind) {
    case 'unit':
      return info.attack + '/' + info.defense + '/' + info.moves +
             ' upkeep ' + info.upkeep + (info.notes ? '  ' + info.notes : '');
    case 'imp':
      return info.effect + ' (upkeep ' + info.maintenance + ')';
    default:
      return info.effect;
  }
}

/* Gold needed to finish production right away */
function buyCost(p, stored) {
  var remaining = prodCost(p) - stored;
  if (remaining <= 0) return 0;
  var cost = 2 * remaining + Math.floor(remaining * remaining / 20);
  if (stored === 0) cost *= 2;
  if (p.kind === 'wonder') cost *= 2;
  return cost;
}

/*** Spaceship ***/

function newSpaceship() {
  return {structurals: 0, components: 0, modules: 0,
          launched: null, arrival: null};
}

function shipCount(ship, part) {
  return {Structural: ship.structurals, Component: ship.components,
          Module: ship.modules}[part];
}

function launchProblem(ship) {
  if (ship.launched !== null) return 'already launched';
  if (ship.structurals < 2) return 'needs at least 2 structurals';
  if (ship.components < 1) return 'needs at least 1 component';
  if (ship.modules < 1) return 'needs at least 1 module';
  if (ship.components + ship.modules > 2 * ship.structurals)
    return 'not enough structurals to hold every part';
  return null;
}

function travelTurns(ship, fusion) {
  var usable = Math.min(ship.components, 2 * ship.structurals);
  var turns = Math.max(24 - 2 * usable, 8);
  return fusion ? Math.max(turns - 4, 6) : turns;
}

/*** Per-civilization queries (civ is a game civilization object) ***/

function hasTech(civ, t) { return t === null || civ.techs.indexOf(t) >= 0; }

function canResearch(civ, t) {
  return civ.techs.indexOf(t) < 0 &&
         TECH[t].prereqs.every(function (p) { return hasTech(civ, p); });
}

function availableResearch(civ) {
  return TECHS.map(function (t) { return t.id; })
              .filter(function (t) { return canResearch(civ, t); });
}

function researchCost(civ) {
  var n = civ.techs.length;
  return 12 * (n + 2) + Math.floor(n * n / 8);
}

/*** Governments ***/

function government(civ) { return GOVERNMENT[civ.government]; }

/* Only after discovering its technology */
function canGovern(civ, id) { return hasTech(civ, GOVERNMENT[id].tech); }

/* Tax, luxury and science rates are in tenths */
function maxRate(civ) { return government(civ).maxRate; }

/* Brings the rates down to what the government allows */
function clampRates(civ) {
  var max = maxRate(civ);
  civ.taxRate = Math.min(civ.taxRate, max);
  civ.luxRate = Math.min(civ.luxRate, max);
  var excess = sciRate(civ) - max;
  if (excess <= 0) return;
  var toTax = Math.min(excess, max - civ.taxRate);
  civ.taxRate += toTax;
  civ.luxRate += excess - toTax;
}

/* A tile's yield under a government (changes y) */
function governYield(gov, y) {
  if (gov.id === 'Despotism')
    ['food', 'shields', 'trade'].forEach(function (k) { if (y[k] > 2) y[k]--; });
  if ((gov.id === 'Republic' || gov.id === 'Democracy') && y.trade > 0)
    y.trade++;
}

function sciRate(civ) { return 10 - civ.taxRate - civ.luxRate; }

/* The Colossus, but Darwin's Voyage */
function theWonder(w) {
  var name = WONDER[w].name;
  return (/'s? /.test(name) ? '' : 'the ') + name;
}

/* Some wonders stop working when their owner learns a later technology */
function wonderObsolete(civ, w) {
  return WONDER[w].obsolete !== null && hasTech(civ, WONDER[w].obsolete);
}

/* Whether a player has a wonder that still works.
 * worldWonders: [{wonder, owner, city}] */
function hasWonder(game, owner, w) {
  return !wonderObsolete(game.civs[owner], w) && game.worldWonders.some(function (x) {
    return x.wonder === w && x.owner === owner;
  });
}

function wonderBuilt(game, w) {
  return game.worldWonders.some(function (x) { return x.wonder === w; });
}

function canBuild(game, civ, city, p) {
  var info = prodInfo(p);
  switch (p.kind) {
    case 'unit':
      if (!hasTech(civ, info.tech)) return false;
      if (info.obsolete !== null && hasTech(civ, info.obsolete)) return false;
      if (info.nuclear && !wonderBuilt(game, 'ManhattanProject')) return false;
      return !info.sea || city.coastal;
    case 'imp':
      return hasTech(civ, info.tech) && !cityHas(city, p.id) &&
             (info.requires === null || cityHas(city, info.requires) ||
              (info.requires === 'Factory' && cityHas(city, 'MfgPlant'))) &&
             (!info.water || nearWater(game, city));
    case 'wonder':
      return hasTech(civ, info.tech) && !wonderBuilt(game, p.id);
    default:
      return hasTech(civ, info.tech) &&
             wonderBuilt(game, 'ApolloProgram') &&
             civ.spaceship.launched === null &&
             (p.id !== 'Structural' ||
              civ.spaceship.structurals < MAX_SPACE_STRUCTURALS);
  }
}

/* Next to a river or the ocean */
function nearWater(game, city) {
  return city.coastal || game.map.neighborhood(city.pos).some(function (j) {
    return game.map.at(j).river;
  });
}

/*** Kinds of units (info: an entry of UNIT_TYPES) ***/

function isLand(info) { return !info.sea && !info.air; }

/* Land units that fight and hold cities */
function isLandMilitary(info) {
  return isLand(info) && !info.settler && !info.trader && !info.diplomat;
}

/* Carriers take aircraft, the other ships land units */
function canCarry(ship, info) {
  return ship.capacity > 0 && (ship.carriesAir ? info.air : isLand(info));
}

function allProduction() {
  var v = [];
  UNIT_TYPES.forEach(function (u) { v.push(P('unit', u.id)); });
  IMPROVEMENTS.forEach(function (i) { v.push(P('imp', i.id)); });
  WONDERS.forEach(function (w) { v.push(P('wonder', w.id)); });
  SPACE_PARTS.forEach(function (s) { v.push(P('part', s.id)); });
  return v;
}

function availableProduction(game, civ, city) {
  return allProduction().filter(function (p) {
    return canBuild(game, civ, city, p);
  });
}

/* Strongest defensive land unit available */
function defaultProduction(game, civ, city) {
  var best = UNIT.Militia;
  UNIT_TYPES.forEach(function (u) {
    if (!isLandMilitary(u)) return;
    if (!canBuild(game, civ, city, P('unit', u.id))) return;
    if (u.defense > best.defense ||
        (u.defense === best.defense && u.cost < best.cost)) best = u;
  });
  return P('unit', best.id);
}

function techUnlocks(t) {
  var v = [];
  GOVERNMENTS.forEach(function (g) {
    if (g.tech === t) v.push('government');
  });
  UNIT_TYPES.forEach(function (u) { if (u.tech === t) v.push(u.name); });
  IMPROVEMENTS.forEach(function (i) { if (i.tech === t) v.push(i.name); });
  WONDERS.forEach(function (w) { if (w.tech === t) v.push(w.name); });
  SPACE_PARTS.forEach(function (p) { if (p.tech === t) v.push(p.name); });
  if (t === 'BridgeBuilding') v.push('roads over rivers');
  if (t === 'Railroad') v.push('railroads');
  if (t === 'FusionPower') v.push('faster spaceships');
  return v;
}

/*** Cities (data helpers) ***/

function cityHas(city, imp) { return city.improvements.indexOf(imp) >= 0; }

/*** Terrain ***/

var TERRAIN_TYPES = ['Desert', 'Plains', 'Grassland', 'Forest', 'Hills',
  'Mountains', 'Tundra', 'Glacier', 'Swamp', 'Jungle', 'Ocean', 'Unknown'];

var TERRAIN_BASE = {
  Desert: [0, 1, 0], Plains: [1, 1, 0], Grassland: [2, 0, 0],
  Forest: [1, 2, 0], Hills: [1, 0, 0], Mountains: [0, 1, 0],
  Tundra: [1, 0, 0], Glacier: [0, 0, 0], Swamp: [1, 0, 0],
  Jungle: [1, 0, 0], Ocean: [1, 0, 2], Unknown: [0, 0, 0]
};

var TERRAIN_MOVES = {
  Desert: 1, Plains: 1, Grassland: 1, Forest: 2, Hills: 2, Mountains: 3,
  Tundra: 1, Glacier: 2, Swamp: 2, Jungle: 2, Ocean: 1, Unknown: 1
};

function newTerrain(type) {
  return {type: type, river: false, road: false, rail: false,
          irrigation: false, mine: false, special: false};
}

function irrigationBonus(t) {
  return ['Desert', 'Plains', 'Grassland', 'Hills', 'Tundra']
           .indexOf(t) >= 0 ? 1 : 0;
}

function mineBonus(t) {
  return {Hills: 3, Mountains: 2, Desert: 1, Glacier: 1}[t] || 0;
}

function roadGivesTrade(t) {
  return t === 'Desert' || t === 'Plains' || t === 'Grassland';
}

function roadTurns(t) {
  if (t === 'Mountains') return 6;
  if (['Forest', 'Hills', 'Jungle', 'Swamp', 'Glacier'].indexOf(t) >= 0)
    return 4;
  return 2;
}

function railroadTurns(t) { return roadTurns(t) + 2; }
function irrigationTurns(t) { return t === 'Hills' ? 10 : 5; }
function mineTurns(t) {
  return t === 'Glacier' ? 15 : t === 'Desert' ? 5 : 10;
}

/* Food, shields and trade of a tile, including its improvements */
function tileYield(tr) {
  var b = TERRAIN_BASE[tr.type];
  var y = {food: b[0], shields: b[1], trade: b[2]};
  if (tr.special && tr.type === 'Grassland') y.shields += 1;
  if (tr.river && tr.type !== 'Ocean') y.trade += 1;
  if (tr.irrigation) y.food += irrigationBonus(tr.type);
  if (tr.mine) y.shields += mineBonus(tr.type);
  if (tr.road && roadGivesTrade(tr.type)) y.trade += 1;
  if (tr.rail && y.shields > 0) y.shields += 1;
  return y;
}

/* Defense multiplier, in percent */
function terrainDefense(tr) {
  var base = {Forest: 150, Jungle: 150, Swamp: 150, Hills: 200,
              Mountains: 300}[tr.type] || 100;
  if (tr.river && tr.type !== 'Ocean') base = base * 3 / 2;
  return base;
}

function describeTerrain(tr) {
  if (tr.type === 'Unknown') return 'Unknown';
  var flags = '';
  if (tr.special) flags += ' +Rich';
  if (tr.river) flags += ' +River';
  if (tr.rail) flags += ' +Rail';
  else if (tr.road) flags += ' +Road';
  if (tr.irrigation) flags += ' +Irr';
  if (tr.mine) flags += ' +Mine';
  var y = tileYield(tr);
  return tr.type + flags + ' ' + y.food + '/' + y.shields + '/' + y.trade;
}

/*** Calendar: 20 years per turn until 1 AD, then 10, then 5, then 2 ***/

function year(turn) {
  var t = turn, y;
  if (t <= 200) y = -4000 + 20 * t;
  else if (t <= 300) y = 10 * (t - 200);
  else if (t <= 400) y = 1000 + 5 * (t - 300);
  else y = 1500 + 2 * (t - 400);
  return y < 0 ? (-y) + ' BC' : Math.max(y, 1) + ' AD';
}

var ORDERS_TEXT = {
  None: '', Fortified: 'fortified', BuildRoad: 'building road',
  BuildRailroad: 'building railroad', BuildIrrigation: 'irrigating',
  BuildMine: 'mining', Sentry: 'sentried'
};

function describeMoves(unit) {
  var whole = Math.floor(unit.moves / MOVE_FRAC);
  var frac = unit.moves % MOVE_FRAC;
  if (frac === 0) return '' + whole;
  if (whole === 0) return frac + '/' + MOVE_FRAC;
  return whole + ' ' + frac + '/' + MOVE_FRAC;
}

function needsOrders(unit) {
  return unit.moves > 0 && unit.orders === 'None';
}

/* Random integer in [a, b) */
function randInt(a, b) { return a + Math.floor(Math.random() * (b - a)); }

function shuffle(v) {
  for (var i = v.length - 1; i > 0; i--) {
    var j = randInt(0, i + 1);
    var t = v[i]; v[i] = v[j]; v[j] = t;
  }
  return v;
}
