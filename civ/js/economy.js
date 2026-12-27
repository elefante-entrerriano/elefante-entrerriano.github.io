/* City economy: which tiles citizens work, and what the city produces. */

var SPECIALISTS = ['Entertainer', 'Taxman', 'Scientist'];
var SPECIALIST_NAMES = {Entertainer: 'Entertainers', Taxman: 'Taxmen',
                        Scientist: 'Scientists'};

function nextSpecialist(s) {
  return SPECIALISTS[(SPECIALISTS.indexOf(s) + 1) % SPECIALISTS.length];
}

/* Offsets of the tiles a city can work: a 5x5 square without corners */
var CITY_RADIUS = (function () {
  var v = [];
  for (var dy = -2; dy <= 2; dy++)
    for (var dx = -2; dx <= 2; dx++)
      if (!(Math.abs(dx) === 2 && Math.abs(dy) === 2)) v.push([dx, dy]);
  return v;
})();

function newCity(id, owner, pos, name, production, coastal) {
  return {
    id: id, owner: owner, pos: pos, name: name, size: 1,
    foodStored: 0, shieldsStored: 0, production: production,
    improvements: [], wonders: [], worked: [],
    requestedSpecialists: 0, specialist: 'Entertainer', coastal: coastal,
    turnStartShields: 0, turnStartCategory: prodCategory(production),
    bought: false, sold: false, manualTiles: false, report: null
  };
}

/* Whether a wonder in the city still works for its owner */
function cityHasWonder(game, city, w) {
  return city.wonders.indexOf(w) >= 0 &&
         !wonderObsolete(game.civs[city.owner], w);
}

function cityBuyCost(city) {
  return buyCost(city.production, city.shieldsStored);
}

function sizeCap(city) {
  return cityHas(city, 'Aqueduct') ? 99 : 10;
}

/* null if the city is not growing */
function turnsToGrow(city) {
  var r = city.report;
  if (r.foodSurplus <= 0 || city.size >= r.sizeCap) return null;
  var missing = r.foodBox - city.foodStored;
  return Math.max(Math.ceil(missing / r.foodSurplus), 1);
}

function turnsToComplete(city) {
  var s = city.report.shieldSurplus;
  var missing = prodCost(city.production) - city.shieldsStored;
  if (missing <= 0) return 1;
  if (s <= 0) return null;
  return Math.ceil(missing / s);
}

var computeCity;

(function () {

  function trunc(x) { return Math.trunc(x); }
  function percent(x, pct) { return trunc(x * pct / 100); }

  function tileScore(y) { return 4 * y.food + 3 * y.shields + 2 * y.trade; }

  /* The city center counts as irrigated and has a road */
  function centerYield(tr) {
    var y = tileYield(tr);
    if (!tr.irrigation && !tr.mine) y.food += irrigationBonus(tr.type);
    if (!tr.road && roadGivesTrade(tr.type)) y.trade += 1;
    y.shields = Math.max(y.shields, 1);
    return y;
  }

  /* Martial law: troops in the city keep some citizens content. In the
   * Republic and Democracy, those it has away from any city upset some. */
  function troopsEffect(game, city) {
    var gov = government(game.civs[city.owner]), here = 0, away = 0;
    game.units.forEach(function (u) {
      var info = UNIT[u.type];
      if (u.owner !== city.owner) return;
      if (u.pos === city.pos && isLandMilitary(info)) here++;
      if (gov.weariness > 0 && u.home === city.id && info.attack > 0 &&
          !game.cityAt(u.pos)) away++;
    });
    var each = Math.max(gov.weariness -
                        (hasWonder(game, city.owner, 'WomensSuffrage') ? 1 : 0), 0);
    return Math.min(here, gov.martialLaw) - each * away;
  }

  function contentLimitWithoutLuxuries(game, city) {
    var o = city.owner;
    var limit = BASE_CONTENT + troopsEffect(game, city);
    if (cityHas(city, 'Temple'))
      limit += (hasTech(game.civs[o], 'Mysticism') ? 2 : 1) *
               (hasWonder(game, o, 'Oracle') ? 2 : 1);
    if (cityHas(city, 'Colosseum')) limit += 3;
    if (cityHas(city, 'Cathedral'))
      limit += hasWonder(game, o, 'MichelangelosChapel') ? 6 : 4;
    if (cityHas(city, 'MassTransit')) limit += 2;
    if (hasWonder(game, o, 'JSBachsCathedral')) limit += 2;
    ['HangingGardens', 'UnitedNations', 'CureForCancer'].forEach(function (w) {
      if (hasWonder(game, o, w)) limit += 1;
    });
    return Math.max(limit, 0);
  }

  /* Recomputes the tiles worked by the city and its report */
  computeCity = function (game, city) {
    var map = game.map;
    var r = {tiles: []};

    /* Tiles worked by other cities, and tiles with enemy units */
    var taken = {};
    game.cities.forEach(function (c) {
      if (c.id === city.id) return;
      taken[c.pos] = true;
      c.worked.forEach(function (t) { taken[t] = true; });
    });
    var enemy = {};
    game.units.forEach(function (u) {
      if (u.owner !== city.owner) enemy[u.pos] = true;
    });

    CITY_RADIUS.forEach(function (o) {
      var c = map.wrap(city.pos, o[0], o[1]);
      if (c < 0) return;
      var center = o[0] === 0 && o[1] === 0;
      var tr = map.at(c);
      var y = center ? centerYield(tr) : tileYield(tr);
      if (y.trade > 0 && cityHasWonder(game, city, 'Colossus')) y.trade += 1;
      governYield(government(game.civs[city.owner]), y);
      r.tiles.push({offset: o, pos: c, yld: y, worked: center,
                    center: center,
                    available: center || (!taken[c] && !enemy[c])});
    });
    var byPos = {};
    r.tiles.forEach(function (t) { byPos[t.pos] = t; });

    /* Forget tiles that cannot be worked anymore. Without the player's
     * choices, the tiles are planned again from scratch. */
    var worked = [];
    if (city.manualTiles)
      city.worked.forEach(function (c) {
        var t = byPos[c];
        if (t && t.available && !t.center && worked.indexOf(c) < 0)
          worked.push(c);
      });

    var size = city.size;
    var canGrow = size < sizeCap(city);
    var settlers = game.units.filter(function (u) {
      return u.home === city.id && UNIT[u.type].settler;
    }).length;
    var globe = cityHasWonder(game, city, 'ShakespearesTheatre');
    var baseContent = contentLimitWithoutLuxuries(game, city);
    var idle = globe ? 0 : Math.max(size - baseContent, 0);

    /* Luxuries depend on the tiles worked, which depend on how many
     * citizens are unhappy: iterate until it settles */
    for (var iter = 0; iter < 4; iter++) {
      var allowed = size - idle;
      var target = allowed - Math.min(city.requestedSpecialists, allowed);
      while (worked.length > target) {
        var worst = 0;
        for (var k = 1; k < worked.length; k++)
          if (tileScore(byPos[worked[k]].yld) <
              tileScore(byPos[worked[worst]].yld)) worst = k;
        worked.splice(worst, 1);
      }
      while (worked.length < target) {
        /* Feed the city first, then balance */
        var food = 0;
        r.tiles.forEach(function (t) {
          if (t.center || worked.indexOf(t.pos) >= 0) food += t.yld.food;
        });
        var wanted = !canGrow ? 0 : size >= 4 ? 1 : 2;
        var hungry = food - 2 * size - settlers < wanted;
        var best = null, bestScore = -Infinity;
        r.tiles.forEach(function (t) {
          if (!t.available || t.center || worked.indexOf(t.pos) >= 0) return;
          var y = t.yld, s;
          if (hungry) s = 10 * y.food + tileScore(y);
          else if (!canGrow) s = y.food + 4 * y.shields + 3 * y.trade;
          else s = tileScore(y);
          if (s > bestScore) { bestScore = s; best = t; }
        });
        if (!best) break;
        worked.push(best.pos);
      }
      r.workers = worked.length;
      r.idle = idle;
      r.specialists = size - idle - r.workers;
      computeTotals(game, city, worked, r);
      r.contentLimit = baseContent + trunc(r.luxury / 2);
      var newIdle = globe ? 0 : Math.max(size - r.contentLimit, 0);
      if (newIdle >= idle) break;
      idle = newIdle;
    }

    r.tiles.forEach(function (t) {
      if (worked.indexOf(t.pos) >= 0) t.worked = true;
    });
    city.worked = worked;
    city.report = r;
  };

  function computeTotals(game, city, worked, r) {
    var civ = game.civs[city.owner];
    var o = city.owner;
    var size = city.size;
    var f = 0, s = 0, t = 0;
    r.tiles.forEach(function (tile) {
      if (tile.center || worked.indexOf(tile.pos) >= 0) {
        f += tile.yld.food; s += tile.yld.shields; t += tile.yld.trade;
      }
    });
    r.food = f; r.shields = s; r.trade = t;

    var supported = game.units.filter(function (u) {
      return u.home === city.id;
    });

    /* Food */
    r.foodEaten = 2 * size;
    r.settlerFood = supported.filter(function (u) {
      return UNIT[u.type].settler;
    }).length;
    r.foodSurplus = r.food - r.foodEaten - r.settlerFood;
    r.foodBox = (size + 1) * 10;
    r.sizeCap = sizeCap(city);

    /* Shields */
    var pct = 100;
    var mfg = cityHas(city, 'MfgPlant');
    if (mfg || cityHas(city, 'Factory')) {
      pct += mfg ? 100 : 50;
      if (['PowerPlant', 'HydroPlant', 'NuclearPlant'].some(function (i) {
            return cityHas(city, i);
          }) || hasWonder(game, o, 'HooverDam')) pct += 50;
    }
    if (cityHas(city, 'RecyclingCenter')) pct += 25;
    if (cityHasWonder(game, city, 'Pyramids')) pct += 25;
    r.shieldBonus = percent(r.shields, pct) - r.shields;
    var free = FREE_UNITS_PER_CITY;
    var upkeeps = supported.map(function (u) { return UNIT[u.type].upkeep; })
                           .sort(function (a, b) { return b - a; });
    var upkeep = 0;
    for (var k = free; k < upkeeps.length; k++) upkeep += upkeeps[k];
    r.unitUpkeep = upkeep;
    r.shieldSurplus = r.shields + r.shieldBonus - upkeep;

    /* Trade and corruption */
    var cpct;
    if (cityHas(city, 'Palace') || civ.government === 'Democracy') cpct = 0;
    else {
      var capital = civ.capital === null ? null : game.cityById(civ.capital);
      cpct = capital === null ? 40 :
             civ.government === 'Communism' ? 15 :
             Math.min(trunc(game.map.distance(capital.pos, city.pos) * 3 / 2),
                      50);
      if (cityHas(city, 'Courthouse')) cpct = trunc(cpct / 2);
    }
    r.corruption = percent(r.trade, cpct);
    var net = r.trade - r.corruption;
    var tax = trunc((net * civ.taxRate + 5) / 10);
    var lux = Math.min(trunc((net * civ.luxRate + 5) / 10), net - tax);
    var sci = net - tax - lux;
    var spec = function (kind) {
      return city.specialist === kind ? 2 * r.specialists : 0;
    };
    var money = 100, luxp = 100, scip = 100;
    ['Marketplace', 'Bank'].forEach(function (i) {
      if (cityHas(city, i)) { money += 50; luxp += 50; }
    });
    ['Library', 'University'].forEach(function (i) {
      if (cityHas(city, i)) scip += 50;
    });
    ['CopernicusObservatory', 'IsaacNewtonsCollege'].forEach(function (w) {
      if (cityHasWonder(game, city, w)) scip += 100;
    });
    if (hasWonder(game, o, 'SETIProgram')) scip += 50;
    r.gold = percent(tax, money) + spec('Taxman');
    r.luxury = percent(lux, luxp) + spec('Entertainer');
    r.science = percent(sci, scip) + spec('Scientist');

    /* Maintenance */
    r.maintenance = 0;
    city.improvements.forEach(function (i) {
      r.maintenance += IMP[i].maintenance;
    });
  }

})();
