/* Computer player.
 *
 * It acts through the same actions as a human and only looks at tiles its
 * civilization knows. Every turn it:
 *   - picks research and adjusts tax rates,
 *   - chooses what each city builds (defenders first, then Settlers while
 *     there is room to expand, improvements as cities need them, wonders
 *     in productive cities, an army once enemies are known, and the
 *     spaceship at the end),
 *   - sends Settlers to the best city sites it knows, or to improve
 *     terrain around its cities,
 *   - keeps every city garrisoned,
 *   - sends the rest of its military to explore and to attack enemy
 *     units and cities when the odds are good,
 *   - sends Caravans to its wonders or to trade, and Diplomats to steal
 *     technologies,
 *   - flies Fighters and Bombers out of its cities and Carriers, and brings
 *     them back in time; launches Nuclear units; hunts ships at sea.
 */

var AI_RESEARCH = [
  'BronzeWorking', 'Alphabet', 'CeremonialBurial', 'Masonry', 'Pottery',
  'Writing', 'Currency', 'CodeOfLaws', 'Monarchy', 'HorsebackRiding', 'IronWorking',
  'Mathematics', 'Literacy', 'Mysticism', 'Philosophy', 'Trade',
  'TheRepublic', 'TheWheel', 'Construction', 'Banking',
  'Astronomy', 'University', 'Religion', 'Engineering', 'Invention',
  'Gunpowder', 'Medicine', 'BridgeBuilding'
];

var AI_WONDERS = [
  'ApolloProgram', 'ManhattanProject', 'Pyramids', 'HangingGardens', 'GreatLibrary', 'Oracle',
  'GreatWall', 'CopernicusObservatory', 'MichelangelosChapel',
  'JSBachsCathedral', 'IsaacNewtonsCollege', 'DarwinsVoyage',
  'WomensSuffrage', 'HooverDam', 'ShakespearesTheatre', 'Colossus',
  'SETIProgram', 'CureForCancer', 'UnitedNations', 'Lighthouse',
  'MagellansExpedition'
];

var AI_IMPROVEMENT_ORDER = [
  'Granary', 'Library', 'Marketplace', 'Courthouse', 'Temple'
];

/* Spaceship the computer builds before launching */
var AI_SHIP = {structurals: 4, components: 3, modules: 1};

var UNREACHABLE = 0x3fffffff;
var SETTLER_RANGE_TURNS = 12;
var MAX_STEPS = 12;
/* Ships that carry settlers to other islands, best first */
var AI_CARRIERS = ['Transport', 'Frigate', 'Sail', 'Trireme'];
var FERRY_WAIT_TURNS = 3;
var AI_MAX_CITIES = 14;      /* in port for more settlers; at the coast */

/* Tiles from its base at which each aircraft can strike and still come back */
var AI_AIR_RANGE = {Fighter: 5, Bomber: 8};
var AI_SPECIAL_UNITS = ['Caravan', 'Diplomat', 'Fighter', 'Bomber', 'Nuclear',
                        'Carrier', 'Submarine', 'Battleship', 'Cruiser',
                        'Ironclad'];
var AI_NUKE_VALUE = 100;     /* Least damage worth a Nuclear unit */

/* Ships that carry land units */
function isFerry(info) { return info.capacity > 0 && !info.carriesAir; }

/* Probability that the attacker wins a fight to the death, where each
 * round the defender loses one hit point with probability p */
function winProbability(p, ahp, dhp) {
  var w = [];
  for (var i = 0; i <= ahp; i++) {
    w.push(new Float64Array(dhp + 1));
    if (i === 0) continue;
    w[i][0] = 1;
    for (var j = 1; j <= dhp; j++)
      w[i][j] = p * w[i][j - 1] + (1 - p) * w[i - 1][j];
  }
  return w[ahp][dhp];
}

function AIPlayer(game, id) {
  this.game = game;
  this.id = id;
  this.settlerTargets = {};      /* unit id -> position */
  this.ferryTargets = {};        /* ship id -> {site, landing} */
  this.ferryWait = {};           /* ship id -> turns spent waiting */
  this.spied = {};               /* city id -> turn until which not to
                                  * send another Diplomat */
  this.shielded = {};            /* cities seen to stop a nuclear attack */
  this.badSites = {};            /* position -> turn until which to skip */
}

(function () {
  var A = AIPlayer.prototype;

  /*** What this player can see ***/

  A.civ = function () { return this.game.civs[this.id]; };

  A.known = function (pos) { return this.game.civs[this.id].known[pos]; };

  A.terrainType = function (pos) {
    return this.known(pos) ? this.game.map.tiles[pos].type : 'Unknown';
  };

  A.knownLand = function (pos) {
    var t = this.terrainType(pos);
    return t !== 'Ocean' && t !== 'Unknown';
  };

  /* Cities and units on known tiles */
  A.survey = function () {
    var self = this, g = this.game;
    this.cities = g.cities.filter(function (c) {
      return c.owner === self.id || self.known(c.pos);
    });
    this.cityAtPos = {};
    this.cities.forEach(function (c) { self.cityAtPos[c.pos] = c; });
    this.refreshEnemies();
  };

  A.refreshEnemies = function () {
    var self = this;
    this.enemies = this.game.units.filter(function (u) {
      return u.owner !== self.id && self.known(u.pos);
    });
    this.enemyAt = {};
    this.enemies.forEach(function (u) {
      (self.enemyAt[u.pos] = self.enemyAt[u.pos] || []).push(u);
    });
  };

  A.cityAt = function (pos) { return this.cityAtPos[pos] || null; };

  A.enemyUnitsAt = function (pos) { return this.enemyAt[pos] || []; };

  A.ownCities = function () { return this.game.ownCities(this.id); };

  A.ownUnits = function () { return this.game.ownUnits(this.id); };

  A.enemyNear = function (pos, r) {
    var map = this.game.map;
    return this.enemies.some(function (u) {
      return UNIT[u.type].attack > 0 && map.distance(u.pos, pos) <= r;
    });
  };

  function isMilitary(u) {
    var i = UNIT[u.type];
    return i.sea || isLandMilitary(i);
  }

  /* Performs an action; true if it worked. The world may have changed. */
  A.act = function (result) {
    this.refreshEnemies();
    return result === null;
  };

  A.move = function (unit, to) {
    var d = this.game.map.delta(unit.pos, to);
    return this.act(this.game.moveUnit(this.id, unit.id, d[0], d[1]));
  };

  /*** Pathfinding ***/

  /* Cheapest paths (in thirds of a move) from the unit's position.
   * Enemy-held tiles can be reached (to attack them) but not crossed. */
  A.paths = function (unit) {
    var g = this.game, map = g.map, n = map.tiles.length, self = this;
    var dist = new Int32Array(n).fill(UNREACHABLE);
    var prev = new Int32Array(n).fill(-1);
    var blocked = new Uint8Array(n), ownCity = new Uint8Array(n);
    this.enemies.forEach(function (u) { blocked[u.pos] = 1; });
    this.cities.forEach(function (c) {
      if (c.owner === self.id) ownCity[c.pos] = 1; else blocked[c.pos] = 1;
    });
    var known = this.civ().known, tiles = map.tiles;
    var sea = UNIT[unit.type].sea, air = UNIT[unit.type].air;
    var start = unit.pos;
    dist[start] = 0;
    var heap = new MinHeap();
    heap.push(0, start);
    while (heap.size() > 0) {
      var d = heap.topKey(), i = heap.pop();
      if (d > dist[i]) continue;
      if (i !== start && blocked[i]) continue;
      var from = tiles[i];
      for (var dy = -1; dy <= 1; dy++)
        for (var dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          var j = map.wrap(i, dx, dy);
          if (j < 0 || !known[j]) continue;
          var to = tiles[j], cost;
          if (air) {
            cost = MOVE_FRAC;
          } else if (sea) {
            if (to.type !== 'Ocean' && !ownCity[j]) continue;
            cost = MOVE_FRAC;
          } else {
            if (to.type === 'Ocean') continue;
            var fr = from.rail || ownCity[i], trl = to.rail || ownCity[j];
            if (fr && trl && (from.rail || to.rail)) cost = 0;
            else if ((from.road || ownCity[i]) && (to.road || ownCity[j]))
              cost = 1;
            else cost = TERRAIN_MOVES[to.type] * MOVE_FRAC;
          }
          if (d + cost < dist[j]) {
            dist[j] = d + cost;
            prev[j] = i;
            heap.push(d + cost, j);
          }
        }
    }
    return {dist: dist, prev: prev, start: start};
  };

  A.firstStep = function (paths, to) {
    var i = to;
    if (paths.dist[i] === UNREACHABLE || i === paths.start) return null;
    while (paths.prev[i] !== paths.start) {
      i = paths.prev[i];
      if (i < 0) return null;
    }
    return i;
  };

  A.turnsAway = function (unit, paths, to) {
    var d = paths.dist[to];
    if (d === UNREACHABLE) return UNREACHABLE;
    var per = UNIT[unit.type].moves * MOVE_FRAC;
    return Math.floor((d + per - 1) / per);
  };

  /* Moves one step towards `to`; false if no progress is possible */
  A.stepTowards = function (unit, to) {
    var next = this.firstStep(this.paths(unit), to);
    if (next === null) return false;
    return this.move(unit, next);
  };

  /* Nearest reachable known tile next to unexplored land or sea */
  A.explorationTarget = function (paths) {
    var map = this.game.map, known = this.civ().known;
    var best = null, bd = UNREACHABLE;
    for (var i = 0; i < paths.dist.length; i++) {
      var d = paths.dist[i];
      if (d === UNREACHABLE || d === 0 || d >= bd) continue;
      if (this.enemyUnitsAt(i).length > 0) continue;
      var frontier = map.neighborhood(i).some(function (c) {
        return !known[c];
      });
      if (frontier) { bd = d; best = i; }
    }
    return best;
  };

  /*** Combat ***/

  A.attackOdds = function (attacker, pos) {
    var defenders = this.enemyUnitsAt(pos);
    if (defenders.length === 0) return {p: 1, value: 0};
    var g = this.game;
    var d = g.bestDefender(attacker, pos);
    var as = g.attackStrength(attacker);
    var ds = Math.max(g.defenseStrength(d, attacker, pos), 0.1);
    var p = winProbability(as / (as + ds), attacker.hp, d.hp);
    var value = this.cityAt(pos) ? UNIT[d.type].cost :
      defenders.reduce(function (s, u) { return s + UNIT[u.type].cost; }, 0);
    return {p: p, value: value};
  };

  A.worthAttacking = function (attacker, pos) {
    var info = UNIT[attacker.type];
    if (info.attack === 0) return false;
    if (isLand(info) && this.terrainType(pos) === 'Ocean') return false;
    if (info.seaOnly && !this.game.atSea(pos)) return false;
    var o = this.attackOdds(attacker, pos);
    var bonus = this.cityAt(pos) ? 30 : 0;
    return o.p >= 0.7 ||
           (o.p >= 0.35 && o.p * (o.value + bonus) > (1 - o.p) * info.cost);
  };

  /* Attacks or captures something next to the unit, if worthwhile */
  A.attackAdjacent = function (unit) {
    var info = UNIT[unit.type], best = null, bs = -1;
    this.game.map.neighbors(unit.pos).forEach(function (pos) {
      var city = this.cityAt(pos), enemies = this.enemyUnitsAt(pos), s;
      if (city && city.owner !== this.id && enemies.length === 0 &&
          !info.sea && info.attack > 0) s = 10;
      else if (enemies.length > 0 && this.worthAttacking(unit, pos))
        s = this.attackOdds(unit, pos).p;
      else return;
      if (s > bs) { bs = s; best = pos; }
    }, this);
    return best !== null && this.move(unit, best);
  };

  /*** The turn ***/

  A.playTurn = function () {
    var civ = this.civ();
    this.survey();
    if (!launchProblem(civ.spaceship) && this.shipComplete() &&
        civ.spaceship.launched === null)
      this.game.launchSpaceship(this.id);
    this.planColonies();
    this.manageResearch();
    this.manageGovernment();
    this.manageRates();
    this.manageCities();
    this.moveSettlers();
    this.disbandBurdens(this.assignGarrisons());
    this.moveAgents();
    /* Bombs first: they open the way for the troops */
    this.moveAircraft();
    this.moveMilitary(this.assignGarrisons());
    this.moveShips();
    /* Settlers that a ship brought to the coast go ashore */
    this.moveSettlers();
  };

  A.shipComplete = function () {
    var s = this.civ().spaceship;
    return s.structurals >= AI_SHIP.structurals &&
           s.components >= AI_SHIP.components && s.modules >= AI_SHIP.modules;
  };

  A.atWar = function () {
    var self = this;
    return this.enemies.length > 0 ||
           this.cities.some(function (c) { return c.owner !== self.id; });
  };

  /* Units that cost a city the shields it needs, and are not needed as
   * garrisons, go home for good. In peace this keeps a small army. */
  A.disbandBurdens = function (garrisons) {
    var war = this.atWar(), self = this;
    this.ownCities().forEach(function (city) {
      var r = city.report;
      if (r.unitUpkeep === 0 || r.shieldSurplus >= 3) return;
      if (war && r.shieldSurplus >= 1) return;
      var spare = self.ownUnits().filter(function (u) {
        return u.home === city.id && isMilitary(u) && !(u.id in garrisons) &&
               !UNIT[u.type].sea;
      }).sort(function (a, b) {
        return (UNIT[a.type].attack + UNIT[a.type].defense) -
               (UNIT[b.type].attack + UNIT[b.type].defense);
      });
      spare.slice(0, war ? 1 : r.unitUpkeep).forEach(function (u) {
        self.game.disbandUnit(self.id, u.id);
      });
    });
  };

  A.manageResearch = function () {
    var civ = this.civ(), available = availableResearch(civ);
    if (available.length === 0) return;
    if (civ.researching && available.indexOf(civ.researching) >= 0) return;
    /* Islands to settle and no ships yet: Map Making first */
    var order = !this.homeRoom && this.ownCities().length >= 3 ?
                ['MapMaking'].concat(AI_RESEARCH) : AI_RESEARCH;
    var choice = order.filter(function (t) {
      return available.indexOf(t) >= 0;
    })[0] || available[0];
    this.game.setResearch(this.id, choice);
  };

  /* Now and then, tries every government on its cities as they are and keeps
   * the best, if it is clearly better */
  A.manageGovernment = function () {
    var civ = this.civ(), game = this.game, self = this;
    var current = civ.government, tax = civ.taxRate, lux = civ.luxRate;
    if ((game.turn + this.id) % 5 !== 0 || this.ownCities().length === 0) return;
    var score = function (id) {
      civ.government = id;
      clampRates(civ);
      game.refresh(self.id);
      var s = self.ownCities().reduce(function (s, c) {
        var r = c.report;
        return s + 2 * r.food + 3 * (r.shields + r.shieldBonus) + 2 * r.gold +
               2 * r.science + r.luxury;
      }, 0);
      civ.taxRate = tax;
      civ.luxRate = lux;
      return s;
    };
    var best = current, bs = 1.05 * score(current);
    GOVERNMENTS.forEach(function (g) {
      if (g.id === current || !canGovern(civ, g.id)) return;
      var s = score(g.id);
      if (s > bs) { best = g.id; bs = s; }
    });
    civ.government = current;
    game.refresh(this.id);
    if (best !== current) game.setGovernment(this.id, best);
  };

  A.manageRates = function () {
    var civ = this.civ(), tax = civ.taxRate, lux = civ.luxRate;
    var max = maxRate(civ);
    var cities = this.ownCities();
    var unhappy = cities.reduce(function (s, c) {
      return s + c.report.idle;
    }, 0);
    var nlux = unhappy > 2 ? 2 : 0, ntax = tax;
    if (civ.income < 0 || civ.gold < 20) ntax = Math.min(tax + 1, max);
    else if (civ.gold > 120 + 15 * cities.length && tax > 2) ntax = tax - 1;
    if (ntax + nlux > 10) nlux = 10 - ntax;
    if (10 - ntax - nlux > max) ntax = 10 - nlux - max;
    if (ntax !== tax || nlux !== lux) this.game.setRates(this.id, ntax, nlux);
  };

  /*** Cities ***/

  A.garrisonSize = function (city) {
    return this.ownUnits().filter(function (u) {
      return u.pos === city.pos && !UNIT[u.type].sea && isMilitary(u);
    }).length;
  };

  A.wantedDefenders = function (city) {
    var n = 1;
    if (city.size >= 5) n++;
    if (this.enemyNear(city.pos, 4)) n++;
    return n;
  };

  A.bestUnit = function (city, score) {
    var civ = this.civ(), game = this.game, best = null, bs = null;
    UNIT_TYPES.forEach(function (u) {
      if (!isLandMilitary(u) || !canBuild(game, civ, city, P('unit', u.id)))
        return;
      var s = score(u);
      if (best === null || s > bs || (s === bs && u.cost < best.cost)) {
        best = u;
        bs = s;
      }
    });
    return best ? P('unit', best.id) : defaultProduction(game, civ, city);
  };

  A.bestDefender = function (city) {
    return this.bestUnit(city, function (u) { return 2 * u.defense - u.attack; });
  };

  A.bestAttacker = function (city) {
    return this.bestUnit(city, function (u) {
      return 3 * u.attack + u.defense + u.moves;
    });
  };

  A.desiredProduction = function (city, empire) {
    var game = this.game, civ = this.civ(), r = city.report, self = this;
    var can = function (p) { return canBuild(game, civ, city, p); };
    var imp = function (i) { return P('imp', i); };
    var garrison = this.garrisonSize(city);

    /* 1. Defend */
    if (garrison === 0) return this.bestDefender(city);
    if (garrison < this.wantedDefenders(city) && this.enemyNear(city.pos, 4)) {
      if (garrison >= 2 && can(imp('CityWalls'))) return imp('CityWalls');
      return this.bestDefender(city);
    }

    /* 2. The space race */
    if (empire.spaceCities.indexOf(city.id) >= 0) {
      if (can(P('wonder', 'ApolloProgram'))) return P('wonder', 'ApolloProgram');
      var ship = civ.spaceship;
      var building = function (part) {
        return self.ownCities().filter(function (c) {
          return c.id !== city.id && prodEq(c.production, P('part', part));
        }).length;
      };
      var s = ship.structurals + building('Structural');
      var c = ship.components + building('Component');
      var m = ship.modules + building('Module');
      var busy = city.production.kind === 'part';
      var wanted = [
        /* Structurals must hold every other part */
        ['Structural', 2 * s < c + m],
        ['Module', m < AI_SHIP.modules],
        ['Component', c < AI_SHIP.components],
        ['Structural', s < AI_SHIP.structurals],
        /* Already at work on a part: something still useful */
        ['Structural', busy && 2 * s < c + m + 2],
        ['Component', busy]
      ];
      for (var k = 0; k < wanted.length; k++)
        if (wanted[k][1] && can(P('part', wanted[k][0])))
          return P('part', wanted[k][0]);
    }

    /* 3. Workers for hungry land: irrigation feeds the city */
    var settlers = P('unit', 'Settlers');
    var makingSettlers = prodEq(city.production, settlers);
    if (empire.settlers === 0 && city.size >= 2 && r.foodSurplus <= 0 &&
        (makingSettlers || empire.settlersInProduction === 0))
      return settlers;

    /* 4. A ship to carry settlers to other islands */
    var carrier = this.bestCarrier(city);
    if ((this.wantFerry || this.wantExplorer) && carrier && city.coastal &&
        r.shieldSurplus >= 2 &&
        this.carriers().length === 0 &&
        !this.ownCities().some(function (c) {
          return c !== city && c.production.kind === 'unit' &&
                 isFerry(UNIT[c.production.id]);
        }))
      return carrier;

    /* 4. Expand */
    if (empire.wantsSettlers() && r.foodSurplus >= 1 &&
        (city.size >= 2 || r.foodSurplus >= 2) &&
        (makingSettlers || empire.settlersInProduction < 2))
      return settlers;

    /* A few modern or special units do not wait for every improvement */
    if (city.size >= 5 && r.idle === 0 &&
        garrison >= this.wantedDefenders(city) &&
        this.countUnits(AI_SPECIAL_UNITS, city) < Math.ceil(empire.cities / 3)) {
      var early = this.specialUnit(city, empire);
      if (early) return early;
    }

    /* 5. Make the city better */
    var hasPlant = hasWonder(game, this.id, 'HooverDam') ||
      ['PowerPlant', 'HydroPlant', 'NuclearPlant'].some(function (i) {
        return cityHas(city, i);
      });
    var needs = [
      [city.size >= 4 || r.idle > 0, 'Temple'],
      [r.trade >= 5, 'Library'],
      [r.trade >= 6, 'Marketplace'],
      [city.size >= 9, 'Aqueduct'],
      [r.corruption >= 3, 'Courthouse'],
      [city.size >= 5, 'Granary'],
      [r.idle > 0, 'Colosseum'],
      [r.trade >= 12, 'University'],
      [r.trade >= 12, 'Bank'],
      [r.idle > 0, 'Cathedral'],
      [r.shields >= 8, 'Factory'],
      [r.shields >= 10 && !hasPlant, 'NuclearPlant'],
      [r.shields >= 10 && !hasPlant, 'PowerPlant'],
      [r.shields >= 10 && !hasPlant, 'HydroPlant'],
      [r.idle > 0, 'MassTransit'],
      [r.shields >= 15, 'RecyclingCenter'],
      [r.shields >= 20, 'MfgPlant'],
      [city.size >= 6 || empire.atWar, 'CityWalls']
    ];
    for (k = 0; k < needs.length; k++)
      if (needs[k][0] && can(imp(needs[k][1]))) return imp(needs[k][1]);

    /* 6. Second defender in big cities */
    if (garrison < this.wantedDefenders(city)) return this.bestDefender(city);

    /* 7. Wonders in productive cities */
    var wonder = function () {
      for (var k = 0; k < AI_WONDERS.length; k++)
        if (can(P('wonder', AI_WONDERS[k])) &&
            !wonderObsolete(civ, AI_WONDERS[k]))
          return P('wonder', AI_WONDERS[k]);
      return null;
    };
    if (r.shieldSurplus >= 5 &&
        (empire.wonderCity === null || empire.wonderCity === city.id)) {
      var w = wonder();
      if (w) return w;
    }

    /* 8. Caravans, Diplomats, aircraft and warships when there is a use for
     * them, then an army, as long as cities can support it */
    var special = this.specialUnit(city, empire);
    if (special) return special;
    if (empire.atWar && r.shieldSurplus >= 2 &&
        empire.attackers < 2 + 2 * empire.cities)
      return this.bestAttacker(city);
    /* Someone has to find the neighbours */
    if (empire.attackers < 1 && r.shieldSurplus >= 1 && empire.cities >= 2)
      return this.bestAttacker(city);

    /* 9. Anything useful left; small towns raise troops instead of paying
     * upkeep for buildings they barely use */
    if (city.size <= 3 && empire.atWar && r.shieldSurplus >= 1)
      return this.bestAttacker(city);
    for (k = 0; k < AI_IMPROVEMENT_ORDER.length; k++)
      if (can(imp(AI_IMPROVEMENT_ORDER[k]))) return imp(AI_IMPROVEMENT_ORDER[k]);
    /* A wonder is better than one more unit to pay for */
    w = wonder();
    if (w) return w;
    var supported = this.ownUnits().filter(function (u) {
      return u.home === city.id;
    }).length;
    if (supported < FREE_UNITS_PER_CITY || empire.atWar)
      return this.bestDefender(city);
    for (k = 0; k < IMPROVEMENTS.length; k++)
      if (IMPROVEMENTS[k].id !== 'Palace' && can(imp(IMPROVEMENTS[k].id))) return imp(IMPROVEMENTS[k].id);
    return this.bestDefender(city);
  };

  A.manageCities = function () {
    var empire = this.empire(), civ = this.civ(), game = this.game;
    this.ownCities().forEach(function (city) {
      var desired = this.desiredProduction(city, empire);
      if (desired.kind === 'wonder') empire.wonderCity = city.id;
      var settlers = P('unit', 'Settlers');
      if (prodEq(desired, settlers) && !prodEq(city.production, settlers))
        empire.settlersInProduction++;
      var urgent = this.garrisonSize(city) === 0;
      var cheap = prodCategory(desired) === prodCategory(city.production) ||
                  city.shieldsStored <= 5;
      var impossible = !canBuild(game, civ, city, city.production);
      if (!prodEq(desired, city.production) && !city.bought &&
          (urgent || cheap || impossible))
        game.setProduction(this.id, city.id, desired);

      /* Buy defenders in danger, and spend a big treasury */
      var cost = cityBuyCost(city);
      if (cost === 0 || city.bought) return;
      var danger = urgent && this.enemyNear(city.pos, 3);
      var isUnit = city.production.kind === 'unit';
      var spare = civ.gold - 80 - 10 * empire.cities;
      if ((danger && isUnit && cost <= civ.gold) ||
          ((!isUnit || AI_SPECIAL_UNITS.indexOf(city.production.id) >= 0) &&
           cost <= spare && city.size >= 4))
        game.buyProduction(this.id, city.id);
    }, this);
  };

  /*** Settlers ***/

  A.tileValue = function (pos) {
    if (!this.known(pos)) return 3;
    var tr = this.game.map.tiles[pos], y = tileYield(tr);
    var v = 3 * y.food + 2 * y.shields + 2 * y.trade;
    if (irrigationBonus(tr.type) > 0) v++;
    return v;
  };

  A.siteValue = function (pos) {
    if (!this.knownLand(pos)) return null;
    var map = this.game.map, k;
    for (k = 0; k < this.cities.length; k++)
      if (map.distance(this.cities[k].pos, pos) < 4) return null;
    for (var id in this.settlerTargets)
      if (map.distance(this.settlerTargets[id], pos) < 4) return null;
    var value = 0, land = 0;
    for (k = 0; k < CITY_RADIUS.length; k++) {
      var c = map.wrap(pos, CITY_RADIUS[k][0], CITY_RADIUS[k][1]);
      if (c < 0) continue;
      value += this.tileValue(c);
      if (this.knownLand(c)) land++;
    }
    if (land < 8) return null;
    var tr = map.tiles[pos], self = this;
    if (tr.river) value += 6;
    if (map.neighborhood(pos).some(function (c) {
      return self.terrainType(c) === 'Ocean';
    })) value += 4;
    if (['Grassland', 'Plains', 'Hills'].indexOf(tr.type) >= 0) value += 4;
    if (['Glacier', 'Swamp', 'Jungle'].indexOf(tr.type) >= 0) value -= 15;
    return value;
  };

  A.chooseSite = function (unit, paths) {
    var best = null, bs = 0;
    var maxDist = SETTLER_RANGE_TURNS * UNIT[unit.type].moves * MOVE_FRAC;
    for (var i = 0; i < paths.dist.length; i++) {
      if (paths.dist[i] > maxDist) continue;
      if (this.enemyUnitsAt(i).length > 0) continue;
      var v = this.siteValue(i);
      if (v === null) continue;
      var score = v - 4 * this.turnsAway(unit, paths, i);
      if (best === null || score > bs) { best = i; bs = score; }
    }
    return best !== null && bs > 40 ? best : null;
  };

  A.moveSettlers = function () {
    var self = this;
    var ids = this.ownUnits().filter(function (u) {
      return UNIT[u.type].settler;
    }).map(function (u) { return u.id; });
    for (var id in this.settlerTargets)
      if (ids.indexOf(+id) < 0) delete this.settlerTargets[id];
    /* Settlers waiting for a ship give up when there is land at home again,
     * or no ship to wait for */
    var g = this.game, noShip = this.carriers().length === 0 &&
      !this.ownCities().some(function (c) {
        return c.production.kind === 'unit' && isFerry(UNIT[c.production.id]);
      });
    ids.forEach(function (id) {
      var u = g.unitById(id);
      if (u.orders === 'Sentry' && !g.aboard(u) &&
          (self.homeRoom || noShip || self.overseas === null))
        u.orders = 'None';
    });
    ids.forEach(function (id) {
      for (var k = 0; k < MAX_STEPS; k++) {
        var u = self.game.unitById(id);
        if (!u || u.moves === 0 || u.orders !== 'None') break;
        if (!self.settlerStep(u)) break;
      }
    });
  };

  /* One action for a Settlers; false when it is done for the turn */
  A.settlerStep = function (unit) {
    var g = this.game;
    /* The very first city is founded on the spot */
    if (this.ownCities().length === 0 &&
        g.buildCity(this.id, unit.id, '') === null) {
      this.survey();
      return false;
    }
    /* Look for the best site again: we may know more by now */
    delete this.settlerTargets[unit.id];
    var paths = this.paths(unit);
    var target = this.chooseSite(unit, paths);
    if (target === null && g.aboard(unit)) return false;
    if (target === null && this.goToPort(unit, paths)) return false;
    if (target === null) return this.improveTerrain(unit, paths);
    if (target === unit.pos) {
      g.buildCity(this.id, unit.id, '');
      this.survey();
      return false;
    }
    this.settlerTargets[unit.id] = target;
    var next = this.firstStep(paths, target);
    return next !== null && this.move(unit, next);
  };

  /* Best terrain improvement for a tile near our cities */
  A.terrainJob = function (pos) {
    if (this.cityAt(pos)) return null;
    var tr = this.game.map.tiles[pos], t = tr.type, self = this;
    var worked = this.ownCities().some(function (c) {
      return c.worked.indexOf(pos) >= 0;
    });
    var bonus = worked ? 3 : 0;
    if (!tr.irrigation && !tr.mine && irrigationBonus(t) > 0 &&
        t !== 'Hills' && this.game.waterNearby(pos))
      return {orders: 'BuildIrrigation', value: 6 + bonus};
    if (!tr.mine && !tr.irrigation && t === 'Hills')
      return {orders: 'BuildMine', value: 5 + bonus};
    if (!tr.road && roadGivesTrade(t) && worked &&
        (!tr.river || hasTech(self.civ(), 'BridgeBuilding')))
      return {orders: 'BuildRoad', value: 4 + bonus};
    if (tr.road && !tr.rail && worked && hasTech(self.civ(), 'Railroad'))
      return {orders: 'BuildRailroad', value: 3 + bonus};
    if (!tr.mine && mineBonus(t) > 1 && worked)
      return {orders: 'BuildMine', value: 3 + bonus};
    return null;
  };

  A.improveTerrain = function (unit, paths) {
    var g = this.game, map = g.map, self = this;
    var job = this.terrainJob(unit.pos);
    if (job && this.ownCities().some(function (c) {
      return map.distance(c.pos, unit.pos) <= 2;
    })) {
      g.giveOrders(this.id, unit.id, job.orders);
      return false;
    }
    var best = null, bs = 0;
    this.ownCities().forEach(function (city) {
      CITY_RADIUS.forEach(function (o) {
        var pos = map.wrap(city.pos, o[0], o[1]);
        if (pos < 0) return;
        var busy = g.units.some(function (u) {
          return u.id !== unit.id && u.pos === pos &&
                 UNIT[u.type].settler && u.orders !== 'None';
        });
        if (busy) return;
        var j = self.terrainJob(pos);
        if (!j) return;
        var turns = self.turnsAway(unit, paths, pos);
        if (turns === UNREACHABLE) return;
        var s = 3 * j.value - turns;
        if (best === null || s > bs) { best = pos; bs = s; }
      });
    });
    if (best !== null && best !== unit.pos) {
      var next = this.firstStep(paths, best);
      if (next !== null) return this.move(unit, next);
    }
    g.skipUnit(this.id, unit.id);
    return false;
  };

  /*** Military ***/

  /* Picks the units that stay in each city: unit id -> city position */
  A.assignGarrisons = function () {
    var assigned = {}, map = this.game.map, self = this;
    var land = this.ownUnits().filter(function (u) {
      return isMilitary(u) && !UNIT[u.type].sea;
    });
    var deficits = [];
    this.ownCities().forEach(function (city) {
      var wanted = self.wantedDefenders(city);
      var here = land.filter(function (u) { return u.pos === city.pos; })
        .sort(function (a, b) {
          return (2 * UNIT[b.type].defense + (b.veteran ? 1 : 0)) -
                 (2 * UNIT[a.type].defense + (a.veteran ? 1 : 0));
        });
      here.slice(0, wanted).forEach(function (u) { assigned[u.id] = city.pos; });
      if (here.length < wanted)
        deficits.push([city.pos, wanted - here.length]);
    });
    /* Fill the gaps with the nearest defensive units */
    deficits.forEach(function (d) {
      for (var k = 0; k < d[1]; k++) {
        var best = null, bs = 0;
        land.forEach(function (u) {
          if (u.id in assigned) return;
          var info = UNIT[u.type];
          var s = 2 * map.distance(u.pos, d[0]) -
                  (info.defense >= info.attack ? 6 : 0);
          if (best === null || s < bs) { best = u; bs = s; }
        });
        if (best) assigned[best.id] = d[0];
      }
    });
    return assigned;
  };

  A.moveMilitary = function (garrisons) {
    var self = this;
    var ids = this.ownUnits().filter(function (u) {
      return isMilitary(u) && !UNIT[u.type].sea;
    }).map(function (u) { return u.id; });
    ids.forEach(function (id) {
      for (var k = 0; k < MAX_STEPS; k++) {
        var u = self.game.unitById(id);
        if (!u || u.moves === 0) break;
        var more = id in garrisons ? self.garrisonStep(u, garrisons[id])
                                   : self.attackerStep(u);
        if (!more) break;
      }
    });
  };

  A.fortify = function (unit) {
    if (unit.orders !== 'Fortified')
      this.game.giveOrders(this.id, unit.id, 'Fortified');
    return false;
  };

  A.garrisonStep = function (unit, cityPos) {
    /* Defenders still strike at weak neighbours */
    if (this.attackAdjacentIfSafe(unit)) return true;
    if (unit.pos === cityPos) return this.fortify(unit);
    if (!this.stepTowards(unit, cityPos)) return this.fortify(unit);
    return true;
  };

  /* Garrisons only attack when they are sure and the city stays safe */
  A.attackAdjacentIfSafe = function (unit) {
    var city = this.cityAt(unit.pos);
    if (city && this.garrisonSize(city) <= 1) return false;
    var nb = this.game.map.neighbors(unit.pos);
    for (var k = 0; k < nb.length; k++)
      if (this.enemyUnitsAt(nb[k]).length > 0 &&
          this.attackOdds(unit, nb[k]).p >= 0.85)
        return this.move(unit, nb[k]);
    return false;
  };

  A.attackerStep = function (unit) {
    if (this.attackAdjacent(unit)) return true;
    var paths = this.paths(unit), self = this, map = this.game.map;

    /* Badly hurt: go home to heal */
    if (unit.hp < MAX_HP / 2) {
      var here = this.cityAt(unit.pos);
      if (here && here.owner === this.id) return this.fortify(unit);
      var home = this.nearestOwnCity(paths);
      if (home !== null) return this.stepTowards(unit, home);
    }

    /* Targets: enemy cities and units we can see */
    var best = null, bs = 0;
    var consider = function (pos, value) {
      var turns = self.turnsAway(unit, paths, pos);
      if (turns === UNREACHABLE || turns > 25) return;
      var s = value - 3 * turns;
      if (best === null || s > bs) { best = pos; bs = s; }
    };
    this.cities.forEach(function (c) {
      if (c.owner === self.id) return;
      consider(c.pos, 60 + 5 * c.size - 10 * self.enemyUnitsAt(c.pos).length);
    });
    this.enemies.forEach(function (e) {
      if (self.cityAt(e.pos) || self.terrainType(e.pos) === 'Ocean') return;
      if (self.attackOdds(unit, e.pos).p < 0.5) return;
      consider(e.pos, 30 + UNIT[e.type].cost / 2);
    });

    if (best !== null) {
      var next = this.firstStep(paths, best);
      if (next !== null) {
        /* Do not walk into a fight we would lose alone: wait for help,
         * then strike together. Damage lasts, so each attack weakens the
         * defenders for the next one. */
        var defenders = this.enemyUnitsAt(best).length;
        if (next === best && defenders > 0 &&
            !this.worthAttacking(unit, best)) {
          var friends = this.ownUnits().filter(function (u) {
            return UNIT[u.type].attack > 0 && !UNIT[u.type].sea &&
                   map.distance(u.pos, best) <= 1;
          }).length;
          if (friends < 2 * defenders + 1 ||
              this.attackOdds(unit, best).p < 0.1)
            return this.fortify(unit);
        }
        return this.move(unit, next);
      }
    }

    /* Nothing to fight: explore, or else guard a city */
    var target = this.explorationTarget(paths);
    if (target !== null) {
      var step = this.firstStep(paths, target);
      return step !== null && this.move(unit, step);
    }
    var city = this.nearestOwnCity(paths);
    if (city !== null && city !== unit.pos) return this.stepTowards(unit, city);
    return this.fortify(unit);
  };

  A.nearestOwnCity = function (paths) {
    var best = null;
    this.ownCities().forEach(function (c) {
      var d = paths.dist[c.pos];
      if (d !== UNREACHABLE && (best === null || d < paths.dist[best]))
        best = c.pos;
    });
    return best;
  };

  A.moveShips = function () {
    var self = this;
    var ids = this.ownUnits().filter(function (u) {
      return UNIT[u.type].sea;
    }).map(function (u) { return u.id; });
    for (var id in this.ferryTargets)
      if (ids.indexOf(+id) < 0) delete this.ferryTargets[id];
    ids.forEach(function (id) {
      var info = UNIT[self.game.unitById(id).type];
      if (info.carriesAir) return self.moveCarrier(id);
      if (isFerry(info)) return self.moveFerry(id);
      for (var k = 0; k < MAX_STEPS; k++) {
        var u = self.game.unitById(id);
        if (!u || u.moves === 0) break;
        if (self.attackAdjacent(u)) continue;
        var paths = self.paths(u);
        var t = self.seaTarget(u, paths);
        if (t === null) t = self.explorationTarget(paths);
        if (t === null) t = self.nearestOwnCity(paths);
        var moved = false;
        if (t !== null && t !== u.pos) {
          var next = self.firstStep(paths, t);
          moved = next !== null && self.move(u, next);
        }
        if (!moved) {
          self.game.skipUnit(self.id, id);
          break;
        }
      }
    });
  };

  /*** Caravans, Diplomats, aircraft and warships: what to build ***/

  A.foreignCities = function () {
    var self = this;
    return this.cities.filter(function (c) { return c.owner !== self.id; });
  };

  /* Units of a type we have, and are making in cities other than `city` */
  A.countUnits = function (types, city) {
    return this.ownUnits().filter(function (u) {
      return types.indexOf(u.type) >= 0;
    }).length + this.ownCities().filter(function (c) {
      return c !== city && c.production.kind === 'unit' &&
             types.indexOf(c.production.id) >= 0;
    }).length;
  };

  /* Foreign cities reached by land from a city */
  A.sameIsland = function (city) {
    var land = this.land;
    return this.foreignCities().filter(function (c) {
      return land[city.pos] >= 0 && land[c.pos] === land[city.pos];
    });
  };

  A.robbed = function (city) {
    return this.spied[city.id] > this.game.turn || !!city.stolenBy && city.stolenBy.indexOf(this.id) >= 0;
  };

  /* Enemy cities no aircraft reaches from our cities */
  A.distantCities = function () {
    var map = this.game.map, own = this.ownCities();
    return this.foreignCities().filter(function (c) {
      return !own.some(function (o) {
        return map.distance(o.pos, c.pos) <= AI_AIR_RANGE.Bomber;
      });
    });
  };

  A.specialUnit = function (city, empire) {
    var self = this, game = this.game, map = game.map, civ = this.civ();
    var surplus = city.report.shieldSurplus, n = empire.cities;
    var unit = function (type) { return P('unit', type); };
    var can = function (type) { return canBuild(game, civ, city, unit(type)); };
    var count = function (types) { return self.countUnits(types, city); };
    if (surplus < 2) return null;

    /* Help for a wonder on the same island, or trade */
    if (can('Caravan')) {
      var caravans = count(['Caravan']);
      var wonderCity = empire.wonderCity === null ||
                       empire.wonderCity === city.id ? null :
                       game.cityById(empire.wonderCity);
      if (wonderCity && wonderCity.production.kind === 'wonder' &&
          this.land[wonderCity.pos] === this.land[city.pos] && caravans < 3 &&
          prodCost(wonderCity.production) - wonderCity.shieldsStored >
            CARAVAN_SHIELDS * (caravans + 1)) return unit('Caravan');
    }
    if (can('Diplomat') && count(['Diplomat']) < 1 &&
        this.sameIsland(city).some(function (c) { return !self.robbed(c); }))
      return unit('Diplomat');

    /* The bomb, for cities worth it */
    if (surplus >= 4 && can('Nuclear') && count(['Nuclear']) < 2 &&
        this.foreignCities().some(function (c) {
          return map.distance(c.pos, city.pos) <= UNIT.Nuclear.moves &&
                 self.nuclearValue(c) >= AI_NUKE_VALUE;
        })) return unit('Nuclear');

    /* Aircraft: against enemies in range of the city, or for a Carrier */
    var distant = can('Carrier') ? this.distantCities() : [];
    var reach = function (type) {
      return distant.length > 0 || self.enemies.some(function (e) {
        return map.distance(e.pos, city.pos) <= AI_AIR_RANGE[type];
      });
    };
    if (surplus >= 4 && can('Bomber') && reach('Bomber') &&
        count(['Bomber']) < 2 + Math.floor(n / 4)) return unit('Bomber');
    if (surplus >= 3 && can('Fighter') && reach('Fighter') &&
        count(['Fighter']) < 1 + Math.floor(n / 6)) return unit('Fighter');
    if (surplus >= 5 && distant.length > 0 && count(['Carrier']) < 1 &&
        this.countUnits(['Bomber', 'Fighter'], null) >= 2)
      return unit('Carrier');

    /* Warships, once there is somebody at sea. Submarines are the cheapest
     * for their strength */
    var ships = ['Submarine', 'Battleship', 'Cruiser', 'Ironclad'];
    if (city.coastal && surplus >= 3 && count(ships) < 1 + Math.floor(n / 6) &&
        this.enemies.some(function (e) { return game.atSea(e.pos); }))
      for (var k = 0; k < ships.length; k++)
        if (can(ships[k])) return unit(ships[k]);

    /* Trade, when there are troops enough */
    if (can('Caravan') && empire.attackers >= n / 2 &&
        count(['Caravan']) < 1 && this.sameIsland(city).length > 0)
      return unit('Caravan');
    return null;
  };

  /*** Caravans and Diplomats ***/

  A.moveAgents = function () {
    var self = this;
    this.ownUnits().filter(function (u) {
      return UNIT[u.type].trader || UNIT[u.type].diplomat;
    }).forEach(function (unit) {
      for (var k = 0; k < MAX_STEPS; k++) {
        var u = self.game.unitById(unit.id);
        if (!u || u.moves === 0 || !self.agentStep(u)) break;
      }
    });
  };

  /* One step; false when it is done for the turn */
  A.agentStep = function (unit) {
    var trader = UNIT[unit.type].trader, self = this, game = this.game;
    var paths = this.paths(unit), best = null, bs = 0;
    var consider = function (city, value) {
      var turns = city.pos === unit.pos ? 0 :
                  self.turnsAway(unit, paths, city.pos);
      if (turns === UNREACHABLE) return;
      if (best === null || value - 3 * turns > bs) {
        best = city;
        bs = value - 3 * turns;
      }
    };
    if (trader)
      this.ownCities().forEach(function (c) {
        if (c.production.kind === 'wonder' &&
            c.shieldsStored < prodCost(c.production)) consider(c, 200);
      });
    this.foreignCities().forEach(function (c) {
      /* The farther from home, the better the trade */
      if (!trader) {
        if (!self.robbed(c)) consider(c, 100);
      } else if (unit.home !== null && game.ownCity(self.id, unit.home))
        consider(c, 20 + 4 * game.map.distance(
          game.cityById(unit.home).pos, c.pos));
    });
    if (best && best.pos === unit.pos)
      return this.act(game.helpWonder(this.id, unit.id)) && false;
    if (best) {
      var near = game.map.distance(unit.pos, best.pos) <= 1;
      var moved = this.stepTowards(unit, best.pos);
      /* It did its work there, whatever it found */
      if (moved && near && !trader) this.spied[best.id] = game.turn + 50;
      return moved;
    }
    /* Nothing to do yet: wait in a city */
    var home = this.nearestOwnCity(paths);
    if (home !== null && home !== unit.pos) return this.stepTowards(unit, home);
    return this.fortify(unit);
  };

  /*** Aircraft ***/

  /* In a city or on a Carrier */
  A.based = function (u) {
    return !!this.game.cityAt(u.pos) ||
           (u.ship !== null && !!this.game.unitById(u.ship));
  };

  A.aircraft = function () {
    return this.ownUnits().filter(function (u) { return UNIT[u.type].air; });
  };

  A.moveAircraft = function () {
    var self = this;
    this.aircraft().forEach(function (u) { self.flyAircraft(u.id); });
  };

  A.flyAircraft = function (id) {
    var g = this.game, u = g.unitById(id);
    if (!u) return;
    /* Bombers come back the turn after their attack */
    if (!this.based(u)) {
      this.flyHome(u);
      if (!this.based(u)) return;
    }
    if (UNIT[u.type].nuclear) {
      if (!this.launchNuclear(u)) this.rebase(u);
      return;
    }
    for (var k = 0; k < 4; k++) {
      u = g.unitById(id);
      if (!u || !this.based(u) || u.moves < MOVE_FRAC) return;
      var paths = this.paths(u), target = this.airTarget(u, paths);
      if (target === null) {
        this.rebase(u);
        return;
      }
      this.fly(u, paths, target);
      u = g.unitById(id);
      /* A Fighter has to be back on the same turn */
      if (u && u.moves > 0) this.flyHome(u);
    }
  };

  /* Follows a path to its end; attacks if there is an enemy there */
  A.fly = function (unit, paths, to) {
    if (paths.dist[to] === UNREACHABLE) return;
    var way = [];
    for (var i = to; i >= 0 && i !== paths.start; i = paths.prev[i])
      way.unshift(i);
    for (var k = 0; k < way.length; k++) {
      if (!this.game.unitById(unit.id) || unit.moves === 0 ||
          !this.move(unit, way[k])) return;
    }
  };

  /* To the nearest city, or Carrier with room */
  A.flyHome = function (unit) {
    var g = this.game, self = this, paths = this.paths(unit), best = null;
    if (this.based(unit)) return;
    this.ownCities().map(function (c) { return c.pos; }).concat(
      this.ownUnits().filter(function (s) {
        return UNIT[s.type].carriesAir && g.freeSpace(s) > 0;
      }).map(function (s) { return s.pos; })
    ).forEach(function (pos) {
      if (best === null || paths.dist[pos] < paths.dist[best]) best = pos;
    });
    if (best !== null) self.fly(unit, paths, best);
  };

  /* The best enemy to attack from its base and come back in time */
  A.airTarget = function (unit, paths) {
    var self = this, best = null, bs = 0, info = UNIT[unit.type];
    var moves = Math.floor(unit.moves / MOVE_FRAC);
    Object.keys(this.enemyAt).forEach(function (key) {
      var pos = +key, d = paths.dist[pos];
      if (d === UNREACHABLE) return;
      d /= MOVE_FRAC;
      /* There, the attack, and (Fighters) back */
      if ((info.range > 1 ? d : 2 * d - 1) > moves) return;
      if (!self.worthAttacking(unit, pos)) return;
      var o = self.attackOdds(unit, pos);
      var s = o.p * (o.value + (self.cityAt(pos) ? 30 : 0));
      if (s > bs) { best = pos; bs = s; }
    });
    return best;
  };

  /* With nothing to attack: to the port of a Carrier that waits for
   * aircraft, or to the city closest to the enemy */
  A.rebase = function (unit) {
    var g = this.game, map = g.map, self = this;
    if (unit.ship !== null || !this.cityAt(unit.pos)) return;
    var carrier = UNIT[unit.type].nuclear ? null :
      this.ownUnits().filter(function (s) {
        return UNIT[s.type].carriesAir && g.cityAt(s.pos);
      })[0];
    var goals = carrier && this.distantCities().length > 0 ? [carrier.pos] :
      this.foreignCities().map(function (c) { return c.pos; });
    if (goals.length === 0) return;
    var far = function (pos) {
      return Math.min.apply(null, goals.map(function (q) {
        return map.distance(pos, q);
      }));
    };
    var paths = this.paths(unit), best = null, bs = far(unit.pos);
    this.ownCities().forEach(function (c) {
      if (paths.dist[c.pos] > unit.moves || c.pos === unit.pos) return;
      /* Not where nobody defends it */
      if (self.garrisonSize(c) === 0) return;
      var s = far(c.pos);
      if (s < bs) { best = c.pos; bs = s; }
    });
    if (best !== null) this.fly(unit, paths, best);
  };

  /* What a nuclear attack on a city would destroy; 0 if it would hurt us */
  A.nuclearValue = function (city) {
    var map = this.game.map, near = function (x) {
      return map.distance(x.pos, city.pos) <= 1;
    };
    if (this.shielded[city.id] || this.ownCities().some(near)) return 0;
    var v = 15 * city.size;
    this.enemies.filter(near).forEach(function (u) { v += UNIT[u.type].cost; });
    this.ownUnits().filter(near).forEach(function (u) {
      v -= 2 * UNIT[u.type].cost;
    });
    return Math.max(v, 0);
  };

  A.launchNuclear = function (unit) {
    var paths = this.paths(unit), self = this, best = null, bs = 0;
    this.foreignCities().forEach(function (c) {
      if (paths.dist[c.pos] > unit.moves) return;
      var v = self.nuclearValue(c);
      if (v >= AI_NUKE_VALUE && v > bs) { best = c; bs = v; }
    });
    if (!best) return false;
    var size = best.size;
    this.fly(unit, paths, best.pos);
    /* An SDI Defense stopped it: no more on this city */
    if (size > 1 && best.size === size && !this.game.unitById(unit.id))
      this.shielded[best.id] = true;
    return true;
  };

  /*** Warships and Carriers ***/

  /* Where a warship goes to attack: an enemy ship, or the sea next to an
   * enemy city */
  A.seaTarget = function (unit, paths) {
    var self = this, map = this.game.map, best = null, bs = 0;
    var consider = function (pos, value) {
      var turns = self.turnsAway(unit, paths, pos);
      if (turns > 10) return;
      if (best === null || value - 3 * turns > bs) {
        best = pos;
        bs = value - 3 * turns;
      }
    };
    Object.keys(this.enemyAt).forEach(function (key) {
      var pos = +key;
      if (!self.worthAttacking(unit, pos)) return;
      if (self.game.atSea(pos)) consider(pos, 40);
      else map.neighbors(pos).forEach(function (j) {
        if (j !== unit.pos && map.tiles[j].type === 'Ocean' &&
            self.enemyUnitsAt(j).length === 0) consider(j, 20);
      });
    });
    return best;
  };

  /* A Carrier waits in port for two aircraft, stays where they can strike a
   * distant enemy, and goes back when it has none left */
  A.moveCarrier = function (id) {
    var g = this.game, map = g.map, self = this;
    /* Not while some of its aircraft may be on their way back */
    var waiting = this.aircraft().some(function (u) { return !self.based(u); });
    for (var k = 0; k < MAX_STEPS && !waiting; k++) {
      var ship = g.unitById(id);
      if (!ship || ship.moves === 0) return;
      var paths = this.paths(ship), port = !!g.cityAt(ship.pos);
      var planes = port ? g.unitsAt(ship.pos).filter(function (u) {
        return UNIT[u.type].air && !UNIT[u.type].nuclear;
      }) : g.cargo(ship);
      var goal = planes.length >= (port ? 2 : 1) ? this.strikePoint(paths)
                                                 : null;
      if (goal === null) goal = this.nearestOwnCity(paths);
      if (goal === null || goal === ship.pos) break;
      if (port)
        planes.slice(0, UNIT[ship.type].capacity).forEach(function (u) {
          g.giveOrders(self.id, u.id, 'Sentry');
        });
      var next = this.firstStep(paths, goal);
      if (next === null || !this.move(ship, next)) break;
    }
    if (g.unitById(id)) g.skipUnit(this.id, id);
  };

  /* The nearest sea from where Fighters reach a distant enemy city */
  A.strikePoint = function (paths) {
    var map = this.game.map, best = null, r = AI_AIR_RANGE.Fighter - 1;
    this.distantCities().forEach(function (c) {
      for (var dy = -r; dy <= r; dy++)
        for (var dx = -r; dx <= r; dx++) {
          /* Not next to the city */
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 3) continue;
          var j = map.wrap(c.pos, dx, dy);
          if (j < 0 || paths.dist[j] === UNREACHABLE ||
              map.tiles[j].type !== 'Ocean') continue;
          if (best === null || paths.dist[j] < paths.dist[best]) best = j;
        }
    });
    return best;
  };

  /*** Colonies overseas ***/

  /* Known land split into islands: a label per tile, -1 for sea or the
   * unknown */
  A.labelLand = function () {
    var map = this.game.map, n = map.tiles.length, self = this;
    var label = new Int32Array(n).fill(-1), next = 0;
    for (var i = 0; i < n; i++) {
      if (label[i] >= 0 || !this.knownLand(i)) continue;
      label[i] = next;
      var stack = [i];
      while (stack.length > 0) {
        map.neighborhood(stack.pop()).forEach(function (j) {
          if (label[j] < 0 && self.knownLand(j)) {
            label[j] = next;
            stack.push(j);
          }
        });
      }
      next++;
    }
    this.land = label;
  };

  /* Whether there is still a site for a city on our islands, and the best
   * known site on an island where we have none */
  A.planColonies = function () {
    var home = {}, self = this, turn = this.game.turn, map = this.game.map;
    var cities = this.ownCities();
    /* A big empire wants no more cities (see wantsSettlers) */
    if (cities.length >= AI_MAX_CITIES) {
      this.homeRoom = true;
      this.overseas = null;
      this.wantFerry = this.wantExplorer = false;
      if (!this.land) this.labelLand();
      return;
    }
    /* The survey is slow on big maps: every few turns, unless plans fail */
    if (this.colonyTurn !== undefined && turn - this.colonyTurn < 3 &&
        (this.overseas === null || !(this.badSites[this.overseas] > turn)))
      return;
    this.colonyTurn = turn;
    this.labelLand();
    cities.forEach(function (c) { home[self.land[c.pos]] = true; });
    this.homeRoom = false;
    this.overseas = null;
    var bs = 45;
    for (var p = 0; p < this.land.length; p++) {
      var l = this.land[p];
      if (l < 0) continue;
      if (home[l] && this.homeRoom) continue;
      if (!home[l] && (this.badSites[p] > turn ||
                       this.enemyUnitsAt(p).length > 0)) continue;
      var v = this.siteValue(p);
      if (v === null) continue;
      /* Room at home: what settlers would walk to */
      if (home[l]) {
        if (v > 45 && cities.some(function (c) {
              return self.land[c.pos] === l && map.distance(c.pos, p) <= 10;
            })) this.homeRoom = true;
      }
      else if (v > bs) { this.overseas = p; bs = v; }
    }
    this.wantFerry = cities.length > 0 && !this.homeRoom &&
                     this.overseas !== null;
    /* No room and no known island to settle: a ship should look for one */
    this.wantExplorer = cities.length >= 3 && !this.homeRoom &&
                        this.overseas === null;
  };

  A.carriers = function () {
    return this.ownUnits().filter(function (u) {
      return isFerry(UNIT[u.type]);
    });
  };

  A.bestCarrier = function (city) {
    for (var k = 0; k < AI_CARRIERS.length; k++)
      if (canBuild(this.game, this.civ(), city, P('unit', AI_CARRIERS[k])))
        return P('unit', AI_CARRIERS[k]);
    return null;
  };

  /* A settler with nothing to do at home waits for a ship in a port of its
   * island: where a ship is, or the nearest. True if it has orders. */
  A.goToPort = function (unit, paths) {
    if (!this.wantFerry) return false;
    var g = this.game, self = this, ships = this.carriers();
    var building = this.ownCities().some(function (c) {
      return c.production.kind === 'unit' && isFerry(UNIT[c.production.id]);
    });
    if (ships.length === 0 && !building) return false;
    var best = null, bs = 0;
    this.ownCities().forEach(function (c) {
      if (!c.coastal || paths.dist[c.pos] === UNREACHABLE) return;
      var waiting = g.unitsAt(c.pos).filter(function (u) {
        return u.owner === self.id && UNIT[u.type].settler &&
               u.orders === 'Sentry';
      }).length;
      var room = ships.some(function (s) { return s.pos === c.pos; }) ? 8 : 2;
      if (waiting >= room) return;
      var score = paths.dist[c.pos] -
                  (ships.some(function (s) { return s.pos === c.pos; }) ? 30 : 0);
      if (best === null || score < bs) { best = c; bs = score; }
    });
    if (!best) return false;
    if (best.pos === unit.pos) {
      g.giveOrders(this.id, unit.id, 'Sentry');
      return true;
    }
    var next = this.firstStep(paths, best.pos);
    if (next === null) return false;
    this.move(unit, next);
    return true;
  };

  /* The ocean tile nearest a site, next to its island, that a ship reaches */
  A.landingFor = function (site, paths) {
    var map = this.game.map, best = null, bs = 0, label = this.land[site];
    for (var dy = -3; dy <= 3; dy++)
      for (var dx = -3; dx <= 3; dx++) {
        var j = map.wrap(site, dx, dy);
        if (j < 0 || paths.dist[j] === UNREACHABLE ||
            map.tiles[j].type !== 'Ocean' || this.cityAt(j)) continue;
        var self = this;
        if (!map.neighborhood(j).some(function (c) {
          return self.land[c] === label;
        })) continue;
        var score = map.distance(j, site) * 1000 + paths.dist[j];
        if (best === null || score < bs) { best = j; bs = score; }
      }
    return best;
  };

  /* A ship carrying settlers: waits in port for them, sails to the island
   * of the chosen site and wakes them at its coast, then comes back */
  A.moveFerry = function (id) {
    var g = this.game, self = this, turn = g.turn;
    for (var k = 0; k < MAX_STEPS; k++) {
      var ship = g.unitById(id);
      if (!ship || ship.moves === 0) return;
      var cargo = g.cargo(ship), target = this.ferryTargets[id];
      var paths = this.paths(ship);
      if (g.cityAt(ship.pos) && !target) {
        var waiting = g.unitsAt(ship.pos).filter(function (u) {
          return u.owner === self.id && UNIT[u.type].settler &&
                 u.orders === 'Sentry';
        });
        var wait = this.ferryWait[id] || 0;
        var full = waiting.length >= Math.min(2, UNIT[ship.type].capacity);
        if (waiting.length === 0 || (!full && wait < FERRY_WAIT_TURNS) ||
            this.overseas === null) {
          if (waiting.length > 0) this.ferryWait[id] = wait + 1;
          else if (this.wantFerry ? this.parkShip(ship, paths)
                                  : this.exploreOrPark(ship, paths)) continue;
          else return;
          g.skipUnit(this.id, id);
          return;
        }
        var landing = this.landingFor(this.overseas, paths);
        if (landing === null) {
          this.badSites[this.overseas] = turn + 30;
          g.skipUnit(this.id, id);
          return;
        }
        target = this.ferryTargets[id] = {site: this.overseas, landing: landing};
        this.ferryWait[id] = 0;
      }
      /* (In port the sentried settlers board as the ship sails) */
      if (cargo.length === 0 && !(target && g.cityAt(ship.pos))) {
        /* Empty: back to a port, or exploring while there is nobody to
         * carry */
        delete this.ferryTargets[id];
        if (this.wantFerry ? this.parkShip(ship, paths)
                           : this.exploreOrPark(ship, paths)) continue;
        return;
      }
      if (!target || this.land[target.site] < 0) {
        /* Lost track of the plan (a reload): any site overseas will do */
        var landing2 = this.overseas !== null ?
                       this.landingFor(this.overseas, paths) : null;
        if (landing2 === null) {
          if (this.parkShip(ship, paths)) continue;
          return;
        }
        target = this.ferryTargets[id] = {site: this.overseas, landing: landing2};
      }
      var island = this.land[target.site];
      var ashore = g.map.neighborhood(ship.pos).some(function (c) {
        return self.land[c] === island && self.enemyUnitsAt(c).length === 0;
      });
      if (ashore) {
        /* At the coast: the settlers go ashore; if they cannot, try
         * another island after a while */
        cargo.forEach(function (u) {
          if (u.orders === 'Sentry') u.orders = 'None';
        });
        this.ferryWait[id] = (this.ferryWait[id] || 0) + 1;
        if (this.ferryWait[id] > FERRY_WAIT_TURNS) {
          this.badSites[target.site] = turn + 30;
          delete this.ferryTargets[id];
          this.ferryWait[id] = 0;
        }
        g.skipUnit(this.id, id);
        return;
      }
      var next = this.firstStep(paths, target.landing);
      if (next === null || !this.move(ship, next)) {
        this.badSites[target.site] = turn + 30;
        delete this.ferryTargets[id];
        g.skipUnit(this.id, id);
        return;
      }
    }
  };

  /* Both move the ship one step; true if it moved */
  A.exploreOrPark = function (ship, paths) {
    var t = this.explorationTarget(paths);
    if (t === null || t === ship.pos) return this.parkShip(ship, paths);
    var next = this.firstStep(paths, t);
    if (next !== null && this.move(ship, next)) return true;
    return this.parkShip(ship, paths);
  };

  /* An idle ship goes to the port where settlers wait, or the nearest */
  A.parkShip = function (ship, paths) {
    var g = this.game, self = this, best = null, bs = 0;
    this.ownCities().forEach(function (c) {
      var d = paths.dist[c.pos];
      if (d === UNREACHABLE) return;
      var waiting = g.unitsAt(c.pos).some(function (u) {
        return u.owner === self.id && UNIT[u.type].settler &&
               u.orders === 'Sentry';
      });
      var score = d - (waiting ? 1000 : 0);
      if (best === null || score < bs) { best = c.pos; bs = score; }
    });
    if (best === null || best === ship.pos) {
      g.skipUnit(this.id, ship.id);
      return false;
    }
    var next = this.firstStep(paths, best);
    if (next !== null && this.move(ship, next)) return true;
    g.skipUnit(this.id, ship.id);
    return false;
  };

  /*** Summary of the empire, used to balance production ***/

  A.empire = function () {
    var self = this, map = this.game.map, civ = this.civ();
    var cities = this.ownCities(), units = this.ownUnits();
    var garrisons = this.assignGarrisons();
    var settlersP = P('unit', 'Settlers');
    var wonderCity = cities.filter(function (c) {
      return c.production.kind === 'wonder';
    })[0];
    /* Expansion stops when no free land is known around */
    var room = false;
    var known = civ.known;
    for (var p = 0; p < map.tiles.length && !room; p++) {
      if (!known[p] || map.tiles[p].type === 'Ocean') continue;
      var near = cities.some(function (c) {
        var d = map.distance(c.pos, p);
        return d >= 4 && d <= 10;
      });
      if (!near) continue;
      var v = this.siteValue(p);
      if (v !== null && v > 45) room = true;
    }
    var e = {
      cities: cities.length,
      settlers: units.filter(function (u) {
        return UNIT[u.type].settler;
      }).length,
      settlersInProduction: cities.filter(function (c) {
        return prodEq(c.production, settlersP);
      }).length,
      attackers: units.filter(function (u) {
        return isMilitary(u) && !(u.id in garrisons) && !UNIT[u.type].sea;
      }).length,
      atWar: this.atWar(),
      wonderCity: wonderCity ? wonderCity.id : null,
      roomToExpand: room || (cities.length < 3 && this.game.turn < 40) ||
                    (this.wantFerry && this.carriers().length > 0),
      turn: this.game.turn,
      spaceCities: this.spaceCities(cities)
    };
    e.wantsSettlers = function () {
      var target = Math.min(4 + Math.floor(e.turn / 15), AI_MAX_CITIES);
      return e.roomToExpand && e.cities + e.settlers < target &&
             e.settlers < 3;
    };
    return e;
  };

  /* Once the space race is open, the most productive half of the cities
   * works on it until the planned ship is complete */
  A.spaceCities = function (cities) {
    var civ = this.civ(), game = this.game, ship = civ.spaceship;
    var built = wonderBuilt(game, 'ApolloProgram');
    var apollo = hasTech(civ, 'SpaceFlight') && !built;
    var parts = built && ship.launched === null && !this.shipComplete();
    if (!apollo && !parts) return [];
    var n = apollo ? 1 : Math.floor((cities.length + 1) / 2);
    /* Cities already at work on it stay, so no shields are lost */
    var chosen = cities.filter(function (c) {
      return (apollo && prodEq(c.production, P('wonder', 'ApolloProgram'))) ||
             (parts && c.production.kind === 'part');
    }).map(function (c) { return c.id; });
    cities.filter(function (c) {
      return c.report.shieldSurplus >= 3 && chosen.indexOf(c.id) < 0;
    }).sort(function (a, b) {
      return b.report.shieldSurplus - a.report.shieldSurplus;
    }).forEach(function (c) {
      if (chosen.length < n) chosen.push(c.id);
    });
    return chosen;
  };
})();

/* Binary heap of integers keyed by integer priorities */
function MinHeap() { this.keys = []; this.vals = []; }

MinHeap.prototype.size = function () { return this.keys.length; };

MinHeap.prototype.topKey = function () { return this.keys[0]; };

MinHeap.prototype.push = function (key, val) {
  var k = this.keys, v = this.vals, i = k.length;
  k.push(key);
  v.push(val);
  while (i > 0) {
    var parent = (i - 1) >> 1;
    if (k[parent] <= key) break;
    k[i] = k[parent];
    v[i] = v[parent];
    i = parent;
  }
  k[i] = key;
  v[i] = val;
};

MinHeap.prototype.pop = function () {
  var k = this.keys, v = this.vals, top = v[0];
  var lastK = k.pop(), lastV = v.pop(), n = k.length;
  if (n === 0) return top;
  var i = 0;
  for (;;) {
    var l = 2 * i + 1, r = l + 1, m = i, mk = lastK;
    if (l < n && k[l] < mk) { m = l; mk = k[l]; }
    if (r < n && k[r] < mk) { m = r; mk = k[r]; }
    if (m === i) break;
    k[i] = k[m];
    v[i] = v[m];
    i = m;
  }
  k[i] = lastK;
  v[i] = lastV;
  return top;
};
