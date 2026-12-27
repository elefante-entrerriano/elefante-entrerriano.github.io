/* The game: world state, turns and every action a player can take.
 *
 * Actions return null on success, or a string explaining why they could
 * not be performed. Messages for a player go to civ.messages. */

var CITY_VISIBILITY = 3;

function Game(nplayers, width, height, setup) {
  /* setup: [{tribe, leader, human}] */
  this.map = GameMap.generate(width, height);
  this.units = [];
  this.nextUnitId = 0;
  this.cities = [];              /* A city's id is its index */
  this.worldWonders = [];        /* [{wonder, owner, city}] */
  this.turn = 0;
  this.current = -1;             /* Player whose turn it is */
  this.winner = null;
  this.victory = null;           /* How the game was won */
  this.battles = 0;
  this.captures = 0;
  this.history = [];             /* How each turn began, see measureCivs */
  this.listeners = [];           /* Callbacks for animations: f(event) */
  this.civs = [];
  for (var i = 0; i < nplayers; i++) {
    var s = setup[i];
    this.civs.push({
      id: i, tribe: s.tribe, leader: s.leader, human: !!s.human,
      alive: true, gold: 50, taxRate: 4, luxRate: 0, techs: [],
      government: 'Despotism',
      met: [],                   /* Civilizations whose units we have seen */
      researching: null, scienceStored: 0, capital: null,
      income: 0, sciencePerTurn: 0, maintenance: 0,
      spaceship: newSpaceship(), citiesFounded: 0,
      known: new Uint8Array(width * height), messages: [],
      messageCount: 0
    });
  }
  var starts = this.chooseStartLocations(nplayers);
  for (var p = 0; p < nplayers; p++)
    ['Settlers', 'Settlers', 'Militia'].forEach(function (t) {
      this.createUnit(p, t, starts[p], null, false);
    }, this);
}

/*** Queries ***/

Game.prototype.tribeName = function (p) {
  return TRIBE[this.civs[p].tribe].name;
};

Game.prototype.cityById = function (id) { return this.cities[id] || null; };

Game.prototype.cityAt = function (pos) {
  for (var k = 0; k < this.cities.length; k++)
    if (this.cities[k].pos === pos) return this.cities[k];
  return null;
};

Game.prototype.unitById = function (id) {
  for (var k = 0; k < this.units.length; k++)
    if (this.units[k].id === id) return this.units[k];
  return null;
};

Game.prototype.unitsAt = function (pos) {
  return this.units.filter(function (u) { return u.pos === pos; });
};

Game.prototype.ownCities = function (p) {
  return this.cities.filter(function (c) { return c.owner === p; });
};

Game.prototype.ownUnits = function (p) {
  return this.units.filter(function (u) { return u.owner === p; });
};

Game.prototype.knows = function (p, pos) { return this.civs[p].known[pos]; };

Game.prototype.notify = function (p, text) {
  var civ = this.civs[p];
  civ.messages.push(text);
  civ.messageCount++;
  if (civ.messages.length > 500) civ.messages.shift();
};

Game.prototype.notifyAll = function (text, except) {
  for (var q = 0; q < this.civs.length; q++)
    if (q !== except) this.notify(q, text);
};

Game.prototype.emit = function (event) {
  this.listeners.forEach(function (f) { f(event); });
};

/* Name suggested for the n-th city of a player: the next free one of its
 * own, then of those any civilization may use */
Game.prototype.cityName = function (p, n) {
  var names = TRIBE[this.civs[p].tribe].cities.concat(MORE_CITIES);
  var self = this, k;
  var taken = function (x) {
    return self.cities.some(function (c) { return c.name === x; });
  };
  for (k = n; k < names.length; k++) if (!taken(names[k])) return names[k];
  var base = names[n % names.length];
  for (k = 2; taken(base + ' ' + k);) k++;
  return base + ' ' + k;
};

Game.prototype.nextCityName = function (p) {
  return this.cityName(p, this.civs[p].citiesFounded);
};

Game.prototype.fullMoves = function (unit) {
  var info = UNIT[unit.type];
  var m = info.moves * MOVE_FRAC;
  if (info.sea) {
    if (hasWonder(this, unit.owner, 'Lighthouse')) m += MOVE_FRAC;
    if (hasWonder(this, unit.owner, 'MagellansExpedition')) m += MOVE_FRAC;
  }
  return m;
};

/*** World setup ***/

Game.prototype.landmassSizes = function () {
  var map = this.map, n = map.tiles.length;
  var size = new Int32Array(n), seen = new Uint8Array(n);
  for (var s = 0; s < n; s++) {
    if (seen[s] || map.tiles[s].type === 'Ocean') continue;
    var comp = [s];
    seen[s] = 1;
    for (var k = 0; k < comp.length; k++)
      map.neighbors(comp[k]).forEach(function (j) {
        if (!seen[j] && map.tiles[j].type !== 'Ocean') {
          seen[j] = 1;
          comp.push(j);
        }
      });
    comp.forEach(function (j) { size[j] = comp.length; });
  }
  return size;
};

Game.prototype.chooseStartLocations = function (nplayers) {
  var map = this.map, land = this.landmassSizes();
  var minLand = 80;
  var enough = function (min) {
    var c = 0;
    for (var k = 0; k < land.length; k++) if (land[k] >= min) c++;
    return c >= 9 * nplayers;
  };
  while (minLand > 9 && !enough(minLand)) minLand = Math.floor(minLand / 2);
  var bad = ['Ocean', 'Swamp', 'Desert', 'Tundra', 'Glacier'];
  var candidates = [];
  for (var k = 0; k < map.tiles.length; k++) {
    if (land[k] < minLand) continue;
    if (['Grassland', 'Plains', 'Hills'].indexOf(map.tiles[k].type) < 0)
      continue;
    var ok = map.neighborhood(k).every(function (j) {
      return bad.indexOf(map.tiles[j].type) < 0;
    });
    if (ok) candidates.push(k);
  }
  if (candidates.length < nplayers) {
    candidates = [];
    for (k = 0; k < map.tiles.length; k++)
      if (map.tiles[k].type !== 'Ocean') candidates.push(k);
  }
  var locations = [];
  var dist = function (a) {
    var d = 40;
    locations.forEach(function (b) {
      d = Math.min(d, Math.abs(map.xOf(a) - map.xOf(b)) +
                      Math.abs(map.yOf(a) - map.yOf(b)));
    });
    return d;
  };
  for (var i = 0; i < nplayers; i++) {
    var minDist = 20, attempts = 0;
    for (;;) {
      var j = randInt(0, candidates.length);
      if (dist(candidates[j]) > minDist) {
        locations.push(candidates.splice(j, 1)[0]);
        break;
      }
      attempts++;
      if (attempts % 1000 === 0 && minDist > 2) minDist -= 2;
      if (attempts > 100000) {
        locations.push(candidates.splice(j, 1)[0]);
        break;
      }
    }
  }
  return locations;
};

/*** Helpers ***/

/* Make the surroundings of a position known to a player */
Game.prototype.reveal = function (p, pos, r) {
  var known = this.civs[p].known;
  for (var dx = -r; dx <= r; dx++)
    for (var dy = -r; dy <= r; dy++) {
      if (dx * dx + dy * dy > r * r) continue;
      var c = this.map.wrap(pos, dx, dy);
      if (c >= 0) known[c] = 1;
    }
};

Game.prototype.revealAll = function (p) {
  this.civs[p].known.fill(1);
};

Game.prototype.createUnit = function (p, type, pos, home, veteran) {
  var unit = {id: this.nextUnitId++, owner: p, type: type, pos: pos,
              moves: 0, hp: MAX_HP, veteran: veteran, orders: 'None',
              work: 0, home: home, ship: null};
  unit.moves = this.fullMoves(unit);
  this.units.push(unit);
  this.reveal(p, pos, VISIBILITY);
  return unit;
};

/* Removes a unit; the units a ship carries at sea go down with it */
Game.prototype.removeUnit = function (id) {
  var ship = this.unitById(id);
  var drowned = ship && UNIT[ship.type].sea && this.atSea(ship.pos) ?
                this.cargo(ship) : [];
  this.units = this.units.filter(function (u) {
    if (u.ship === id) u.ship = null;
    return u.id !== id && drowned.indexOf(u) < 0;
  });
  if (drowned.length > 0)
    this.notify(ship.owner, drowned.length === 1 ?
                'A unit on board the ' + UNIT[ship.type].name + ' drowned.' :
                drowned.length + ' units on board the ' + UNIT[ship.type].name +
                ' drowned.');
};

/*** Ships and their cargo ***/

/* At sea: on an ocean tile, which cities never are */
Game.prototype.atSea = function (pos) {
  return this.map.at(pos).type === 'Ocean' && !this.cityAt(pos);
};

/* Whether a land unit is on board a ship out at sea */
Game.prototype.aboard = function (u) {
  return isLand(UNIT[u.type]) && u.ship !== null && u.ship !== undefined &&
         this.atSea(u.pos);
};

/* Civilizations whose units a player sees for the first time: a list of
 * {greet: civilization, pos} */
Game.prototype.newContacts = function (p) {
  var civ = this.civs[p], found = [];
  this.units.forEach(function (u) {
    if (u.owner === p || !civ.known[u.pos] || civ.met.indexOf(u.owner) >= 0)
      return;
    civ.met.push(u.owner);
    found.push({greet: u.owner, pos: u.pos});
  });
  return found;
};

/* The land units a ship carries */
Game.prototype.cargo = function (ship) {
  return this.units.filter(function (u) {
    return u.ship === ship.id && u.pos === ship.pos;
  });
};

Game.prototype.freeSpace = function (ship) {
  return UNIT[ship.type].capacity - this.cargo(ship).length;
};

/* An own ship at a position with room for one more unit of a type */
Game.prototype.shipWithRoom = function (p, pos, type) {
  var best = null;
  this.units.forEach(function (u) {
    if (u.owner === p && u.pos === pos && canCarry(UNIT[u.type], UNIT[type]) &&
        this.freeSpace(u) > 0 && (!best || this.freeSpace(u) > this.freeSpace(best)))
      best = u;
  }, this);
  return best;
};

/* Before a ship sails from a city: units sentried there go on board, as
 * many as fit; others that had come with it stay */
Game.prototype.embark = function (ship) {
  if (!this.cityAt(ship.pos)) return;
  var room = UNIT[ship.type].capacity;
  var here = this.units.filter(function (u) {
    return u.owner === ship.owner && u.pos === ship.pos &&
           canCarry(UNIT[ship.type], UNIT[u.type]);
  });
  /* Those already on this ship first */
  here.sort(function (a, b) {
    return (b.ship === ship.id) - (a.ship === ship.id);
  });
  here.forEach(function (u) {
    var ready = u.orders === 'Sentry' &&
                (u.ship === ship.id || u.ship === null || u.ship === undefined ||
                 !this.unitById(u.ship) || this.unitById(u.ship).pos !== u.pos);
    if (ready && room > 0) {
      u.ship = ship.id;
      room--;
    } else if (u.ship === ship.id) {
      u.ship = null;
    }
  }, this);
};

/* Wakes the units a ship carries, for them to go ashore */
Game.prototype.wakeCargo = function (p, id) {
  var ship = this.ownUnit(p, id);
  if (!ship) return 'no such unit';
  var cargo = this.cargo(ship);
  if (cargo.length === 0) return 'this unit carries nothing';
  cargo.forEach(function (u) {
    if (u.orders === 'Sentry') u.orders = 'None';
  });
  return null;
};

/* Sentried units on land wake up when enemies come close */
Game.prototype.wakeSentries = function (p) {
  var map = this.map, units = this.units;
  units.forEach(function (u) {
    if (u.owner !== p || u.orders !== 'Sentry' || this.atSea(u.pos)) return;
    if (units.some(function (e) {
          return e.owner !== p && map.distance(e.pos, u.pos) <= 1;
        })) u.orders = 'None';
  }, this);
};

/* Recompute every city of a player and the civilization totals */
Game.prototype.refresh = function (p) {
  var civ = this.civs[p];
  var income = 0, science = 0, maintenance = 0;
  this.cities.forEach(function (c) {
    if (c.owner !== p) return;
    computeCity(this, c);
    income += c.report.gold - c.report.maintenance;
    science += c.report.science;
    maintenance += c.report.maintenance;
  }, this);
  civ.income = income;
  civ.sciencePerTurn = science;
  civ.maintenance = maintenance;
};

Game.prototype.declareWinner = function (p, how) {
  if (this.winner !== null) return;
  this.winner = p;
  this.victory = how;
  this.notifyAll(how, -1);
  this.emit({type: 'gameover', winner: p, how: how});
};

Game.prototype.checkElimination = function (q) {
  var civ = this.civs[q];
  if (!civ.alive) return;
  var self = this;
  if (this.cities.some(function (c) { return c.owner === q; }) ||
      this.units.some(function (u) { return u.owner === q; })) return;
  civ.alive = false;
  this.notifyAll('The ' + this.tribeName(q) + ' have been destroyed!', -1);
  var alive = this.civs.filter(function (c) { return c.alive; });
  if (alive.length === 1 && this.civs.length > 1)
    this.declareWinner(alive[0].id, 'The ' + self.tribeName(alive[0].id) +
                       ' have conquered the world!');
};

/*** Turns ***/

/* Moves on to the next living player: their start-of-turn upkeep runs.
 * Returns that player's id, or null if the game is over. */
Game.prototype.nextPlayer = function () {
  for (var k = 0; k < this.civs.length + 1; k++) {
    if (this.winner !== null) return null;
    this.current++;
    if (this.current >= this.civs.length) {
      this.current = 0;
      this.turn++;
      this.history.push(this.measureCivs());
    }
    if (!this.civs[this.current].alive) continue;
    this.upkeep(this.current);
    if (this.winner !== null) return null;
    return this.current;
  }
  return null;
};

/* The strength of every civilization at this moment, for the powergraph:
 * {turn, civs: [{population, techs, army, wonders}, or null if destroyed]} */
Game.prototype.measureCivs = function () {
  var r = {turn: this.turn, civs: this.civs.map(function (c) {
    return !c.alive ? null :
           {population: 0, techs: c.techs.length, army: 0, wonders: 0};
  })};
  this.cities.forEach(function (c) {
    if (r.civs[c.owner]) r.civs[c.owner].population += c.size;
  });
  this.units.forEach(function (u) {
    var info = UNIT[u.type];
    /* A nuclear unit is not worth a whole army */
    if (r.civs[u.owner])
      r.civs[u.owner].army += Math.min(info.attack, 20) + info.defense;
  });
  this.worldWonders.forEach(function (w) {
    var city = this.cityById(w.city), c = r.civs[city ? city.owner : w.owner];
    if (c) c.wonders++;
  }, this);
  return r;
};

/* All of that in a number */
function civPower(r) {
  return 2 * r.population + 3 * r.techs + Math.round(r.army / 2) + 5 * r.wonders;
}

Game.prototype.upkeep = function (p) {
  var civ = this.civs[p];
  var arrival = civ.spaceship.arrival;
  if (arrival !== null && this.turn >= arrival) {
    var n = this.tribeName(p);
    this.declareWinner(p, 'The ' + n + ' spaceship has reached Alpha ' +
                       'Centauri! The ' + n + ' win the game.');
    return;
  }

  this.upkeepUnits(p);

  /* Pick research if the player did not choose any when asked */
  if (civ.researching === null && civ.scienceStored > 0)
    civ.researching = availableResearch(civ)[0] || null;

  this.refresh(p);
  this.ownCities(p).forEach(function (c) { this.upkeepCity(p, c); }, this);

  /* Pay for buildings, selling some if broke */
  this.refresh(p);
  civ.gold -= civ.maintenance;
  while (civ.gold < 0)
    if (!this.sellSomething(p)) civ.gold = 0;

  this.upkeepResearch(p);
  this.refresh(p);
};

/* An aircraft in a city or on a Carrier refuels; elsewhere it stays in the
 * air for as many turns as its range. False if it crashed. */
Game.prototype.keepFlying = function (u) {
  if (!this.cityAt(u.pos)) {
    var carrier = u.ship !== null && this.unitById(u.ship) ||
                  this.shipWithRoom(u.owner, u.pos, u.type);
    u.ship = carrier ? carrier.id : null;
    if (!carrier) {
      u.airborne = (u.airborne || 0) + 1;
      if (u.airborne < UNIT[u.type].range) return true;
      this.removeUnit(u.id);
      this.notify(u.owner, 'Your ' + UNIT[u.type].name +
                  ' ran out of fuel and crashed.');
      return false;
    }
  }
  u.airborne = 0;
  return true;
};

Game.prototype.upkeepUnits = function (p) {
  this.wakeSentries(p);
  this.ownUnits(p).forEach(function (u) {
    var full = this.fullMoves(u);
    if (UNIT[u.type].air && !this.keepFlying(u)) return;
    /* Units that rested heal */
    if (u.hp < MAX_HP && (u.moves === full || u.orders === 'Fortified'))
      u.hp = Math.min(MAX_HP, u.hp + (this.cityAt(u.pos) ? 3 : 1));
    u.moves = full;

    /* Settlers improving terrain */
    var tr = this.map.at(u.pos), needed = null;
    switch (u.orders) {
      case 'BuildRoad': needed = roadTurns(tr.type); break;
      case 'BuildRailroad': needed = railroadTurns(tr.type); break;
      case 'BuildIrrigation': needed = irrigationTurns(tr.type); break;
      case 'BuildMine': needed = mineTurns(tr.type); break;
    }
    if (needed !== null) {
      u.work++;
      u.moves = 0;
      if (u.work >= needed) {
        switch (u.orders) {
          case 'BuildRoad': tr.road = true; break;
          case 'BuildRailroad': tr.rail = true; break;
          case 'BuildIrrigation': tr.irrigation = true; tr.mine = false; break;
          default: tr.mine = true; tr.irrigation = false;
        }
        this.notify(p, 'Settlers: done ' + ORDERS_TEXT[u.orders] + '.');
        u.orders = 'None';
        u.work = 0;
        u.moves = full;
      }
    }
  }, this);
};

Game.prototype.upkeepCity = function (p, city) {
  var r = city.report, civ = this.civs[p];

  /* Food */
  var previous = city.foodStored;
  city.foodStored += r.foodSurplus;
  if (city.foodStored < 0) {
    city.foodStored = 0;
    var settler = this.units.filter(function (u) {
      return u.home === city.id && UNIT[u.type].settler;
    })[0];
    if (settler) {
      this.removeUnit(settler.id);
      this.notify(p, 'Famine in ' + city.name + ': Settlers starve.');
    } else if (city.size > 1) {
      city.size--;
      this.notify(p, 'Famine in ' + city.name + ': population decreases.');
    }
  } else if (city.foodStored >= r.foodBox) {
    if (city.size < r.sizeCap) {
      city.size++;
      city.foodStored = cityHas(city, 'Granary') ? Math.floor(r.foodBox / 2)
                                                 : 0;
      this.notify(p, city.name + ' grows to size ' + city.size + '.');
    } else {
      city.foodStored = r.foodBox;
      if (previous < r.foodBox)
        this.notify(p, city.name + ' needs an Aqueduct to grow.');
    }
  }

  /* Shields: units the city cannot support are disbanded */
  if (r.shieldSurplus < 0) {
    var deficit = -r.shieldSurplus;
    var supported = this.units.filter(function (u) {
      return u.home === city.id;
    }).sort(function (a, b) {
      return (UNIT[a.type].upkeep - UNIT[b.type].upkeep) || (a.id - b.id);
    });
    while (deficit > 0 && supported.length > 0) {
      var u = supported.pop();
      deficit -= UNIT[u.type].upkeep;
      this.removeUnit(u.id);
      this.notify(p, city.name + ' cannot support ' + UNIT[u.type].name +
                  ': disbanded.');
    }
  } else {
    city.shieldsStored += r.shieldSurplus;
  }

  /* Trade */
  civ.gold += r.gold;
  civ.scienceStored += r.science;

  this.completeProduction(p, city);
  city.turnStartShields = city.shieldsStored;
  city.turnStartCategory = prodCategory(city.production);
  city.bought = false;
  city.sold = false;
};

Game.prototype.completeProduction = function (p, city) {
  var prod = city.production, cost = prodCost(prod), civ = this.civs[p];
  if (city.shieldsStored < cost) return;
  switch (prod.kind) {
    case 'unit':
      var info = UNIT[prod.id];
      /* Settlers take one citizen: wait for the city to grow */
      if (info.settler && city.size < 2) return;
      var veteran = cityHas(city, 'Barracks');
      city.shieldsStored -= cost;
      if (info.settler) city.size--;
      this.createUnit(p, prod.id, city.pos, city.id, veteran);
      this.notify(p, city.name + ' builds ' + info.name + '.');
      break;
    case 'imp':
      if (!cityHas(city, prod.id)) {
        if (prod.id === 'Palace') {
          this.ownCities(p).forEach(function (c) {
            c.improvements = c.improvements.filter(function (i) {
              return i !== 'Palace';
            });
          });
          civ.capital = city.id;
        }
        city.shieldsStored -= cost;
        city.improvements.push(prod.id);
        this.notify(p, city.name + ' builds ' + IMP[prod.id].name + '.');
        this.emit({type: 'built', owner: p, city: city.id, prod: prod});
      }
      this.chooseDefaultProduction(city);
      break;
    case 'part':
      if (!canBuild(this, civ, city, prod)) {
        this.chooseDefaultProduction(city);
        return;
      }
      city.shieldsStored -= cost;
      var ship = civ.spaceship;
      if (prod.id === 'Structural') ship.structurals++;
      else if (prod.id === 'Component') ship.components++;
      else ship.modules++;
      this.notify(p, city.name + ' builds an ' + PART[prod.id].name + '.');
      break;
    case 'wonder':
      var w = prod.id;
      if (wonderBuilt(this, w)) {
        this.chooseDefaultProduction(city);
        return;
      }
      city.shieldsStored -= cost;
      city.wonders.push(w);
      this.worldWonders.push({wonder: w, owner: p, city: city.id});
      var text = 'The ' + this.tribeName(p) + ' complete ' +
                 theWonder(w) + ' in ' + city.name + '!';
      this.notifyAll(text, -1);
      this.emit({type: 'built', owner: p, city: city.id, prod: prod});
      /* Nobody else can complete it now */
      this.cities.forEach(function (c) {
        if (c !== city && prodEq(c.production, prod)) {
          this.notify(c.owner, c.name + ' can no longer build ' +
                      theWonder(w) + '.');
          this.chooseDefaultProduction(c);
          if (c.owner !== p) this.refresh(c.owner);
        }
      }, this);
      this.chooseDefaultProduction(city);
      if (w === 'DarwinsVoyage') {
        this.grantNextTech(p);
        this.grantNextTech(p);
      }
      if (w === 'ApolloProgram') {
        /* The whole world is revealed to its builder */
        this.revealAll(p);
        this.notifyAll('The space race has begun: spaceship parts can be ' +
                       'built.', -1);
      }
      break;
  }
};

Game.prototype.chooseDefaultProduction = function (city) {
  var civ = this.civs[city.owner];
  var prod = defaultProduction(this, civ, city);
  if (prodCategory(city.production) !== prodCategory(prod))
    city.shieldsStored = Math.floor(city.shieldsStored / 2);
  city.production = prod;
};

/* Sells the improvement with the highest upkeep. False if none. */
Game.prototype.sellSomething = function (p) {
  var best = null;
  this.ownCities(p).forEach(function (c) {
    c.improvements.forEach(function (i) {
      if (i === 'Palace') return;
      if (!best || IMP[i].maintenance > IMP[best.imp].maintenance)
        best = {city: c, imp: i};
    });
  });
  if (!best) return false;
  best.city.improvements = best.city.improvements.filter(function (i) {
    return i !== best.imp;
  });
  this.civs[p].gold += sellPrice(best.imp);
  this.notify(p, 'Out of money: ' + IMP[best.imp].name + ' sold in ' +
              best.city.name + '.');
  return true;
};

Game.prototype.upkeepResearch = function (p) {
  var civ = this.civs[p];
  if (civ.researching !== null && civ.scienceStored >= researchCost(civ)) {
    civ.scienceStored -= researchCost(civ);
    this.grantTech(p, civ.researching);
    this.notify(p, 'Choose new research (t).');
  }
  /* Great Library: techs known by two other civilizations */
  if (hasWonder(this, p, 'GreatLibrary')) {
    var others = this.civs.filter(function (c) {
      return c.id !== p && c.alive;
    });
    var needed = Math.min(2, others.length);
    if (needed === 0) return;
    for (var k = 0; k < TECHS.length; k++) {
      var t = TECHS[k].id;
      if (hasTech(civ, t)) continue;
      var knownBy = others.filter(function (c) {
        return hasTech(c, t);
      }).length;
      if (knownBy >= needed) {
        this.notify(p, 'Great Library:');
        this.grantTech(p, t);
        break;
      }
    }
  }
};

Game.prototype.grantTech = function (p, t) {
  var civ = this.civs[p];
  var first = !this.civs.some(function (c) { return hasTech(c, t); });
  if (hasTech(civ, t)) return;
  civ.techs.push(t);
  if (civ.researching === t) civ.researching = null;
  this.notify(p, 'Discovered ' + TECH[t].name + '.');
  GOVERNMENTS.forEach(function (g) {
    if (g.tech === t)
      this.notify(p, 'You can change the government to ' + g.name + ' (g).');
  }, this);
  /* The first civilization to understand Philosophy gets a free tech */
  if (t === 'Philosophy' && first) {
    this.notify(p, 'First to Philosophy: a free technology!');
    this.grantNextTech(p);
  }
};

Game.prototype.grantNextTech = function (p) {
  var civ = this.civs[p];
  var t = civ.researching || availableResearch(civ)[0];
  if (t) this.grantTech(p, t);
};

/*** Unit actions ***/

Game.prototype.ownUnit = function (p, id) {
  var u = this.unitById(id);
  return u && u.owner === p ? u : null;
};

Game.prototype.moveUnit = function (p, id, dx, dy) {
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0))
    return 'invalid movement';
  var unit = this.ownUnit(p, id);
  if (!unit) return 'no such unit';
  if (unit.moves === 0) return 'no moves left';
  var from = unit.pos, to = this.map.wrap(from, dx, dy);
  if (to < 0) return 'out of map bounds';

  var info = UNIT[unit.type], onBoard = this.aboard(unit);
  var city = this.cityAt(to), foreign = !!city && city.owner !== p;

  /* Caravans and Diplomats do their work in foreign cities */
  if (foreign && (info.trader || info.diplomat)) {
    if (onBoard) return 'units must land before entering a city';
    return info.trader ? this.tradeWith(p, unit, city)
                       : this.infiltrate(p, unit, city);
  }

  /* Attack? */
  if (info.nuclear && (foreign || this.unitsAt(to).some(function (u) {
        return u.owner !== p;
      }))) return this.detonate(p, unit, to);
  if (this.units.some(function (u) { return u.owner !== p && u.pos === to; })) {
    if (onBoard) return 'units must land before attacking';
    return this.attack(p, unit, to);
  }

  /* Capture an empty city? */
  if (foreign) {
    if (!isLand(info) || info.attack === 0)
      return 'only land military units can capture cities';
    if (onBoard) return 'units must land before capturing a city';
    return this.captureCity(p, unit, city);
  }

  /* Ships may enter their own cities; land units may board a ship, and
   * aircraft a Carrier */
  var target = this.map.at(to), ship = null;
  if (info.air && !city) ship = this.shipWithRoom(p, to, unit.type);
  if (isLand(info) && target.type === 'Ocean' && !city) {
    ship = this.shipWithRoom(p, to, unit.type);
    if (!ship)
      return this.units.some(function (u) {
        return u.owner === p && u.pos === to && UNIT[u.type].sea;
      }) ? 'there is no room on board' : 'cannot move over this kind of terrain';
  }
  var walkable = info.air ? true : info.sea ? target.type === 'Ocean' : target.type !== 'Ocean';
  if (!walkable && !city && !ship) return 'cannot move over this kind of terrain';

  /* Roads cost a third of a move, railroads nothing. Cities count as both */
  var src = this.map.at(from);
  var inFrom = !!this.cityAt(from), inTo = !!city;
  var cost;
  if (!isLand(info) || ship) cost = MOVE_FRAC;
  else if ((src.rail || inFrom) && (target.rail || inTo) &&
           (src.rail || target.rail)) cost = 0;
  else if ((src.road || inFrom) && (target.road || inTo)) cost = 1;
  else cost = TERRAIN_MOVES[target.type] * MOVE_FRAC;

  var cargo = [];
  if (info.sea) {
    this.embark(unit);
    cargo = this.cargo(unit);
  }
  unit.moves = Math.max(0, unit.moves - cost);
  unit.pos = to;
  unit.orders = 'None';
  unit.work = 0;
  unit.ship = ship ? ship.id : null;
  /* Landing refuels an aircraft */
  if (info.air && (ship || city)) unit.airborne = 0;
  /* On board, units wait for the ship to reach land */
  if (ship && !info.air) unit.orders = 'Sentry';
  this.reveal(p, to, VISIBILITY);
  if (cargo.length > 0) this.sail(unit, cargo);
  return null;
};

/* The cargo follows its ship; it wakes when the ship enters a city, or
 * stops next to land */
Game.prototype.sail = function (ship, cargo) {
  var map = this.map, game = this;
  var inCity = !!this.cityAt(ship.pos);
  var coast = inCity || (ship.moves === 0 &&
    map.neighborhood(ship.pos).some(function (j) {
      return j !== ship.pos && map.at(j).type !== 'Ocean' &&
             !game.units.some(function (e) {
               return e.owner !== ship.owner && e.pos === j;
             });
    }));
  cargo.forEach(function (u) {
    u.pos = ship.pos;
    if ((inCity || (coast && !UNIT[u.type].air)) && u.orders === 'Sentry') u.orders = 'None';
    if (inCity) u.ship = null;
  });
};

Game.prototype.attackStrength = function (u) {
  return UNIT[u.type].attack * (u.veteran ? 1.5 : 1);
};

Game.prototype.defenseStrength = function (d, a, pos) {
  var info = UNIT[d.type];
  var s = info.defense;
  if (isLand(info)) s *= terrainDefense(this.map.at(pos)) / 100;
  if (d.veteran) s *= 1.5;
  var city = this.cityAt(pos);
  if (d.orders === 'Fortified' || city) s *= 1.5;
  if (city && (cityHas(city, 'CityWalls') ||
               hasWonder(this, d.owner, 'GreatWall')) &&
      isLand(UNIT[a.type]) && !UNIT[a.type].ignoresWalls) s *= 3;
  return s;
};

/* The unit that would defend a tile against an attacker */
Game.prototype.bestDefender = function (attacker, pos) {
  var best = null, bs = -1, sea = this.atSea(pos);
  this.units.forEach(function (u) {
    if (u.owner === attacker.owner || u.pos !== pos) return;
    /* At sea the ships defend, not what they carry */
    var carried = sea && u.ship !== null && u.ship !== undefined;
    var s = carried ? 0 : this.defenseStrength(u, attacker, pos);
    if (s > bs) { bs = s; best = u; }
  }, this);
  return best;
};

Game.prototype.attack = function (p, a, pos) {
  var info = UNIT[a.type];
  if (info.attack === 0) return 'this unit cannot attack';
  if (isLand(info) && this.map.at(pos).type === 'Ocean')
    return 'land units cannot attack at sea';
  if (info.seaOnly && !this.atSea(pos))
    return 'submarines can only attack at sea';
  var defenders = this.unitsAt(pos).filter(function (u) {
    return u.owner !== p;
  });
  var d = this.bestDefender(a, pos);
  var q = d.owner;
  this.battles++;
  var as = this.attackStrength(a), ds = this.defenseStrength(d, a, pos);
  var pHit = as / (as + ds);
  this.emit({type: 'attack', attacker: a, defender: d, from: a.pos, to: pos});
  while (a.hp > 0 && d.hp > 0) {
    if (Math.random() < pHit) d.hp--; else a.hp--;
  }
  /* A bombing run takes the whole turn */
  a.moves = info.air && info.ignoresWalls ? 0 :
            Math.max(0, a.moves - MOVE_FRAC);
  a.orders = 'None';
  var removed = [], noteP, noteQ;
  var dn = UNIT[d.type].name, an = info.name;
  if (a.hp > 0) {
    removed.push(d.id);
    /* Outside cities the whole stack is lost */
    if (!this.cityAt(pos))
      defenders.forEach(function (u) {
        if (u.id !== d.id) removed.push(u.id);
      });
    if (!a.veteran && Math.random() < 0.5) a.veteran = true;
    noteP = 'Your ' + an + ' defeated the ' + this.tribeName(q) + ' ' + dn +
            '.';
    noteQ = 'Your ' + dn + ' was destroyed by the ' + this.tribeName(p) +
            ' ' + an + '.';
    if (removed.length > 1) noteQ += ' ' + (removed.length - 1) +
                                     ' more units died with it.';
  } else {
    removed.push(a.id);
    if (!d.veteran && Math.random() < 0.5) d.veteran = true;
    noteP = 'Your ' + an + ' was destroyed attacking the ' +
            this.tribeName(q) + ' ' + dn + '.';
    noteQ = 'Your ' + dn + ' defeated an attacking ' + this.tribeName(p) +
            ' ' + an + '.';
  }
  removed.forEach(function (id) { this.removeUnit(id); }, this);
  this.notify(p, noteP);
  this.notify(q, noteQ);
  this.refresh(q);
  this.checkElimination(q);
  this.checkElimination(p);
  this.refresh(p);
  return null;
};

/*** Caravans, Diplomats and Nuclear units: used up by what they do ***/

/* Gold and science for a Caravan that reaches a foreign city: more the
 * farther it is and the more both cities trade */
Game.prototype.tradeWith = function (p, unit, city) {
  var home = unit.home === null ? null : this.ownCity(p, unit.home);
  if (!home) return 'this Caravan has no home city to trade for';
  var bonus = Math.floor((this.map.distance(home.pos, city.pos) + 10) *
                         (home.report.trade + city.report.trade) / 24);
  this.removeUnit(unit.id);
  this.civs[p].gold += bonus;
  this.civs[p].scienceStored += bonus;
  this.notify(p, 'Your Caravan from ' + home.name + ' trades in ' + city.name +
              ': ' + bonus + ' gold and as much science.');
  this.notify(city.owner, 'A Caravan of the ' + this.tribeName(p) +
              ' trades in ' + city.name + '.');
  this.refresh(p);
  return null;
};

var CARAVAN_SHIELDS = 50;

/* A Caravan in a city building a wonder adds its shields to it */
Game.prototype.helpWonder = function (p, id) {
  var unit = this.ownUnit(p, id);
  if (!unit) return 'no such unit';
  if (!UNIT[unit.type].trader) return 'only Caravans can help build wonders';
  var city = this.cityAt(unit.pos);
  if (!city || city.owner !== p || city.production.kind !== 'wonder')
    return 'the Caravan must be in a city that is building a wonder';
  this.removeUnit(id);
  city.shieldsStored += CARAVAN_SHIELDS;
  city.turnStartShields += CARAVAN_SHIELDS;
  this.notify(p, 'The Caravan adds ' + CARAVAN_SHIELDS + ' shields to ' +
              theWonder(city.production.id) + ' in ' + city.name + '.');
  this.refresh(p);
  return null;
};

/* A Diplomat steals a technology, once from each city; when there is
 * nothing to steal it sabotages the production */
Game.prototype.infiltrate = function (p, unit, city) {
  var q = city.owner, civ = this.civs[p];
  var stolenBy = city.stolenBy || (city.stolenBy = []);
  var techs = stolenBy.indexOf(p) >= 0 ? [] :
              this.civs[q].techs.filter(function (t) { return !hasTech(civ, t); });
  this.removeUnit(unit.id);
  if (techs.length > 0) {
    stolenBy.push(p);
    this.notify(p, 'Your Diplomat steals plans in ' + city.name + '!');
    this.grantTech(p, techs[randInt(0, techs.length)]);
    this.notify(q, 'A Diplomat of the ' + this.tribeName(p) +
                ' stole a technology in ' + city.name + '!');
  } else {
    city.shieldsStored = city.turnStartShields = 0;
    this.notify(p, 'Your Diplomat sabotages the production of ' + city.name +
                '.');
    this.notify(q, 'A Diplomat of the ' + this.tribeName(p) +
                ' sabotaged the production of ' + city.name + '!');
  }
  this.refresh(p);
  this.refresh(q);
  return null;
};

/* A Nuclear unit destroys every unit on and around its target, and half of
 * the citizens of a city there, unless an SDI Defense stops it */
Game.prototype.detonate = function (p, unit, pos) {
  var map = this.map, city = this.cityAt(pos), self = this;
  var target = city ? city.owner : this.unitsAt(pos).filter(function (u) {
    return u.owner !== p;
  })[0].owner;
  var shield = this.cities.filter(function (c) {
    return c.owner !== p && cityHas(c, 'SDIDefense') &&
           map.distance(c.pos, pos) <= 1;
  })[0];
  this.battles++;
  this.emit({type: 'attack', attacker: unit, defender: {owner: target},
             from: unit.pos, to: pos});
  this.removeUnit(unit.id);
  if (shield) {
    this.notify(p, 'The SDI Defense of ' + shield.name +
                ' destroyed your Nuclear unit.');
    this.notify(shield.owner, 'The SDI Defense of ' + shield.name +
                ' stopped a nuclear attack of the ' + this.tribeName(p) + '!');
    this.refresh(p);
    return null;
  }
  var dead = this.units.filter(function (u) {
    return map.distance(u.pos, pos) <= 1;
  });
  var place = city ? city.name : 'the units of the ' + this.tribeName(target);
  if (city) city.size = Math.max(1, Math.ceil(city.size / 2));
  dead.forEach(function (u) { self.removeUnit(u.id); });
  this.notifyAll('The ' + this.tribeName(p) + ' launch a nuclear attack on ' +
                 place + '! ' + dead.length + ' units are destroyed.', -1);
  this.civs.forEach(function (c) {
    if (!c.alive) return;
    self.refresh(c.id);
    self.checkElimination(c.id);
  });
  return null;
};

Game.prototype.captureCity = function (p, unit, city) {
  unit.moves = Math.max(0, unit.moves - MOVE_FRAC);
  unit.pos = city.pos;
  unit.orders = 'None';
  this.captures++;
  var victim = city.owner, vciv = this.civs[victim];
  city.owner = p;
  city.size = Math.max(1, city.size - 1);
  city.improvements = city.improvements.filter(function (i) {
    return i !== 'Palace';
  });
  city.worked = [];
  city.manualTiles = false;
  city.requestedSpecialists = 0;
  city.shieldsStored = 0;
  city.turnStartShields = 0;
  city.bought = false;
  city.sold = false;
  this.chooseDefaultProduction(city);
  city.turnStartCategory = prodCategory(city.production);

  if (vciv.capital === city.id) {
    vciv.capital = null;
    /* Without its capital, a civilization loses its spaceship */
    var ship = vciv.spaceship;
    if (ship.launched !== null || ship.structurals > 0) {
      vciv.spaceship = newSpaceship();
      this.notifyAll('The ' + this.tribeName(victim) + ' lose their ' +
                     'capital, and their spaceship with it!', -1);
    }
  }
  this.units.forEach(function (u) {
    if (u.owner === victim && u.home === city.id) u.home = null;
  });
  this.worldWonders.forEach(function (w) {
    if (w.city === city.id) w.owner = p;
  });
  var plunder = Math.floor(vciv.gold / 3);
  vciv.gold -= plunder;
  this.civs[p].gold += plunder;
  this.reveal(p, city.pos, CITY_VISIBILITY);
  this.notify(p, 'You capture ' + city.name + '! ' + plunder +
              ' gold plundered.');
  this.notify(victim, city.name + ' was captured by the ' +
              this.tribeName(p) + '!');
  this.emit({type: 'capture', city: city, by: p, from: victim});
  this.refresh(victim);
  this.refresh(p);
  this.checkElimination(victim);
  return null;
};

Game.prototype.buildCity = function (p, id, requested) {
  var unit = this.ownUnit(p, id);
  if (!unit) return 'no such unit';
  if (!UNIT[unit.type].settler) return 'unit cannot build cities';
  if (unit.moves === 0) return 'no moves left';
  if (this.atSea(unit.pos)) return 'cities cannot be built at sea';
  var pos = unit.pos, map = this.map;
  if (this.cities.some(function (c) { return map.distance(c.pos, pos) <= 1; }))
    return 'too close to another city';
  var name = (requested || '').trim().replace(/[^\x20-\x7e]/g, '')
                              .slice(0, 24);
  if (name && this.cities.some(function (c) { return c.name === name; }))
    return 'there is already a city called ' + name;
  var civ = this.civs[p];
  if (!name) name = this.cityName(p, civ.citiesFounded);
  civ.citiesFounded++;
  var coastal = map.neighborhood(pos).some(function (j) {
    return map.at(j).type === 'Ocean';
  });
  var city = newCity(this.cities.length, p, pos, name, P('unit', 'Militia'),
                     coastal);
  city.production = defaultProduction(this, civ, city);
  city.turnStartCategory = prodCategory(city.production);
  var first = civ.capital === null;
  if (first) {
    city.improvements.push('Palace');
    civ.capital = city.id;
  }
  this.cities.push(city);
  this.removeUnit(id);
  this.reveal(p, pos, CITY_VISIBILITY);
  this.notify(p, first ? name + ' founded: your capital.'
                       : name + ' founded.');
  this.refresh(p);
  return null;
};

/* Irrigation needs water next to the tile */
Game.prototype.waterNearby = function (pos) {
  if (this.map.at(pos).river) return true;
  var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (var k = 0; k < 4; k++) {
    var c = this.map.wrap(pos, dirs[k][0], dirs[k][1]);
    if (c < 0) continue;
    var t = this.map.at(c);
    if (t.type === 'Ocean' || t.river || t.irrigation || this.cityAt(c))
      return true;
  }
  return false;
};

Game.prototype.giveOrders = function (p, id, orders) {
  var unit = this.ownUnit(p, id);
  if (!unit) return 'no such unit';
  var info = UNIT[unit.type], tr = this.map.at(unit.pos), t = tr.type;
  var inCity = !!this.cityAt(unit.pos);
  if (this.aboard(unit) && orders !== 'None' && orders !== 'Sentry')
    return 'not on board a ship';
  if (orders === 'Fortified') {
    if (info.settler || !isLand(info)) return 'this unit cannot fortify';
  } else if (orders === 'Sentry') {
    /* Units sentried in a city board the next ship that sails */
  } else if (orders !== 'None') {
    if (!info.settler) return 'only Settlers can improve terrain';
    switch (orders) {
      case 'BuildRoad':
        if (tr.road) return 'there is a road already';
        if (inCity) return 'cities have roads already';
        if (tr.river && !hasTech(this.civs[p], 'BridgeBuilding'))
          return 'roads over rivers need the Bridge Building technology';
        break;
      case 'BuildRailroad':
        if (!hasTech(this.civs[p], 'Railroad'))
          return 'railroads need the Railroad technology';
        if (!tr.road) return 'build a road first';
        if (tr.rail) return 'there is a railroad already';
        if (inCity) return 'cities have railroads already';
        break;
      case 'BuildIrrigation':
        if (irrigationBonus(t) === 0) return 'this terrain cannot be irrigated';
        if (tr.irrigation) return 'already irrigated';
        if (!this.waterNearby(unit.pos))
          return 'irrigation needs water next to the tile';
        break;
      case 'BuildMine':
        if (mineBonus(t) === 0) return 'cannot mine this terrain';
        if (tr.mine) return 'there is a mine already';
        break;
    }
  }
  unit.orders = orders;
  unit.work = 0;
  if (orders !== 'None' && orders !== 'Sentry') unit.moves = 0;
  return null;
};

Game.prototype.skipUnit = function (p, id) {
  var unit = this.ownUnit(p, id);
  if (!unit) return 'no such unit';
  unit.moves = 0;
  return null;
};

Game.prototype.disbandUnit = function (p, id) {
  if (!this.ownUnit(p, id)) return 'no such unit';
  this.removeUnit(id);
  this.refresh(p);
  this.checkElimination(p);
  return null;
};

/*** City and empire management ***/

Game.prototype.ownCity = function (p, id) {
  var c = this.cityById(id);
  return c && c.owner === p ? c : null;
};

Game.prototype.setProduction = function (p, id, prod) {
  var city = this.ownCity(p, id);
  if (!city) return 'no such city';
  if (!canBuild(this, this.civs[p], city, prod)) return 'cannot build that here';
  if (city.bought) return 'production already bought this turn';
  /* Changing category loses half the shields of this turn's start */
  city.shieldsStored = prodCategory(prod) === city.turnStartCategory ?
                       city.turnStartShields :
                       Math.floor(city.turnStartShields / 2);
  city.production = prod;
  this.refresh(p);
  return null;
};

Game.prototype.buyProduction = function (p, id) {
  var city = this.ownCity(p, id);
  if (!city) return 'no such city';
  var cost = cityBuyCost(city), civ = this.civs[p];
  if (cost === 0) return 'production is already complete';
  if (civ.gold < cost) return 'not enough gold (' + cost + ' needed)';
  civ.gold -= cost;
  city.shieldsStored = prodCost(city.production);
  city.bought = true;
  this.notify(p, prodName(city.production) + ' bought in ' + city.name +
              ' for ' + cost + ' gold.');
  this.refresh(p);
  return null;
};

/* Gold for selling an improvement: one for each shield it cost */
function sellPrice(imp) { return IMP[imp].cost; }

Game.prototype.sellImprovement = function (p, id, imp) {
  var city = this.ownCity(p, id);
  if (!city) return 'no such city';
  if (!cityHas(city, imp)) return 'there is no such improvement here';
  if (imp === 'Palace') return 'the Palace cannot be sold';
  if (city.sold) return 'only one improvement can be sold per turn in a city';
  city.improvements.splice(city.improvements.indexOf(imp), 1);
  city.sold = true;
  this.civs[p].gold += sellPrice(imp);
  this.notify(p, IMP[imp].name + ' sold in ' + city.name + ' for ' +
              sellPrice(imp) + ' gold.');
  this.refresh(p);
  return null;
};

Game.prototype.toggleTile = function (p, id, pos) {
  var city = this.ownCity(p, id);
  if (!city) return 'no such city';
  if (pos === city.pos) {
    /* Back to automatic tiles */
    city.manualTiles = false;
    city.requestedSpecialists = 0;
    this.refresh(p);
    return null;
  }
  var k = city.worked.indexOf(pos);
  if (k >= 0) {
    city.manualTiles = true;
    city.worked.splice(k, 1);
    city.requestedSpecialists++;
  } else {
    var ok = city.report.tiles.some(function (t) {
      return t.pos === pos && t.available;
    });
    if (!ok) return 'this tile cannot be worked';
    if (city.requestedSpecialists === 0)
      return 'no free citizens: free a worked tile first';
    city.manualTiles = true;
    city.requestedSpecialists--;
    city.worked.push(pos);
  }
  this.refresh(p);
  return null;
};

Game.prototype.setSpecialist = function (p, id, s) {
  var city = this.ownCity(p, id);
  if (!city) return 'no such city';
  city.specialist = s;
  this.refresh(p);
  return null;
};

Game.prototype.setResearch = function (p, t) {
  if (!canResearch(this.civs[p], t)) return 'cannot research that yet';
  this.civs[p].researching = t;
  return null;
};

Game.prototype.setRates = function (p, tax, lux) {
  var max = maxRate(this.civs[p]);
  if (tax < 0 || lux < 0 || tax + lux > 10 || tax > max ||
      lux > max || 10 - tax - lux > max) return 'invalid rates';
  this.civs[p].taxRate = tax;
  this.civs[p].luxRate = lux;
  this.refresh(p);
  return null;
};

/* A revolution: the new government rules at once, with no anarchy */
Game.prototype.setGovernment = function (p, id) {
  var civ = this.civs[p], gov = GOVERNMENT[id];
  if (!gov) return 'no such government';
  if (civ.government === id) return 'that is our government already';
  if (!canGovern(civ, id))
    return gov.name + ' needs the ' + TECH[gov.tech].name + ' technology';
  civ.government = id;
  clampRates(civ);
  this.notify(p, 'Revolution! Our government is now ' + gov.name + '.');
  this.refresh(p);
  return null;
};

Game.prototype.launchSpaceship = function (p) {
  var civ = this.civs[p];
  if (civ.capital === null) return 'a spaceship is launched from the capital';
  var problem = launchProblem(civ.spaceship);
  if (problem) return 'cannot launch: ' + problem;
  var arrival = this.turn + travelTurns(civ.spaceship,
                                        hasTech(civ, 'FusionPower'));
  civ.spaceship.launched = this.turn;
  civ.spaceship.arrival = arrival;
  this.notifyAll('The ' + this.tribeName(p) + ' launch a spaceship! It ' +
                 'will reach Alpha Centauri in ' + year(arrival) + '.', -1);
  return null;
};
