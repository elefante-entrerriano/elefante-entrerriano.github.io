/* Full-screen views and dialogs: city view, menus, empire overview, game
 * setup, the city name prompt, the message log and the end of the game. */

var GRID_LEFT = 1, GRID_TOP = 3, CELL_WIDTH = 5, CELL_HEIGHT = 2;
var PANEL_LEFT = 30;
var MENU_LEFT = 18, MENU_RIGHT = 115, MENU_TOP = 1, MENU_ROWS = 22;
var PROMPT_MAX_LEN = 24;

function digitChr(n) { return n < 0 ? 45 : n > 9 ? 43 : 48 + n; }

UI.putTitle = function (j, title) {
  for (var i = 0; i < SCREEN_WIDTH_TILES; i++) this.putFrameChar(i, j);
  Screen.putText(1, j, ' ' + title + ' ', COL_BLACK, COL_TITLE_BG);
};

UI.putCommands = function (commands) {
  Screen.rect(0, (SCREEN_HEIGHT_TILES - 1) * CHAR_HEIGHT, SCREEN_WIDTH,
              CHAR_HEIGHT, COL_BLACK);
  Screen.putHighlighted(0, SCREEN_HEIGHT_TILES - 1, commands, COL_WHITE,
                        COL_GRAY, COL_LIGHTGREEN, COL_BLACK);
};

UI.putLastMessage = function () {
  var m = this.messages();
  if (m.length > 0)
    Screen.putText(1, SCREEN_HEIGHT_TILES - 3,
                   truncate(m[m.length - 1], SCREEN_WIDTH_TILES - 2),
                   COL_YELLOW, null);
};

/* Performs a city or empire action; failures become messages */
UI.request = function (result) {
  if (result !== null) this.addMessage('Cannot: ' + result + '.');
  this.draw();
};

/*** City view ***/

UI.openCityView = function (id) {
  if (this.situation !== 'CityView')
    this.cityReturn = this.situation === 'ViewingMap' ? 'ViewingMap'
                                                      : 'CurrentUnitActions';
  this.viewCity = id;
  /* Units that moved may have changed what its citizens think */
  this.game.refresh(this.me);
  this.cityCursor = [0, 0];
  this.situation = 'CityView';
  this.draw();
};

UI.leaveCityView = function () {
  this.viewCity = null;
  /* After changing the production of a city that finished a building */
  if (this.alert) return this.nextAlert();
  this.situation = 'ViewingMap';
  /* From the map, back to the same place */
  if (this.cityReturn !== 'ViewingMap' && this.myTurn && !this.endOfTurn) {
    this.selectNextNeedingOrders(false);
    if (this.selected !== null) this.situation = 'CurrentUnitActions';
  }
  this.draw();
};

UI.cycleCity = function (delta) {
  var ids = this.ownCities();
  if (ids.length === 0) return;
  var cur = Math.max(ids.indexOf(this.viewCity), 0), n = ids.length;
  this.openCityView(ids[((cur + delta) % n + n) % n]);
};

UI.moveCityCursor = function (dx, dy) {
  var x = this.cityCursor[0] + dx, y = this.cityCursor[1] + dy;
  if (Math.abs(x) <= 2 && Math.abs(y) <= 2 &&
      !(Math.abs(x) === 2 && Math.abs(y) === 2))
    this.cityCursor = [x, y];
  this.draw();
};

UI.handleCityViewKey = function (p) {
  var city = this.viewCity === null ? null : this.game.cityById(this.viewCity);
  /* The city may have been captured */
  if (!city || city.owner !== this.me) return this.leaveCityView();
  var d = keypadDirection(p);
  if (d) return this.moveCityCursor(d[0], d[1]);
  if (!p.shift && VI_KEYS[p.key])
    return this.moveCityCursor(VI_KEYS[p.key][0], VI_KEYS[p.key][1]);
  var game = this.game, me = this.me, self = this;
  switch (p.key) {
    case 'Escape': this.leaveCityView(); break;
    case ' ': case 'Enter':
      var tile = city.report.tiles.filter(function (t) {
        return t.offset[0] === self.cityCursor[0] &&
               t.offset[1] === self.cityCursor[1];
      })[0];
      if (tile) this.request(game.toggleTile(me, city.id, tile.pos));
      break;
    case 'p': if (!p.shift) this.openProductionMenu(city.id); break;
    case 'g': if (!p.shift) this.request(game.buyProduction(me, city.id)); break;
    case 'x': if (!p.shift) this.openSellMenu(city.id); break;
    case 's':
      if (!p.shift)
        this.request(game.setSpecialist(me, city.id,
                                        nextSpecialist(city.specialist)));
      break;
    case 'Tab': this.cycleCity(p.shift ? -1 : 1); break;
  }
};

UI.drawCityView = function () {
  var city = this.viewCity === null ? null : this.game.cityById(this.viewCity);
  if (!city) return;
  var r = city.report, civ = this.civ(), game = this.game, self = this;

  this.putTitle(0, city.name.toUpperCase() + ' (' + game.tribeName(city.owner) +
    ')   size ' + city.size + '   ' + (civ.capital === city.id ? 'capital' : '') +
    '   Turn ' + game.turn + ' (' + year(game.turn) + ')');

  /* Tiles around the city */
  Screen.putText(GRID_LEFT, GRID_TOP - 1, 'City radius:', COL_GRAY, null);
  r.tiles.forEach(function (t) {
    var ci = GRID_LEFT + CELL_WIDTH * (t.offset[0] + 2);
    var cj = GRID_TOP + CELL_HEIGHT * (t.offset[1] + 2);
    if (t.worked)
      Screen.rect(ci * CHAR_WIDTH, cj * CHAR_HEIGHT, CELL_WIDTH * CHAR_WIDTH,
                  CELL_HEIGHT * CHAR_HEIGHT, COL_DARKBLUE);
    self.putTerrain(ci + 2, cj, t.pos);
    if (t.center) self.putCity(ci + 2, cj, city);
    else {
      var u = self.unitsAt(t.pos)[0];
      if (u) {
        var tribe = game.civs[u.owner].tribe;
        Screen.putChar(ci + 2, cj, UNIT[u.type].glyph.charCodeAt(0),
                       tribeFg(tribe), tribeBg(tribe));
      }
    }
    if (!t.available) Screen.putChar(ci + 4, cj, 120, COL_RED, null);
    var cols = [COL_FOOD, COL_SHIELDS, COL_TRADE];
    var vals = [t.yld.food, t.yld.shields, t.yld.trade];
    for (var k = 0; k < 3; k++)
      Screen.putChar(ci + 1 + k, cj + 1, digitChr(vals[k]),
                     t.worked ? cols[k] : COL_GRAY, null);
    if (t.offset[0] === self.cityCursor[0] && t.offset[1] === self.cityCursor[1]) {
      Screen.putChar(ci, cj, 91, COL_RED, null);
      Screen.putChar(ci + 4, cj, 93, COL_RED, null);
    }
  });
  var ly = GRID_TOP + 5 * CELL_HEIGHT + 1;
  Screen.putText(GRID_LEFT, ly, 'food', COL_FOOD, null);
  Screen.putText(GRID_LEFT + 5, ly, 'shields', COL_SHIELDS, null);
  Screen.putText(GRID_LEFT + 13, ly, 'trade', COL_TRADE, null);

  /* Citizens */
  var cy = ly + 2, i = GRID_LEFT, k;
  Screen.putText(GRID_LEFT, cy, 'Citizens:', COL_GRAY, null);
  for (k = 0; k < r.workers; k++) Screen.putChar(i++, cy + 1, 1, COL_WHITE, null);
  var schr = {Entertainer: 69, Taxman: 84, Scientist: 83}[city.specialist];
  for (k = 0; k < r.specialists; k++)
    Screen.putChar(i++, cy + 1, schr, COL_YELLOW, null);
  for (k = 0; k < r.idle; k++) Screen.putChar(i++, cy + 1, 2, COL_RED, null);
  Screen.putText(GRID_LEFT, cy + 2, r.workers + ' working', COL_WHITE, null);
  Screen.putText(GRID_LEFT, cy + 3, r.specialists + ' ' +
                 SPECIALIST_NAMES[city.specialist], COL_YELLOW, null);
  Screen.putText(GRID_LEFT, cy + 4, r.idle + ' unhappy (idle)', COL_RED, null);
  Screen.putText(GRID_LEFT, cy + 5, 'content limit: ' + r.contentLimit,
                 COL_GRAY, null);

  /* Economy */
  var x = PANEL_LEFT, y = 2;
  [['Food     ' + padLeft(r.food, 3) + ' produced - ' + r.foodEaten +
    ' eaten - ' + r.settlerFood + ' settlers = ' + signed(r.foodSurplus),
    COL_FOOD],
   ['Shields  ' + padLeft(r.shields, 3) + ' produced + ' + r.shieldBonus +
    ' bonus - ' + r.unitUpkeep + ' unit upkeep = ' + signed(r.shieldSurplus),
    COL_SHIELDS],
   ['Trade    ' + padLeft(r.trade, 3) + ' produced - ' + r.corruption +
    ' corruption = ' + (r.trade - r.corruption), COL_TRADE],
   ['         gold +' + r.gold + '   luxuries +' + r.luxury + '   science +' +
    r.science + '   building upkeep -' + r.maintenance + ' gold', COL_WHITE]
  ].forEach(function (l) { Screen.putText(x, y++, l[0], l[1], null); });
  y++;

  /* Growth */
  var t = turnsToGrow(city), growth;
  if (t !== null) growth = 'grows in ' + t + ' turns';
  else if (city.size >= r.sizeCap && r.foodSurplus > 0)
    growth = 'cannot grow: needs an improvement';
  else if (r.foodSurplus < 0) growth = 'starving!';
  else growth = 'not growing';
  Screen.putText(x, y++, 'Food store: ' + city.foodStored + '/' + r.foodBox +
                 '  (' + growth + ')', COL_FOOD, null);

  /* Production */
  var tc = turnsToComplete(city);
  Screen.putText(x, y++, 'Producing: ' + prodName(city.production) + '  ' +
    city.shieldsStored + '/' + prodCost(city.production) + ' shields (' +
    (tc === null ? 'never' : tc + ' turns') + ')   buy: ' + cityBuyCost(city) +
    ' gold (have ' + civ.gold + ')' + (city.bought ? '  [bought]' : ''),
    COL_SHIELDS, null);
  Screen.putText(x + 11, y, prodDescribe(city.production), COL_GRAY, null);
  y += 2;

  /* Buildings */
  var width = SCREEN_WIDTH_TILES - x - 1;
  var section = function (title, items) {
    Screen.putText(x, y++, title, COL_GRAY, null);
    if (items.length === 0) items = ['(none)'];
    wrapWords(items, ', ', width - 2).forEach(function (line) {
      Screen.putText(x + 2, y++, line, COL_WHITE, null);
    });
  };
  section('Improvements (gold upkeep):', city.improvements.map(function (i) {
    return IMP[i].name + ' (' + IMP[i].maintenance + ')';
  }));
  section('Wonders:', city.wonders.map(function (w) {
    return WONDER[w].name + (wonderObsolete(civ, w) ? ' (obsolete)' : '');
  }));
  section('Supported units (shield upkeep):', game.units.filter(function (u) {
    return u.home === city.id;
  }).map(function (u) {
    return UNIT[u.type].name + ' (' + UNIT[u.type].upkeep + ')';
  }));
  section('Units in the city:', this.unitsAt(city.pos).map(function (u) {
    return self.describeUnit(u);
  }));

  this.putLastMessage();
  this.putCommands('`hjklyubn`/arrows move cursor `Space` work/free tile ' +
    '(center: auto) `p` production `g` buy `x` sell `s` specialists `Tab` next city ' +
    '`Esc` back');
};

/*** Menus ***/

UI.openMenu = function (title, items, index) {
  if (items.length === 0) {
    this.addMessage('Nothing to choose from.');
    this.draw();
    return;
  }
  if (this.situation !== 'Menu') this.menuReturn = this.situation;
  this.menu = {title: title, items: items, index: index};
  this.situation = 'Menu';
  this.draw();
};

UI.closeMenu = function () {
  this.menu = null;
  this.situation = this.menuReturn;
  this.draw();
};

UI.openProductionMenu = function (cityId) {
  var city = this.game.cityById(cityId), index = 0, game = this.game;
  var items = availableProduction(game, this.civ(), city).map(function (p, k) {
    if (prodEq(p, city.production)) index = k;
    var cost = prodCost(p), surplus = city.report.shieldSurplus;
    var turns = surplus > 0 ?
      padLeft(Math.floor((Math.max(cost - city.shieldsStored, 0) + surplus - 1) /
                         surplus), 3) + ' turns' : '    never';
    var mark = p.kind === 'wonder' ? '*' : p.kind === 'part' ? '^' : '';
    return {label: mark + prodName(p),
            detail: padLeft(cost, 4) + ' sh. ' + turns + '  ' +
                    (p.kind === 'wonder' && wonderObsolete(UI.civ(), p.id) ?
                     '(obsolete) ' : '') + prodDescribe(p),
            action: function () {
              return game.setProduction(UI.me, cityId, p);
            }};
  });
  this.openMenu('What should ' + city.name + ' build? (* = wonder, ^ = ' +
                'spaceship part)', items, index);
};

/* Selling improvements: one per city and turn */
UI.openSellMenu = function (cityId) {
  var city = this.game.cityById(cityId), game = this.game;
  if (city.sold)
    return this.request('only one improvement can be sold per turn in a city');
  var items = city.improvements.filter(function (i) {
    return i !== 'Palace';
  }).map(function (i) {
    return {label: IMP[i].name,
            detail: 'sells for ' + padLeft(sellPrice(i), 3) + ' gold  ' +
                    IMP[i].effect + ' (upkeep ' + IMP[i].maintenance + ')',
            action: function () {
              return game.sellImprovement(UI.me, cityId, i);
            }};
  });
  if (items.length === 0)
    return this.request(city.name + ' has no improvements to sell');
  this.openMenu('What do you want to sell in ' + city.name + '? (one per turn)',
                items, 0);
};

UI.openResearchMenu = function () {
  var civ = this.civ(), game = this.game, index = 0;
  var items = availableResearch(civ).map(function (t, k) {
    if (t === civ.researching) index = k;
    var unlocks = techUnlocks(t);
    return {label: TECH[t].name,
            detail: unlocks.length === 0 ? 'leads to new ideas'
                                         : 'allows: ' + unlocks.join(', '),
            action: function () { return game.setResearch(UI.me, t); }};
  });
  if (items.length === 0) {
    this.addMessage('Nothing left to research.');
    this.draw();
    return;
  }
  this.openMenu('Research goal (' + civ.techs.length + ' techs known; next ' +
                'costs ' + researchCost(civ) + ', ' + civ.scienceStored +
                ' stored)', items, index);
};

/* A revolution. Those not discovered yet are grayed out, with what they need */
UI.openGovernmentMenu = function () {
  var civ = this.civ(), game = this.game, index = 0;
  var items = GOVERNMENTS.map(function (g, k) {
    if (g.id === civ.government) index = k;
    var status = g.id === civ.government ? '(current) ' :
                 canGovern(civ, g.id) ? '' :
                 '(needs ' + TECH[g.tech].name + ') ';
    return {label: g.name, disabled: !canGovern(civ, g.id),
            detail: status + 'max ' + g.maxRate * 10 + '%  ' + g.effect,
            action: function () {
              return g.id === civ.government ? null :
                     game.setGovernment(UI.me, g.id);
            }};
  });
  this.openMenu('Revolution! What government do you want? (it changes at once)',
                items, index);
};

/* Moves the selection of a menu, past the grayed items */
UI.moveInMenu = function (delta) {
  var menu = this.menu, n = menu.items.length;
  do menu.index = (menu.index + delta + n) % n;
  while (menu.items[menu.index].disabled);
  this.draw();
};

UI.handleMenuKey = function (p) {
  var menu = this.menu;
  if (!menu) return this.closeMenu();
  var n = menu.items.length;
  switch (p.key) {
    case 'Escape': this.closeMenu(); break;
    case 'j': case 'ArrowDown':
      this.moveInMenu(1);
      break;
    case 'k': case 'ArrowUp':
      this.moveInMenu(-1);
      break;
    case 'PageDown':
      menu.index = Math.min(menu.index + MENU_ROWS, n - 1);
      if (menu.items[menu.index].disabled) this.moveInMenu(-1);
      this.draw();
      break;
    case 'PageUp':
      menu.index = Math.max(menu.index - MENU_ROWS, 0);
      if (menu.items[menu.index].disabled) this.moveInMenu(1);
      this.draw();
      break;
    case 'Enter': case ' ':
      var action = menu.items[menu.index].action;
      this.closeMenu();
      this.request(action());
      break;
  }
};

UI.drawMenu = function () {
  var menu = this.menu;
  if (!menu) return;
  var width = MENU_RIGHT - MENU_LEFT, height = MENU_ROWS + 5;
  Screen.rect(MENU_LEFT * CHAR_WIDTH - 2, MENU_TOP * CHAR_HEIGHT - 2,
              width * CHAR_WIDTH + 4, height * CHAR_HEIGHT + 4, COL_GRAY);
  Screen.rect(MENU_LEFT * CHAR_WIDTH, MENU_TOP * CHAR_HEIGHT,
              width * CHAR_WIDTH, height * CHAR_HEIGHT, COL_BLACK);
  Screen.putText(MENU_LEFT + 1, MENU_TOP, truncate(menu.title, width - 2),
                 COL_YELLOW, null);
  /* Next to grayed items, the others are white */
  var normal = menu.items.some(function (i) { return i.disabled; }) ?
               COL_WHITE : COL_GRAY;
  var first = menu.index >= MENU_ROWS ? menu.index + 1 - MENU_ROWS : 0;
  for (var row = 0; row < MENU_ROWS && first + row < menu.items.length; row++) {
    var k = first + row, item = menu.items[k], j = MENU_TOP + 2 + row;
    var selected = k === menu.index;
    if (selected)
      Screen.rect(MENU_LEFT * CHAR_WIDTH, j * CHAR_HEIGHT, width * CHAR_WIDTH,
                  CHAR_HEIGHT, COL_DARKBLUE);
    var fg = item.disabled ? COL_DISABLED : selected ? COL_WHITE : normal;
    Screen.putText(MENU_LEFT + 1, j, truncate(item.label, 24), fg, null);
    Screen.putText(MENU_LEFT + 26, j, truncate(item.detail, width - 27), fg,
                   null);
  }
  if (menu.items.length > MENU_ROWS)
    Screen.putText(MENU_RIGHT - 12, MENU_TOP + 3 + MENU_ROWS,
                   (menu.index + 1) + '/' + menu.items.length, COL_GRAY, null);
  Screen.putHighlighted(MENU_LEFT + 1, MENU_TOP + 3 + MENU_ROWS,
                        '`jk`/arrows select `Enter` choose `Esc` cancel',
                        COL_WHITE, COL_GRAY, COL_LIGHTGREEN, null);
};

/*** Empire overview ***/

UI.openEmpireView = function () {
  this.situation = 'EmpireView';
  this.draw();
};

/* Raise one rate by 10%, taking it from the others */
UI.raiseRate = function (which) {
  var civ = this.civ();
  var rates = [civ.taxRate, civ.luxRate, sciRate(civ)];
  var max = maxRate(civ);
  if (rates[which] >= max) return;
  var others = [(which + 2) % 3, (which + 1) % 3];
  for (var k = 0; k < 2; k++)
    if (rates[others[k]] > 0) {
      rates[others[k]]--;
      rates[which]++;
      break;
    }
  if (rates.some(function (r) { return r > max; })) return;
  this.request(this.game.setRates(this.me, rates[0], rates[1]));
};

UI.handleEmpireKey = function (p) {
  if (p.shift && p.key !== 'Escape') return;
  switch (p.key) {
    case 'Escape':
      this.situation = 'ViewingMap';
      if (this.myTurn && !this.endOfTurn && this.selected !== null)
        this.situation = 'CurrentUnitActions';
      this.draw();
      break;
    case 'x': this.raiseRate(0); break;
    case 'l': this.raiseRate(1); break;
    case 's': this.raiseRate(2); break;
    case 't': this.openResearchMenu(); break;
    case 'g': this.openGovernmentMenu(); break;
    case 'p': this.openPower(); break;
    case 'v':
      this.viewClosestCity();
      break;
    case 'a':
      if (this.myTurn) this.request(this.game.launchSpaceship(this.me));
      break;
  }
};

UI.drawEmpire = function () {
  var civ = this.civ(), game = this.game, self = this;
  this.putTitle(0, 'THE ' + game.tribeName(this.me).toUpperCase() + '   Turn ' +
                game.turn + ' (' + year(game.turn) + ')');
  var x = 1, y = 2;
  Screen.putText(x, y++, 'Treasury: ' + civ.gold + ' gold   income ' +
                 signed(civ.income) + '/turn (building upkeep ' +
                 civ.maintenance + ')', COL_YELLOW, null);
  Screen.putText(x, y++, 'Rates: tax ' + civ.taxRate * 10 + '%  luxuries ' +
                 civ.luxRate * 10 + '%  science ' + sciRate(civ) * 10 +
                 '%  (max ' + maxRate(civ) * 10 + '% each)', COL_WHITE, null);
  Screen.putText(x, y++, 'Government: ' + government(civ).name, COL_WHITE, null);
  Screen.putText(x, y, civ.researching ?
    'Research: ' + TECH[civ.researching].name + '  ' + civ.scienceStored + '/' +
    researchCost(civ) + ' (+' + civ.sciencePerTurn + '/turn)' :
    'Research: nothing', COL_CYAN, null);
  y += 2;

  /* Cities */
  Screen.putText(x, y++, padRight('City', 16) + padLeft('size', 5) +
                 padLeft('food', 6) + padLeft('shld', 6) + padLeft('trade', 6) +
                 '  producing', COL_GRAY, null);
  var maxRows = SCREEN_HEIGHT_TILES - 3 - y;
  var cities = game.ownCities(this.me);
  for (var k = 0; k < cities.length; k++) {
    if (k >= maxRows) {
      Screen.putText(x, y, '... and ' + (cities.length - k) + ' more', COL_GRAY,
                     null);
      break;
    }
    var c = cities[k], t = turnsToComplete(c);
    Screen.putText(x, y++, padRight(truncate(c.name, 15), 16) +
                   padLeft(c.size, 5) + padLeft(signed(c.report.foodSurplus), 6) +
                   padLeft(signed(c.report.shieldSurplus), 6) +
                   padLeft(c.report.trade - c.report.corruption, 6) + '  ' +
                   truncate(prodName(c.production), 22) + ' (' +
                   (t === null ? '-' : t) + ')', COL_WHITE, null);
  }
  if (cities.length === 0) Screen.putText(x, y, '(no cities)', COL_GRAY, null);

  /* Technologies */
  var tx = 70, ty = 2;
  Screen.putText(tx, ty++, 'Technologies (' + civ.techs.length + '):', COL_GRAY,
                 null);
  var names = civ.techs.map(function (t) { return TECH[t].name; });
  wrapWords(names, ', ', SCREEN_WIDTH_TILES - tx - 2).slice(0, 10)
    .forEach(function (line) {
      Screen.putText(tx + 1, ty++, line, COL_CYAN, null);
    });
  ty++;

  /* Wonders */
  Screen.putText(tx, ty++, 'Wonders of the world:', COL_GRAY, null);
  if (game.worldWonders.length === 0)
    Screen.putText(tx + 1, ty, '(none yet)', COL_GRAY, null);
  var ship = civ.spaceship;
  var showShip = wonderBuilt(game, 'ApolloProgram') || ship.structurals > 0;
  var shipRows = showShip ? 7 : 0;
  game.worldWonders.forEach(function (w) {
    if (ty >= SCREEN_HEIGHT_TILES - 4 - shipRows) return;
    var place = game.cityById(w.city);
    var name = place && (place.owner === self.me || self.known(place.pos)) ?
               place.name : '?';
    Screen.putText(tx + 1, ty++, truncate(WONDER[w.wonder].name + ' - ' + name +
                   ' (' + game.tribeName(w.owner) + ')',
                   SCREEN_WIDTH_TILES - tx - 2),
                   tribeBg(game.civs[w.owner].tribe), null);
  });

  /* Spaceship */
  ty++;
  if (showShip) {
    Screen.putText(tx, ty++, 'Spaceship:', COL_GRAY, null);
    SPACE_PARTS.forEach(function (p) {
      Screen.putText(tx + 1, ty++, padRight(p.name, 18) + shipCount(ship, p.id),
                     COL_WHITE, null);
    });
    var problem = launchProblem(ship), status;
    if (ship.arrival !== null) status = 'In flight: lands ' + year(ship.arrival);
    else if (problem) status = 'Not ready: ' + problem;
    else status = 'Ready: `a` launches it (' +
                  travelTurns(ship, hasTech(civ, 'FusionPower')) +
                  ' turns to Alpha Centauri)';
    Screen.putHighlighted(tx + 1, ty, status, COL_CYAN, COL_GRAY,
                          COL_LIGHTGREEN, null);
  }

  this.putLastMessage();
  this.putCommands('`x` more tax `l` more luxuries `s` more science ' +
                   '`t` research `g` government `p` powergraph `v` cities `a` launch spaceship `Esc` back');
};

/*** Game setup ***/

UI.openSetup = function () {
  var t = TRIBES[randInt(0, TRIBES.length)];
  this.game = null;
  Music.play(null);
  this.gameOver = null;
  this.myTurn = false;
  this.setup = {tribe: t.id, leader: t.leader, leaderFresh: true, field: 0,
                nplayers: 5, lo: 3, hi: MAX_PLAYERS};
  this.situation = 'Setup';
  this.draw();
};

UI.handleSetupKey = function (p) {
  var f = this.setup, d = keypadDirection(p);
  switch (p.key) {
    case 'Enter':
      var leader = f.leader.trim() || TRIBE[f.tribe].leader;
      this.setup = null;
      this.situation = 'Waiting';
      this.draw();
      var self = this;
      /* Let the browser show the message before the world is made */
      setTimeout(function () { self.startGame(f.tribe, leader, f.nplayers); },
                 30);
      return;
    case 'Tab':
      f.field = (f.field + (p.shift ? 2 : 1)) % 3;
      break;
    case 'Backspace':
      if (f.field === 1) {
        if (f.leaderFresh) { f.leader = ''; f.leaderFresh = false; }
        else f.leader = f.leader.slice(0, -1);
      }
      break;
    default:
      if (f.field === 0 && d) {
        /* Tribes are shown by color: two per row */
        var k = TRIBES.findIndex(function (t) { return t.id === f.tribe; });
        var rows = TRIBES.length / 2;
        var row = Math.floor(k / 2), col = k % 2;
        if (d[0] !== 0) col = ((col + d[0]) % 2 + 2) % 2;
        if (d[1] !== 0) row = ((row + d[1]) % rows + rows) % rows;
        f.tribe = TRIBES[2 * row + col].id;
        if (f.leaderFresh) f.leader = TRIBE[f.tribe].leader;
      } else if (f.field === 2 && d) {
        var delta = d[0] !== 0 ? d[0] : -d[1];
        f.nplayers = Math.min(Math.max(f.nplayers + delta, f.lo), f.hi);
      } else if (f.field === 1 && d && d[0] === 0) {
        f.field = ((f.field + d[1]) % 3 + 3) % 3;
      } else if (f.field === 1 && p.text && /^[\x20-\x7e]$/.test(p.text)) {
        if (f.leaderFresh) { f.leader = ''; f.leaderFresh = false; }
        if (f.leader.length < PROMPT_MAX_LEN) f.leader += p.text;
      } else if (f.field === 2 && p.text && /^[0-9]$/.test(p.text)) {
        var n = +p.text;
        if (n >= f.lo && n <= f.hi) f.nplayers = n;
      } else if (d && d[0] === 0) {
        f.field = ((f.field + d[1]) % 3 + 3) % 3;
      }
  }
  this.draw();
};

UI.drawSetup = function () {
  var f = this.setup;
  if (!f) return;
  this.putTitle(0, 'A NEW CIVILIZATION');
  var focus = function (field) { return f.field === field ? COL_HEADING : COL_WHITE; };
  var y = 2;
  Screen.putText(2, y, 'Choose your civilization:', focus(0), null);
  y += 2;
  TRIBES.forEach(function (t, k) {
    var x = 6 + (k % 2) * 22, yy = y + Math.floor(k / 2);
    Screen.putChar(x, yy, 219, t.bg, null);
    var label = ' ' + padRight(t.name, 14);
    if (t.id === f.tribe) Screen.putText(x + 2, yy, label, tribeFg(t.id), t.bg);
    else Screen.putText(x + 2, yy, label, COL_WHITE, null);
  });
  y += TRIBES.length / 2 + 2;

  Screen.putText(2, y, 'Your name, leader of the people:', focus(1), null);
  var name = f.leader + (f.field === 1 && !this.blinking ? '_' : '');
  Screen.putText(36, y, name, COL_CYAN,
                 f.field === 1 && f.leaderFresh ? COL_BLUE : null);
  y += 2;

  Screen.putText(2, y, 'Number of civilizations (' + f.lo + '-' + f.hi + '):',
                 focus(2), null);
  Screen.putText(36, y, '< ' + f.nplayers + ' >', COL_CYAN, null);
  y += 2;
  var text = 'You will lead the ' + TRIBE[f.tribe].name + ' as ' +
    (f.leader.trim() || TRIBE[f.tribe].leader) + ', against ' +
    (f.nplayers - 1) + ' rivals chosen at random among the other colors. ' +
    'Win by conquering every other civilization, or by being the first to ' +
    'land a spaceship on Alpha Centauri.';
  wrapText(text, 90).forEach(function (line) {
    Screen.putText(2, y++, line, COL_DIM, null);
  });
  y++;
  [
    'Everything is played with the keyboard. Once the game starts, `?` or `F1`',
    'opens the civilopedia, which explains the rules and lists every key.',
    'Each civilization has its own music: `F3` turns it off (it is now ' +
      (Music.on ? 'on' : 'off') + ').',
    'The game is saved in this browser at the start of each of your turns.'
  ].forEach(function (line) {
    Screen.putHighlighted(2, y++, line, COL_DIM, COL_DIM, COL_LIGHTGREEN, null);
  });

  this.putCommands('`Tab` next field  `arrows` choose  type the leader\'s ' +
                   'name (`Backspace` erases)  `Enter` start the game');
};

UI.drawWaiting = function () {
  Screen.putText(2, 2, 'Creating the world...', COL_WHITE, null);
};

/*** Resuming a saved game ***/

UI.openResume = function (data) {
  this.resumeData = data;
  this.situation = 'Resume';
  this.draw();
};

UI.handleResumeKey = function (p) {
  if (p.key === 'c' || p.key === 'Enter') {
    var data = this.resumeData;
    this.resumeData = null;
    try {
      this.restore(data);
    } catch (err) {
      this.deleteSave();
      this.openSetup();
    }
  } else if (p.key === 'n') {
    this.resumeData = null;
    this.openSetup();
  }
};

UI.drawResume = function () {
  var d = this.resumeData, civ = d.civs[0];
  this.putTitle(0, 'WELCOME BACK');
  var cities = d.cities.filter(function (c) { return c.owner === 0; }).length;
  Screen.putText(4, 4, 'There is a saved game in this browser:', COL_WHITE, null);
  Screen.putText(6, 6, civ.leader + ' of the ' + TRIBE[civ.tribe].name + ', ' +
                 year(d.turn) + ' (turn ' + d.turn + '), ' + cities +
                 ' cities, ' + d.civs.length + ' civilizations.',
                 tribeBg(civ.tribe), null);
  Screen.putHighlighted(4, 9, '`c` or `Enter`: continue it', COL_WHITE,
                        COL_GRAY, COL_LIGHTGREEN, null);
  Screen.putHighlighted(4, 10, '`n`: start a new game (the saved one is ' +
                        'replaced when the new one is saved)', COL_WHITE,
                        COL_GRAY, COL_LIGHTGREEN, null);
  this.putCommands('`c` continue  `n` new game');
};

/*** The city name prompt ***/

UI.askCityName = function (unitId) {
  this.prompt = {title: 'Name of the new city:',
                 text: this.game.nextCityName(this.me), fresh: true,
                 unit: unitId, back: this.situation};
  this.situation = 'Prompt';
  this.draw();
};

UI.handlePromptKey = function (p) {
  var pr = this.prompt;
  if (!pr) return;
  switch (p.key) {
    case 'Escape':
      this.situation = pr.back;
      this.prompt = null;
      this.draw();
      return;
    case 'Backspace':
      if (pr.fresh) { pr.text = ''; pr.fresh = false; }
      else pr.text = pr.text.slice(0, -1);
      break;
    case 'Enter':
      var name = pr.text.trim() || this.game.nextCityName(this.me);
      var game = this.game, me = this.me;
      this.situation = pr.back;
      this.prompt = null;
      this.selected = pr.unit;
      this.unitCommand(function (id) { return game.buildCity(me, id, name); });
      return;
    default:
      if (p.text && /^[\x20-\x7e]$/.test(p.text)) {
        if (pr.fresh) { pr.text = ''; pr.fresh = false; }
        if (pr.text.length < PROMPT_MAX_LEN) pr.text += p.text;
      }
  }
  this.draw();
};

UI.drawPrompt = function () {
  var pr = this.prompt;
  if (!pr) return;
  var left = 30, top = 11, width = 50, height = 5;
  Screen.rect(left * CHAR_WIDTH - 2, top * CHAR_HEIGHT - 2,
              width * CHAR_WIDTH + 4, height * CHAR_HEIGHT + 4, COL_GRAY);
  Screen.rect(left * CHAR_WIDTH, top * CHAR_HEIGHT, width * CHAR_WIDTH,
              height * CHAR_HEIGHT, COL_DARKBLUE);
  Screen.putText(left + 2, top + 1, pr.title, COL_WHITE, null);
  Screen.putText(left + 2, top + 3, pr.text, COL_YELLOW,
                 pr.fresh ? COL_BLUE : null);
  if (!this.blinking)
    Screen.putChar(left + 2 + pr.text.length, top + 3, 95, COL_YELLOW, null);
  this.putCommands('type a name  `Backspace` erase  `Enter` accept  ' +
                   '`Esc` cancel');
};

/*** Alert: a city has finished an improvement or a wonder ***/

/* After a greeting, the game goes on; otherwise any of these keys goes to
 * the city, to choose what it builds next */
UI.handleAlertKey = function (p) {
  if (['Enter', ' ', 'Escape'].indexOf(p.key) < 0) return;
  if (this.alert.greet !== undefined) return this.nextAlert();
  var id = this.alert.city;
  this.openCityView(id);
  this.openProductionMenu(id);
};

/* A leader introduces themselves */
UI.drawGreeting = function () {
  var game = this.game, civ = game.civs[this.alert.greet];
  var width = 64, top = 2, left = Math.floor((MAP_WIDTH_TILES - width) / 2);
  var lines = wrapText('"' + GREETINGS[civ.tribe] + '"', width - 6);
  var height = lines.length + 6;
  Screen.rect(left * CHAR_WIDTH - 4, top * CHAR_HEIGHT - 4,
              width * CHAR_WIDTH + 8, height * CHAR_HEIGHT + 8,
              tribeBg(civ.tribe));
  Screen.rect(left * CHAR_WIDTH, top * CHAR_HEIGHT, width * CHAR_WIDTH,
              height * CHAR_HEIGHT, COL_DARKBLUE);
  Screen.putText(left + 3, top + 1, civ.leader + ', leader of the ' +
                 game.tribeName(civ.id) + ':', tribeBg(civ.tribe), null);
  lines.forEach(function (line, k) {
    Screen.putText(left + 3, top + 3 + k, line, COL_WHITE, null);
  });
  Screen.putHighlighted(left + 3, top + height - 2, '`Enter`: continue',
                        COL_GRAY, COL_GRAY, COL_LIGHTGREEN, null);
};

UI.drawAlert = function () {
  if (this.alert.greet !== undefined) return this.drawGreeting();
  var city = this.game.cityById(this.alert.city), prod = this.alert.prod;
  var wonder = prod.kind === 'wonder';
  var title = wonder ? '* WONDER OF THE WORLD *' : 'CITY IMPROVEMENT';
  var text = city.name + (wonder ? ' completes ' + theWonder(prod.id) :
                          ' builds ' + prodName(prod)) + '.';
  var more = this.alerts.length;
  var width = Math.max(text.length, prodInfo(prod).effect.length, 46) + 6;
  var height = 9, top = 3;
  var left = Math.floor((MAP_WIDTH_TILES - width) / 2);
  var center = function (j, s, fg) {
    Screen.putText(left + Math.floor((width - s.length) / 2), top + j, s, fg,
                   null);
  };
  Screen.rect(left * CHAR_WIDTH - 4, top * CHAR_HEIGHT - 4,
              width * CHAR_WIDTH + 8, height * CHAR_HEIGHT + 8,
              wonder ? COL_YELLOW : COL_WHITE);
  Screen.rect(left * CHAR_WIDTH, top * CHAR_HEIGHT, width * CHAR_WIDTH,
              height * CHAR_HEIGHT, COL_DARKBLUE);
  center(1, title, COL_HEADING);
  center(3, text, COL_WHITE);
  center(4, prodInfo(prod).effect, COL_GRAY);
  var hint = 'Enter: choose what to build next';
  Screen.putHighlighted(left + Math.floor((width - hint.length) / 2), top + 6,
                        '`Enter`: choose what to build next', COL_WHITE,
                        COL_GRAY, COL_LIGHTGREEN, null);
  if (more > 0) center(7, '(' + more + ' more after this)', COL_GRAY);
};

/*** Message log ***/

UI.openLog = function () {
  if (this.situation === 'MessageLog') return;
  this.logReturn = this.situation;
  this.logScroll = 0;
  this.situation = 'MessageLog';
  this.draw();
};

UI.handleLogKey = function (p) {
  var page = SCREEN_HEIGHT_TILES - 4;
  switch (p.key) {
    case 'Escape': case 'o': case 'Enter':
      this.situation = this.logReturn;
      break;
    case 'ArrowUp': case 'k': this.logScroll++; break;
    case 'ArrowDown': case 'j': this.logScroll = Math.max(this.logScroll - 1, 0);
      break;
    case 'PageUp': this.logScroll += page; break;
    case 'PageDown': this.logScroll = Math.max(this.logScroll - page, 0); break;
    case 'Home': this.logScroll = 1e9; break;
    case 'End': this.logScroll = 0; break;
    default:
      if (p.code === 'Numpad8') this.logScroll++;
      if (p.code === 'Numpad2') this.logScroll = Math.max(this.logScroll - 1, 0);
  }
  this.draw();
};

UI.drawLog = function () {
  var msgs = this.messages();
  this.putTitle(0, 'MESSAGES  (' + msgs.length + ' in all, newest at the ' +
                'bottom)');
  var width = SCREEN_WIDTH_TILES - 4, lines = [];
  var firstNumber = this.messageCount() - msgs.length;
  var self = this;
  msgs.forEach(function (m, k) {
    var recent = firstNumber + k >= self.turnFirstMessage;
    wrapText(m, width).forEach(function (line, n) {
      lines.push([(n === 0 ? '- ' : '  ') + line, recent]);
    });
  });
  var rows = SCREEN_HEIGHT_TILES - 3;
  var maxScroll = Math.max(lines.length - rows, 0);
  this.logScroll = Math.min(this.logScroll, maxScroll);
  var end = lines.length - this.logScroll, start = Math.max(end - rows, 0);
  for (var k = start; k < end; k++)
    Screen.putText(1, 2 + k - start, lines[k][0],
                   lines[k][1] ? COL_WHITE : COL_DIM, null);
  if (lines.length === 0)
    Screen.putText(1, 2, '(no messages yet)', COL_DIM, null);
  this.putCommands('`Up`/`Down` scroll  `PgUp`/`PgDn` page  `Home`/`End` ' +
                   'oldest/newest  `Esc` back   (white: this turn)');
};

/*** End of the game ***/

UI.drawGameOver = function () {
  var go = this.gameOver, civ = this.civ(), game = this.game;
  this.putTitle(0, 'THE END OF THE GAME');
  var y = 6;
  Screen.putText(10, y, go.won ? 'Congratulations, ' + civ.leader + '!' :
                 'Your civilization has been surpassed.', COL_HEADING, null);
  y += 2;
  wrapText(go.how, 100).forEach(function (line) {
    Screen.putText(10, y++, line, COL_WHITE, null);
  });
  y += 2;
  Screen.putText(10, y, year(game.turn) + ': ' + game.ownCities(this.me).length +
                 ' cities, ' + civ.techs.length + ' technologies, ' + civ.gold +
                 ' gold.', COL_GRAY, null);
  this.putCommands('`p` powergraph  `Esc` look at the map  `n` new game');
};

UI.handleGameOverKey = function (p) {
  if (p.key === 'n') this.openSetup();
  else if (p.key === 'p') this.openPower();
  else if (p.key === 'Escape') {
    this.situation = 'ViewingMap';
    this.draw();
  }
};
