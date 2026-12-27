/* The human player's client: map view, unit control and turn flow. The
 * other screens (city, menus, empire, dialogs, help) are in views.js and
 * help.js. */

var MAP_WIDTH = 128, MAP_HEIGHT = 64;
/* The part of the screen that shows the map, in cells: a frame goes around it,
 * and the messages and the status are below */
var VIEW_LEFT = 1, VIEW_TOP = 1;
var VIEW_COLS = MAP_WIDTH_TILES - 2, VIEW_ROWS = MAP_HEIGHT_TILES - 5;
var INFO_MAX_UNITS = 5;
var PAUSE_AFTER_MOVE_MS = 500;
var ATTACK_FRAMES = 8, ATTACK_FRAME_MS = 25;
var BLINKING_PERIOD_MS = 200;
var SAVE_KEY = 'civjs-save-v2';
var OLD_SAVE_KEY = 'civjs-save-v1';   /* Before the tables of Civ 1 */

var ATTACK_CHRS = [124, 47, 45, 92];
var RIVER_CHRS = [
  0xf8, 0xc4, 0xc4, 0xc4, 0xb3, 0xd9, 0xc0, 0xc1,
  0xb3, 0xbf, 0xda, 0xc2, 0xb3, 0xb4, 0xc3, 0xc5
];
/* Railroads: the same, with double lines */
var RAIL_CHRS = [
  0xfe, 0xcd, 0xcd, 0xcd, 0xba, 0xbc, 0xc8, 0xca,
  0xba, 0xbb, 0xc9, 0xcb, 0xba, 0xb9, 0xcc, 0xce
];

var UI = {
  game: null,
  me: 0,
  ais: [],
  situation: 'Uninitialized',
  cx: 0, cy: 0,                 /* Cursor on the map */
  vx: 0, vy: 0,                 /* Center of the map view */
  selected: null,               /* Selected unit id */
  waiting: null,                /* The one that waited for orders when we went
                                 * to look at others with Tab, or null */
  blinking: false,
  attacking: null,              /* Frame of the attack animation */
  myTurn: false,
  endOfTurn: false,
  lockedUntil: 0,               /* Keys are ignored until then */
  animations: [],               /* Pending attack animations */
  turnFirstMessage: 0,          /* Message count when our turn began */

  alerts: [],                   /* Cities that finished a building: news to
                                 * show one by one: {city, prod} */
  alert: null,                  /* The one being shown */
  alertDone: null,              /* What goes on after them, in mid-turn */
  alertCursor: null,            /* Where the cursor was before them */
  terrainReturn: 'ViewingMap',

  viewCity: null,
  cityReturn: 'ViewingMap',
  cityCursor: [0, 0],
  menu: null,
  menuReturn: 'ViewingMap',
  setup: null,
  prompt: null,
  helpPage: 0,
  helpReturn: 'ViewingMap',
  logScroll: 0,
  logReturn: 'ViewingMap',
  gameOver: null
};

/*** What the player sees ***/

UI.civ = function () { return this.game.civs[this.me]; };

UI.known = function (pos) { return this.game.civs[this.me].known[pos]; };

UI.terrainAt = function (pos) {
  return this.known(pos) ? this.game.map.tiles[pos] : {type: 'Unknown'};
};

UI.visibleUnits = function () {
  var self = this;
  return this.game.units.filter(function (u) {
    return u.owner === self.me || self.known(u.pos);
  });
};

UI.visibleCities = function () {
  var self = this;
  return this.game.cities.filter(function (c) {
    return c.owner === self.me || self.known(c.pos);
  });
};

UI.unitsAt = function (pos) {
  return this.visibleUnits().filter(function (u) { return u.pos === pos; });
};

UI.cursorPos = function () { return this.game.map.idx(this.cx, this.cy); };

UI.ownCities = function () {
  return this.game.ownCities(this.me).map(function (c) { return c.id; });
};

UI.messages = function () { return this.civ().messages; };

UI.messageCount = function () { return this.civ().messageCount || 0; };

UI.addMessage = function (text) { this.game.notify(this.me, text); };

UI.selectedUnit = function () {
  return this.selected === null ? null : this.game.unitById(this.selected);
};

/* Our city closest to the cursor (the map wraps around), or null */
UI.closestCity = function () {
  var map = this.game.map, pos = this.cursorPos(), best = null, bd = 0;
  this.game.ownCities(this.me).forEach(function (c) {
    var d = map.delta(pos, c.pos), dd = d[0] * d[0] + d[1] * d[1];
    if (best === null || dd < bd) { best = c; bd = dd; }
  });
  return best;
};

/*** Drawing ***/

UI.draw = function () {
  if (this.situation === 'Uninitialized') return;
  Screen.clear();
  switch (this.situation) {
    case 'ViewingMap': case 'CurrentUnitActions': case 'TerrainView':
      this.drawMapView();
      break;
    case 'Alert': this.drawMapView(); this.drawAlert(); break;
    case 'CityView': this.drawCityView(); break;
    case 'EmpireView': this.drawEmpire(); break;
    case 'Power': this.drawPower(); break;
    case 'Setup': this.drawSetup(); break;
    case 'Resume': this.drawResume(); break;
    case 'Waiting': this.drawWaiting(); break;
    case 'Prompt':
      if (this.prompt.back === 'CityView') this.drawCityView();
      else this.drawMapView();
      this.drawPrompt();
      break;
    case 'Help': this.drawHelp(); break;
    case 'MessageLog': this.drawLog(); break;
    case 'GameOver': this.drawGameOver(); break;
    case 'Menu':
      if (this.menuReturn === 'CityView') this.drawCityView();
      else if (this.menuReturn === 'EmpireView') this.drawEmpire();
      else this.drawMapView();
      this.drawMenu();
      break;
  }
  Screen.flip();
};

/* Map coordinates of a screen cell of the view, or null beyond the poles */
UI.screenToMap = function (i, j) {
  var map = this.game.map;
  var x = this.vx - Math.floor(VIEW_COLS / 2) + i - VIEW_LEFT;
  var y = this.vy - Math.floor(VIEW_ROWS / 2) + j - VIEW_TOP;
  if (y < 0 || y >= map.height) return null;
  return map.idx(((x % map.width) + map.width) % map.width, y);
};

UI.mapToScreen = function (pos) {
  var map = this.game.map;
  var x0 = this.vx - Math.floor(VIEW_COLS / 2);
  var y0 = this.vy - Math.floor(VIEW_ROWS / 2);
  var i = (((map.xOf(pos) - x0) % map.width) + map.width) % map.width;
  var j = map.yOf(pos) - y0;
  if (i >= VIEW_COLS || j < 0 || j >= VIEW_ROWS) return null;
  return [VIEW_LEFT + i, VIEW_TOP + j];
};

UI.drawMapView = function () {
  var self = this, map = this.game.map;

  /* The bare terrain: no cities, units, roads or works on the land */
  var bare = this.situation === 'TerrainView';
  var cities = bare ? [] : this.visibleCities(), cityTiles = {};
  cities.forEach(function (c) { cityTiles[c.pos] = true; });
  for (var i = VIEW_LEFT; i < VIEW_LEFT + VIEW_COLS; i++)
    for (var j = VIEW_TOP; j < VIEW_TOP + VIEW_ROWS; j++) {
      var pos = this.screenToMap(i, j);
      if (pos === null) continue;
      this.putTerrain(i, j, pos, bare);
      if (!bare) this.putRoad(i, j, pos, cityTiles);
    }

  cities.forEach(function (c) {
    var s = self.mapToScreen(c.pos);
    if (s) self.putCityName(s[0], s[1], c);
  });
  /* Ships hide what they carry */
  var game = this.game, shown = bare ? [] : this.visibleUnits();
  shown.filter(function (u) { return game.aboard(u); })
       .concat(shown.filter(function (u) { return !game.aboard(u); }))
       .forEach(function (u) {
         if (u.id !== self.selected) self.drawUnit(u);
       });
  cities.forEach(function (c) {
    var s = self.mapToScreen(c.pos);
    if (s) self.putCity(s[0], s[1], c);
  });
  var sel = this.selectedUnit();
  if (sel && !bare) this.drawUnit(sel);

  this.putCursorIndicator();
  if (this.attacking !== null) this.putAttackIndicator(this.attacking);

  this.putFrame();
  this.drawLittleMap();
  this.putInfo();
};

UI.putFrameChar = function (i, j) {
  Screen.putChar(i, j, 177, COL_FRAME, COL_FRAME_BG);
};

/* A gray frame around the map and another around the panel, with a title */
UI.putFrame = function () {
  var right = SCREEN_WIDTH_TILES - 1, middle = MAP_WIDTH_TILES - 1, k;
  var under = VIEW_TOP + VIEW_ROWS, bottom = SCREEN_HEIGHT_TILES - 1;
  for (k = 0; k <= right; k++) this.putFrameChar(k, 0);
  for (k = 0; k < middle; k++) this.putFrameChar(k, under);
  for (k = 1; k < under; k++) this.putFrameChar(0, k);
  for (k = 1; k <= bottom; k++) {
    this.putFrameChar(middle, k);
    this.putFrameChar(right, k);
  }
  for (k = middle + 1; k < right; k++) this.putFrameChar(k, bottom);
  var title = ' ' + this.game.tribeName(this.me) + ', ' + year(this.game.turn) + ' ';
  Screen.putText(Math.floor((MAP_WIDTH_TILES - title.length) / 2), 0, title,
                 COL_BLACK, COL_TITLE_BG);
};

UI.drawLittleMap = function () {
  var map = this.game.map;
  var x0 = MAP_WIDTH_TILES * CHAR_WIDTH + 5, y0 = CHAR_HEIGHT + 3;
  Screen.rect(x0 - 1, y0 - 1, map.width + 2, map.height + 2, COL_GRAY);
  var colors = [];
  for (var y = 0; y < map.height; y++)
    for (var x = 0; x < map.width; x++) {
      var pos = map.idx(x, y);
      colors.push(!this.known(pos) ? COL_BLACK :
                  map.tiles[pos].type === 'Ocean' ? COL_BLUE : COL_GREEN);
    }
  Screen.bitmap(x0, y0, map.width, map.height, colors);
  /* Viewport */
  var w = map.width, vdx = VIEW_COLS, vdy = VIEW_ROWS;
  var vx0 = ((this.vx - Math.floor(vdx / 2)) % w + w) % w;
  var vx1 = (vx0 + vdx) % w;
  var top = this.vy - Math.floor(vdy / 2);
  var vy0 = Math.max(0, top), vy1 = Math.min(map.height, top + vdy);
  var vxx0 = x0 + vx0, vxx1 = x0 + vx1, vyy0 = y0 + vy0, vyy1 = y0 + vy1;
  Screen.rectCoords(vxx0, vyy0, vxx0, vyy1, COL_WHITE);
  Screen.rectCoords(vxx1, vyy0, vxx1, vyy1, COL_WHITE);
  if (vx0 < vx1) {
    Screen.rectCoords(vxx0, vyy0, vxx1, vyy0, COL_WHITE);
    Screen.rectCoords(vxx0, vyy1, vxx1, vyy1, COL_WHITE);
  } else {
    var x1 = x0 + w;
    Screen.rectCoords(x0, vyy0, vxx1, vyy0, COL_WHITE);
    Screen.rectCoords(vxx0, vyy0, x1, vyy0, COL_WHITE);
    Screen.rectCoords(x0, vyy1, vxx1, vyy1, COL_WHITE);
    Screen.rectCoords(vxx0, vyy1, x1, vyy1, COL_WHITE);
  }
};

UI.terrainGlyph = function (tr) {
  switch (tr.type) {
    case 'Ocean': return [247, COLT_BLUE];
    case 'Grassland': return tr.special ? [4, COLT_LIGHTGREEN]
                                        : [249, COLT_LIGHTGREEN];
    case 'Desert': return [247, COLT_YELLOW];
    case 'Plains': return [250, COLT_LIGHTGREEN];
    case 'Forest': return [6, COLT_LIGHTGREEN];
    case 'Hills': return [239, COLT_LIGHTGREEN];
    case 'Mountains': return [127, COLT_LIGHTGRAY];
    case 'Tundra': return [249, COLT_LIGHTCYAN];
    case 'Glacier': return [176, COLT_LIGHTCYAN];
    case 'Swamp': return [244, COLT_BROWN];
    case 'Jungle': return [5, COLT_GREEN];
    default: return [32, COL_WHITE];
  }
};

UI.putTerrain = function (i, j, pos, bare) {
  var tr = this.terrainAt(pos), g = this.terrainGlyph(tr);
  /* Terrain improvements tint the background */
  var bg = bare ? null : tr.mine ? [70, 45, 0] : tr.irrigation ? [0, 40, 70] : null;
  Screen.putChar(i, j, g[0], g[1], bg);
  this.putRiver(i, j, pos);
};

UI.riverAt = function (pos, dx, dy) {
  var j = this.game.map.wrap(pos, dx, dy);
  return j >= 0 && this.known(j) && this.game.map.isRiver(pos, dx, dy);
};

UI.putRiver = function (i, j, pos) {
  if (!this.riverAt(pos, 0, 0)) return;
  var k = 0;
  if (this.riverAt(pos, -1, 0)) k += 1;
  if (this.riverAt(pos, 1, 0)) k += 2;
  if (this.riverAt(pos, 0, -1)) k += 4;
  if (this.riverAt(pos, 0, 1)) k += 8;
  Screen.putChar(i, j, RIVER_CHRS[k], COLT_LIGHTCYAN, null);
};

/* Roads and railroads are lines joining neighboring tiles that have them
 * (cities count as both) */
UI.putRoad = function (i, j, pos, cities) {
  var tr = this.terrainAt(pos), map = this.game.map, self = this;
  if (!tr.road || cities[pos]) return;
  var rail = tr.rail;
  var joins = function (dx, dy) {
    var c = map.wrap(pos, dx, dy);
    if (c < 0) return false;
    var t = self.terrainAt(c);
    return !!cities[c] || !!(rail ? t.rail : t.road);
  };
  var k = 0;
  if (joins(-1, 0)) k += 1;
  if (joins(1, 0)) k += 2;
  if (joins(0, -1)) k += 4;
  if (joins(0, 1)) k += 8;
  var chr;
  if (k > 0) chr = rail ? RAIL_CHRS[k] : RIVER_CHRS[k];
  else {
    /* Only diagonal neighbors, or none */
    var slash = joins(1, -1) || joins(-1, 1);
    var backslash = joins(-1, -1) || joins(1, 1);
    chr = slash && backslash ? 88 : slash ? 47 : backslash ? 92 :
          rail ? 0xfe : 0xf9;
  }
  Screen.putChar(i, j, chr, rail ? COL_RAIL : COL_ROAD, null);
};

UI.drawUnit = function (u) {
  var s = this.mapToScreen(u.pos);
  if (s) this.putUnit(s[0], s[1], u);
};

UI.putUnit = function (i, j, u) {
  var tribe = this.game.civs[u.owner].tribe;
  if (u.id === this.selected && this.selectedUnitHidden()) {
    Screen.putChar(i, j, 32, null, tribeBg(tribe));
    return;
  }
  var fg = u.owner === this.me && u.orders !== 'None' ? COL_GRAY
                                                      : tribeFg(tribe);
  Screen.putChar(i, j, UNIT[u.type].glyph.charCodeAt(0), fg, tribeBg(tribe));
};

UI.putCity = function (i, j, c) {
  var tribe = this.game.civs[c.owner].tribe;
  var chr = c.size < 10 ? 48 + c.size : 35;
  Screen.putChar(i, j, chr, tribeFg(tribe), tribeBg(tribe));
};

UI.putCityName = function (i, j, c) {
  if (j + 1 >= VIEW_TOP + VIEW_ROWS) return;
  var tribe = this.game.civs[c.owner].tribe;
  var start = Math.max(i - Math.floor(c.name.length / 2), VIEW_LEFT);
  for (var k = 0; k < c.name.length; k++) {
    if (start + k >= VIEW_LEFT + VIEW_COLS) break;
    Screen.putChar(start + k, j + 1, c.name.charCodeAt(k), tribeBg(tribe),
                   COL_BLACK);
  }
};

UI.putCursorIndicator = function () {
  var s = this.mapToScreen(this.cursorPos());
  if (!s) return;
  if (s[0] > VIEW_LEFT) Screen.putChar(s[0] - 1, s[1], 40, COL_RED, null);
  if (s[0] + 1 < VIEW_LEFT + VIEW_COLS) Screen.putChar(s[0] + 1, s[1], 41, COL_RED, null);
};

UI.putAttackIndicator = function (t) {
  var s = this.mapToScreen(this.cursorPos());
  if (s) Screen.putChar(s[0], s[1], ATTACK_CHRS[t % 4], COL_WHITE, COL_RED);
};

UI.putInfo = function () {
  var game = this.game, civ = this.civ(), self = this;
  var x0 = MAP_WIDTH_TILES + 2, xf = SCREEN_WIDTH_TILES - 2;
  var y = SCREEN_HEIGHT_TILES - 2;   /* Above the frame */
  var pos = this.cursorPos();

  Screen.putText(x0, y, this.describeCursor(), COL_WHITE, null);
  if (this.game.current >= 0 && !this.gameOver)
    Screen.putChar(xf, y, 220, tribeBg(game.civs[game.current].tribe), null);
  y--;
  Screen.putText(x0, y, describeTerrain(this.terrainAt(pos)), COL_WHITE, null);
  y--;
  var bare = this.situation === 'TerrainView';
  var city = bare ? null :
    this.visibleCities().filter(function (c) { return c.pos === pos; })[0];
  if (city)
    Screen.putText(x0, y, truncate(city.name + ' (' + game.tribeName(city.owner) +
                   ') size ' + city.size, xf - x0 + 1),
                   tribeBg(game.civs[city.owner].tribe), null);
  y--;
  var here = bare ? [] : this.unitsAt(pos);
  for (var k = 0; k < Math.min(here.length, INFO_MAX_UNITS); k++)
    Screen.putText(x0, y - INFO_MAX_UNITS + k,
                   truncate(this.describeUnit(here[k]), xf - x0 + 1),
                   COL_WHITE, null);
  if (here.length > INFO_MAX_UNITS)
    Screen.putText(x0, y - INFO_MAX_UNITS, '...', COL_WHITE, null);
  y -= INFO_MAX_UNITS + 2;
  if (this.myTurn && this.endOfTurn && !this.blinking)
    Screen.putText(x0, y, '(End of Turn)', COL_WHITE, null);
  else if (!this.myTurn && !this.gameOver && game.current !== this.me)
    Screen.putText(x0, y, 'The ' + game.tribeName(game.current) + '...',
                   tribeBg(game.civs[game.current].tribe), null);

  /* Civilization summary, below the little map */
  var width = xf - x0;
  y = Math.floor((game.map.height + 2) / CHAR_HEIGHT) + 2;
  var lines = [
    [game.tribeName(this.me) + '  Turn ' + game.turn + ' (' + year(game.turn) +
     ')', COL_WHITE],
    ['Government: ' + government(civ).name, COL_GRAY],
    ['Gold ' + civ.gold + ' (' + signed(civ.income) + '/turn)', COL_YELLOW],
    ['Tax ' + civ.taxRate * 10 + '% Lux ' + civ.luxRate * 10 + '% Sci ' +
     sciRate(civ) * 10 + '%', COL_GRAY],
    [civ.researching ? 'Researching: ' + TECH[civ.researching].name
                     : 'Researching: nothing (t)', COL_CYAN],
    ['  ' + civ.scienceStored + '/' + researchCost(civ) + ' (+' +
     civ.sciencePerTurn + '/turn)', COL_CYAN]
  ];
  lines.forEach(function (l) {
    Screen.putText(x0, y++, truncate(l[0], width), l[1], null);
  });
  var ship = civ.spaceship;
  if (ship.structurals + ship.components + ship.modules > 0) {
    var line = ship.arrival !== null ? 'Spaceship lands ' + year(ship.arrival) :
      'Spaceship ' + ship.structurals + '/' + ship.components + '/' +
      ship.modules + ' (e)';
    Screen.putText(x0, y, truncate(line, width), COL_WHITE, null);
  }

  this.putMessageBar();
  var yf = SCREEN_HEIGHT_TILES - 1;
  Screen.putHighlighted(0, yf - 1, this.describeSituation(), COL_WHITE,
                        COL_GRAY, COL_LIGHTGREEN, COL_BLACK);
  Screen.putHighlighted(0, yf, this.waitingUnit() ? this.describeCommands().replace('`Esc` map ', '') :
                        this.describeCommands(), COL_WHITE, COL_GRAY,
                        COL_LIGHTGREEN, COL_BLACK);
};

UI.describeCursor = function () { return '(' + this.cx + ',' + this.cy + ')'; };

/* The selected unit blinks while it waits for orders */
UI.selectedUnitHidden = function () {
  var u = this.selectedUnit();
  return this.situation === 'CurrentUnitActions' && this.blinking &&
         !!u && u.moves > 0;
};

UI.describeSituation = function () {
  switch (this.situation) {
    case 'ViewingMap': return 'MAP ' + this.describeCursor();
    case 'TerrainView': return 'TERRAIN ' + this.describeCursor();
    case 'CurrentUnitActions':
      var u = this.selectedUnit();
      if (!u) return 'UNIT';
      var d = this.describeUnit(u);
      if (this.selectedUnitHidden()) {
        /* Only the name blinks, with the unit */
        var name = UNIT[u.type].name;
        d = d.replace(name, repeat(' ', name.length));
      }
      var w = this.waitingUnit(), map = this.game.map;
      return 'UNIT ' + d + (w ? '   `Esc` back to ' + UNIT[w.type].name + ' (' +
                            map.xOf(w.pos) + ',' + map.yOf(w.pos) + ')' : '');
  }
  return '';
};

UI.describeCommands = function () {
  switch (this.situation) {
    case 'ViewingMap':
      return '`hjkl..` scroll `Tab` unit `v` city `z` terrain ' +
             '`e`mpire `p`ower `g`ov. `t`ech `o` log `?` help `Enter` end turn `Q`uit';
    case 'TerrainView':
      return '`hjklyubn`/arrows scroll (with shift, faster) `z` or `Esc` ' +
             'back to the full map `?` help';
    case 'CurrentUnitActions':
      var u = this.selectedUnit(), info = u && UNIT[u.type];
      if (info && info.sea)
        return '`hjklyubn`/arrows move ' +
               (info.capacity > 0 ? '`x` unload `s`entry ' : '`s`entry ') +
               '`Space` done `w`ait `Tab` next unit `D`isband `Esc` map `?` help';
      if (info && info.settler)
        return '`hjklyubn`/arrows move `c`ity `r`oad `i`rrigate `m`ine ' +
               '`s`entry `Space` done `w`ait `D`isband `Esc` map `?` help';
      if (info && info.trader)
        return '`hjklyubn`/arrows move (into a foreign city: trade) `H`elp ' +
               'wonder `s`entry `Space` done `Esc` map `?` help';
      if (info && info.diplomat)
        return '`hjklyubn`/arrows move (into a foreign city: steal) `s`entry ' +
               '`Space` done `w`ait `Esc` map `?` help';
      if (info && info.air)
        return '`hjklyubn`/arrows fly `s`entry `Space` done `w`ait `Tab` next ' +
               'unit `D`isband `Esc` map `?` help';
      return '`hjklyubn`/arrows move `f`ortify `s`entry (boards ships in ' +
             'port) `Space` done `w`ait `D`isband `Esc` map `?` help';
  }
  return '';
};

UI.describeUnit = function (u) {
  var info = UNIT[u.type];
  var s = (u.veteran ? 'Vet. ' : '') + info.name + ' ' + info.attack + '/' +
          info.defense + '/' + info.moves + ' m' + describeMoves(u);
  if (u.hp < MAX_HP) s += ' hp' + u.hp;
  if (info.capacity > 0 && u.owner === this.me)
    s += ' cargo ' + this.game.cargo(u).length + '/' + info.capacity;
  if (u.owner !== this.me) s += ' (' + this.game.tribeName(u.owner) + ')';
  else if (u.orders !== 'None') s += ' [' + ORDERS_TEXT[u.orders] + ']';
  return s;
};

/* The newest message, above the status bar of the map */
UI.putMessageBar = function () {
  var y = SCREEN_HEIGHT_TILES - 3;
  Screen.rect(0, y * CHAR_HEIGHT, (MAP_WIDTH_TILES - 1) * CHAR_WIDTH, CHAR_HEIGHT,
              COL_BLACK);
  var msgs = this.messages();
  var fresh = Math.min(this.messageCount() - this.turnFirstMessage, msgs.length);
  var hint = fresh > 1 ? ' (+' + (fresh - 1) + ' more) `o` log' : ' `o` log';
  var hintLen = hint.replace(/`/g, '').length;
  var width = MAP_WIDTH_TILES - 1, room = width - hintLen - 1;
  if (msgs.length > 0) {
    var m = msgs[msgs.length - 1];
    var text = m.length > room ? truncate(m, room - 3) + '...' : m;
    Screen.putText(0, y, text, fresh > 0 ? COL_YELLOW : COL_DIM, null);
  }
  Screen.putHighlighted(width - hintLen, y, hint, COL_DIM, COL_DIM,
                        COL_LIGHTGREEN, null);
};

/*** Turn flow ***/

UI.startGame = function (tribe, leader, nplayers) {
  var opponents = shuffle(TRIBES.filter(function (t) {
    return t.color !== TRIBE[tribe].color;
  }));
  /* One civilization of each other color */
  var colors = {}, chosen = [];
  opponents.forEach(function (t) {
    if (!colors[t.color] && chosen.length < nplayers - 1) {
      colors[t.color] = true;
      chosen.push(t);
    }
  });
  var setup = [{tribe: tribe, leader: leader, human: true}].concat(
    chosen.map(function (t) { return {tribe: t.id, leader: t.leader}; }));
  this.installGame(new Game(nplayers, MAP_WIDTH, MAP_HEIGHT, setup));
  this.advance();
};

UI.installGame = function (game) {
  var self = this;
  this.game = game;
  this.me = 0;
  this.ais = game.civs.map(function (c) {
    return c.human ? null : new AIPlayer(game, c.id);
  });
  this.selected = this.waiting = null;
  this.myTurn = false;
  this.endOfTurn = false;
  this.gameOver = null;
  this.animations = [];
  this.alerts = [];
  this.alert = this.alertDone = this.alertCursor = null;
  this.situation = 'ViewingMap';
  this.turnFirstMessage = this.messageCount();
  Music.play(this.civ().tribe);
  game.listeners = [function (e) { self.onGameEvent(e); }];
  var u = game.ownUnits(this.me)[0];
  if (u) this.centerOn(u.pos);
  else if (game.ownCities(this.me)[0]) this.centerOn(game.ownCities(this.me)[0].pos);
};

/* The cursor (cx, cy) is the tile described on the right; the view is
 * centered on (vx, vy). Centering moves both. */
UI.centerOn = function (pos) {
  this.cx = this.vx = this.game.map.xOf(pos);
  this.cy = this.vy = this.game.map.yOf(pos);
};

/* Columns and rows kept between a focused unit and the edges of the view */
var VIEW_MARGIN_X = 10, VIEW_MARGIN_Y = 3;

/* Moves the cursor to a position, and the view only if the position is
 * outside it or too close to its edges: going from unit to unit does not
 * shake the map */
UI.focusOn = function (pos) {
  var s = this.mapToScreen(pos);
  if (s && s[0] >= VIEW_LEFT + VIEW_MARGIN_X &&
      s[0] < VIEW_LEFT + VIEW_COLS - VIEW_MARGIN_X &&
      s[1] >= VIEW_TOP + VIEW_MARGIN_Y &&
      s[1] < VIEW_TOP + VIEW_ROWS - VIEW_MARGIN_Y) {
    this.cx = this.game.map.xOf(pos);
    this.cy = this.game.map.yOf(pos);
    return;
  }
  this.centerOn(pos);
};

UI.onGameEvent = function (e) {
  if (e.type === 'attack') {
    var involved = e.attacker.owner === this.me || e.defender.owner === this.me;
    if (involved && this.known(e.to)) this.animations.push(e.to);
  } else if (e.type === 'built' && e.owner === this.me) {
    this.alerts.push({city: e.city, prod: e.prod});
  }
};

/* Runs the computer players until it is our turn again */
UI.advance = function () {
  var self = this, game = this.game;
  if (this.checkGameOver()) return;
  var p = game.nextPlayer();
  if (this.checkGameOver()) return;
  if (p === null) return;
  if (p === this.me) {
    this.playAnimations(function () {
      if (!self.checkGameOver()) self.startTurn();
    });
    return;
  }
  this.ais[p].playTurn();
  this.meetCivs();
  this.draw();
  setTimeout(function () { self.advance(); }, 0);
};

UI.checkGameOver = function () {
  var game = this.game;
  if (this.gameOver) return true;
  if (game.winner !== null) {
    this.endGame(game.victory, game.winner === this.me);
    return true;
  }
  if (!this.civ().alive) {
    this.endGame('The ' + game.tribeName(this.me) + ' have been destroyed.',
                 false);
    return true;
  }
  return false;
};

UI.endGame = function (how, won) {
  this.gameOver = {how: how, won: won};
  this.myTurn = false;
  this.menu = null;
  this.prompt = null;
  this.alerts = [];
  this.alert = this.alertDone = this.alertCursor = null;
  this.situation = 'GameOver';
  this.deleteSave();
  this.draw();
};

UI.startTurn = function () {
  this.myTurn = true;
  this.endOfTurn = false;
  this.meetCivs();
  this.save();
  if (this.alerts.length > 0) this.startAlerts(null);
  else this.beginOrders();
};

/* Greetings from the civilizations we see for the first time */
UI.meetCivs = function () {
  var game = this.game, self = this;
  game.newContacts(this.me).forEach(function (a) {
    self.alerts.push(a);
    self.addMessage('We meet the ' + game.tribeName(a.greet) + ', led by ' +
                    game.civs[a.greet].leader + '.');
  });
};

/* Shows the pending alerts and then calls `done`, back where we were; by
 * default, the turn begins */
UI.startAlerts = function (done) {
  this.alertCursor = [this.cx, this.cy, this.vx, this.vy];
  var situation = this.situation, self = this;
  this.alertDone = done && function () {
    self.situation = situation;
    done();
  };
  this.nextAlert();
};

/* Shows the next alert (a finished building or wonder, or a greeting); after
 * the last one, the turn goes on */
UI.nextAlert = function () {
  this.menu = null;
  this.prompt = null;
  this.alert = this.alerts.shift() || null;
  if (this.alert) {
    if (this.alert.greet !== undefined) {
      if (!this.game.civs[this.alert.greet].alive) return this.nextAlert();
      this.centerOn(this.alert.pos);
    } else {
      var city = this.game.cityById(this.alert.city);
      if (!city || city.owner !== this.me) return this.nextAlert();
      this.centerOn(city.pos);
    }
    this.situation = 'Alert';
    this.draw();
    return;
  }
  if (this.alertCursor) {
    var c = this.alertCursor;
    this.cx = c[0]; this.cy = c[1]; this.vx = c[2]; this.vy = c[3];
    this.alertCursor = null;
  }
  var done = this.alertDone;
  this.alertDone = null;
  if (done) return done();
  this.situation = 'ViewingMap';
  this.beginOrders();
};

/* The units (and research, if there is none) wait for orders */
UI.beginOrders = function () {
  this.cityReturn = this.terrainReturn = 'CurrentUnitActions';
  this.waiting = null;
  this.selectNextNeedingOrders(false);
  if (this.selected !== null && this.situation === 'ViewingMap')
    this.situation = 'CurrentUnitActions';
  this.checkEndOfTurn();
  var civ = this.civ();
  if (civ.researching === null && availableResearch(civ).length > 0 &&
      this.situation !== 'Menu' && this.situation !== 'Prompt')
    this.openResearchMenu();
  this.draw();
};

UI.passTurn = function () {
  if (!this.myTurn || !this.endOfTurn) return;
  this.myTurn = false;
  /* What happens from now on is news for the next turn */
  this.turnFirstMessage = this.messageCount();
  this.advance();
};

UI.checkEndOfTurn = function () {
  var self = this;
  var eot = !this.game.ownUnits(this.me).some(needsOrders);
  if (eot) {
    this.endOfTurn = true;
    if (this.situation === 'CurrentUnitActions') this.situation = 'ViewingMap';
  }
};

/* Plays the attack animations collected so far, then goes on */
UI.playAnimations = function (then) {
  var self = this;
  if (this.animations.length === 0) {
    if (this.lockedUntil === Infinity) this.lockedUntil = 0;
    then();
    return;
  }
  var pos = this.animations.shift();
  var saved = [this.cx, this.cy, this.vx, this.vy];
  this.focusOn(pos);
  var frame = 0;
  this.blinking = false;
  var step = function () {
    if (frame < ATTACK_FRAMES) {
      self.attacking = frame++;
      self.draw();
      setTimeout(step, ATTACK_FRAME_MS);
      return;
    }
    self.attacking = null;
    self.cx = saved[0];
    self.cy = saved[1];
    self.vx = saved[2];
    self.vy = saved[3];
    self.playAnimations(then);
  };
  this.lockedUntil = Infinity;
  step();
};

UI.lock = function (ms, then) {
  var self = this;
  this.lockedUntil = Date.now() + ms;
  setTimeout(function () {
    self.lockedUntil = 0;
    then();
  }, ms);
};

/*** Units ***/

/* Before Tab selects another unit: remembers the one that waits for orders */
UI.rememberWaiting = function () {
  var u = this.selectedUnit();
  if (!this.waitingUnit() && u && u.owner === this.me && needsOrders(u))
    this.waiting = u.id;
};

/* That unit, while another one is selected and it still needs orders */
UI.waitingUnit = function () {
  var u = this.waiting === null || this.waiting === this.selected ? null :
          this.game.unitById(this.waiting);
  return u && u.owner === this.me && needsOrders(u) ? u : null;
};

/* Goes back to it; returns whether there was one */
UI.returnToWaiting = function () {
  var u = this.waitingUnit();
  this.waiting = null;
  if (!u) return false;
  this.selected = u.id;
  this.focusOn(u.pos);
  return true;
};

/* Selects the unit we left waiting with Tab or else the closest one that
 * still needs orders. With `skip`, the current unit is left for later. */
UI.selectNextNeedingOrders = function (skip) {
  if (this.returnToWaiting()) return;
  var self = this, map = this.game.map, current = this.selected;
  var best = null, bd = 0;
  this.game.ownUnits(this.me).forEach(function (u) {
    if (!needsOrders(u) || (skip && u.id === current)) return;
    var d = Math.abs(map.xOf(u.pos) - self.cx) + Math.abs(map.yOf(u.pos) - self.cy);
    if (best === null || d < bd) { best = u; bd = d; }
  });
  if (best) {
    this.selected = best.id;
    this.focusOn(best.pos);
  } else if (!skip) {
    this.selected = null;
  }
};

UI.selectClosestUnit = function () {
  var self = this, map = this.game.map, best = null, bd = 0;
  this.game.ownUnits(this.me).forEach(function (u) {
    var d = Math.abs(map.xOf(u.pos) - self.cx) + Math.abs(map.yOf(u.pos) - self.cy);
    if (best === null || d < bd) { best = u; bd = d; }
  });
  if (this.myTurn && best && this.situation === 'ViewingMap')
    this.situation = 'CurrentUnitActions';
  this.rememberWaiting();
  this.selected = best ? best.id : null;
  if (best) this.focusOn(best.pos);
  this.draw();
};

UI.selectNextUnitWithDelta = function (delta) {
  var units = this.game.units, me = this.me;
  if (this.selected === null) return this.selectClosestUnit();
  if (!units.some(function (u) { return u.owner === me; })) {
    this.selected = null;
    return;
  }
  var n = units.length, sel = this.selected;
  var index = units.findIndex(function (u) { return u.id === sel; });
  if (index < 0) index = 0;
  var next = ((index + delta) % n + n) % n;
  while (units[next].owner !== me) next = ((next + delta) % n + n) % n;
  this.rememberWaiting();
  this.selected = units[next].id;
  this.focusOn(units[next].pos);
};

UI.moveView = function (dx, dy) {
  var map = this.game.map;
  /* The map scrolls under the cursor, which stays where it is on screen */
  this.cx = ((this.cx + dx) % map.width + map.width) % map.width;
  this.vx = ((this.vx + dx) % map.width + map.width) % map.width;
  var ny = this.cy + dy;
  if (ny >= 0 && ny < map.height) {
    this.cy = ny;
    this.vy += dy;
  }
  this.draw();
};

/* Performs an action on the selected unit and shows its consequences */
UI.unitCommand = function (action) {
  var self = this, id = this.selected;
  if (id === null || !this.myTurn) return;
  var result = action(id);
  if (result !== null) {
    this.addMessage('Cannot: ' + result + '.');
    this.draw();
    return;
  }
  this.playAnimations(function () {
    self.lockedUntil = 0;
    if (self.checkGameOver()) return;
    self.meetCivs();
    if (self.alerts.length > 0)
      self.startAlerts(function () { self.afterUnitAction(id); });
    else self.afterUnitAction(id);
  });
};

UI.afterUnitAction = function (id) {
  var self = this, u = this.game.unitById(id);
  if (!u || u.owner !== this.me) {
    if (this.selected === id) {
      this.selected = null;
      if (this.myTurn) this.selectNextNeedingOrders(false);
    }
    this.checkEndOfTurn();
    this.draw();
    return;
  }
  if (id === this.selected && this.myTurn) {
    this.focusOn(u.pos);
    if (!needsOrders(u)) {
      var then = function () {
        self.checkEndOfTurn();
        if (!self.endOfTurn) self.selectNextNeedingOrders(false);
        self.draw();
      };
      if (u.orders === 'None' && this.situation === 'CurrentUnitActions') {
        this.blinking = false;
        this.draw();
        this.lock(PAUSE_AFTER_MOVE_MS, then);
      } else {
        then();
      }
      return;
    }
  }
  this.draw();
};

UI.moveUnit = function (dx, dy) {
  var game = this.game, me = this.me;
  this.unitCommand(function (id) { return game.moveUnit(me, id, dx, dy); });
};

UI.giveOrders = function (orders) {
  var game = this.game, me = this.me;
  this.unitCommand(function (id) { return game.giveOrders(me, id, orders); });
};

/* Wakes the units on board the selected ship and selects one of them */
UI.unloadShip = function () {
  var ship = this.selectedUnit(), game = this.game;
  if (!ship || !this.myTurn) return;
  var result = game.wakeCargo(this.me, ship.id);
  if (result !== null) {
    this.addMessage('Cannot: ' + result + '.');
  } else {
    var next = game.cargo(ship).filter(needsOrders)[0];
    if (next) {
      this.selected = next.id;
      this.focusOn(next.pos);
    }
  }
  this.draw();
};

/* Asks for the name first, if the unit can found a city */
UI.buildCity = function () {
  var u = this.selectedUnit(), game = this.game, me = this.me;
  if (!u) return;
  if (UNIT[u.type].settler && u.moves > 0 && this.myTurn)
    this.askCityName(u.id);
  else
    this.unitCommand(function (id) { return game.buildCity(me, id, ''); });
};

/* A railroad over an existing road, once it is known */
UI.buildRoad = function () {
  var u = this.selectedUnit();
  if (!u) return;
  var tr = this.game.map.tiles[u.pos];
  this.giveOrders(tr.road && hasTech(this.civ(), 'Railroad') ? 'BuildRailroad'
                                                             : 'BuildRoad');
};

/*** Keys ***/

/* The numeric keypad and the arrows move in eight directions */
function keypadDirection(e) {
  switch (e.code) {
    case 'Numpad1': return [-1, 1];
    case 'Numpad2': return [0, 1];
    case 'Numpad3': return [1, 1];
    case 'Numpad4': return [-1, 0];
    case 'Numpad6': return [1, 0];
    case 'Numpad7': return [-1, -1];
    case 'Numpad8': return [0, -1];
    case 'Numpad9': return [1, -1];
  }
  switch (e.key) {
    case 'ArrowLeft': return [-1, 0];
    case 'ArrowRight': return [1, 0];
    case 'ArrowUp': return [0, -1];
    case 'ArrowDown': return [0, 1];
  }
  return null;
}

var VI_KEYS = {h: [-1, 0], j: [0, 1], k: [0, -1], l: [1, 0],
               y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1]};
var VI_FAST = {h: [-10, 0], j: [0, 5], k: [0, -5], l: [10, 0],
               y: [-7, -4], u: [7, -4], b: [-7, 4], n: [7, 4]};

/* A key press: `key` is lowercase for letters; `text` is what it types */
function keyPress(e) {
  var key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.code && e.code.indexOf('Numpad') === 0 && e.key === 'Enter')
    key = 'Enter';
  return {key: key, shift: e.shiftKey, code: e.code,
          text: e.key.length === 1 ? e.key : null, event: e};
}

UI.onKey = function (e) {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  var p = keyPress(e);
  /* Keep Tab, F1, the arrows and Space for the game */
  if (['Tab', 'F1', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ',
       'Backspace', 'PageUp', 'PageDown', 'Home', 'End', '/', "'"]
      .indexOf(e.key) >= 0)
    e.preventDefault();
  /* The display option works everywhere */
  if (p.key === 'F2') {
    e.preventDefault();
    var st = DISPLAY_STYLES;
    Screen.setStyle(st[(st.indexOf(Screen.style) + 1) % st.length]);
    this.fit();
    return;
  }
  /* And so does the music */
  if (p.key === 'F3') {
    e.preventDefault();
    if (e.repeat) return;
    Music.toggle();
    if (this.game) this.addMessage('Music ' + (Music.on ? 'on.' : 'off.'));
    this.draw();
    return;
  }
  Music.resume();
  if (Date.now() < this.lockedUntil) return;
  /* A key held down (to end the turn) must not dismiss an alert unread */
  if (this.situation === 'Alert' && e.repeat) return;
  var inGame = ['Uninitialized', 'Setup', 'Resume', 'Waiting', 'Prompt',
                'Help', 'GameOver'].indexOf(this.situation) < 0;
  if (inGame && (p.key === 'F1' || p.key === '?')) {
    this.openHelp();
    return;
  }
  switch (this.situation) {
    case 'Setup': this.handleSetupKey(p); break;
    case 'Resume': this.handleResumeKey(p); break;
    case 'Prompt': this.handlePromptKey(p); break;
    case 'Help': this.handleHelpKey(p); break;
    case 'MessageLog': this.handleLogKey(p); break;
    case 'GameOver': this.handleGameOverKey(p); break;
    case 'ViewingMap': this.handleViewingKey(p); break;
    case 'TerrainView': this.handleTerrainKey(p); break;
    case 'Alert': this.handleAlertKey(p); break;
    case 'CurrentUnitActions': this.handleUnitKey(p); break;
    case 'CityView': this.handleCityViewKey(p); break;
    case 'Menu': this.handleMenuKey(p); break;
    case 'EmpireView': this.handleEmpireKey(p); break;
    case 'Power': this.handlePowerKey(p); break;
  }
};

/* Keys that work both in map and unit modes */
UI.handleGlobalKey = function (p) {
  if (p.shift) return false;
  switch (p.key) {
    case 'v':
      this.viewClosestCity();
      return true;
    case 'z': this.openTerrainView(); return true;
    case 'g': this.openGovernmentMenu(); return true;
    case 'e': this.openEmpireView(); return true;
    case 't': this.openResearchMenu(); return true;
    case 'o': this.openLog(); return true;
    case 'p': this.openPower(); return true;
  }
  return false;
};

UI.viewClosestCity = function () {
  var city = this.closestCity();
  if (city) return this.openCityView(city.id);
  this.addMessage('You have no cities.');
  this.draw();
};

/*** The bare terrain ***/

UI.openTerrainView = function () {
  this.terrainReturn = this.situation;
  this.situation = 'TerrainView';
  this.draw();
};

UI.handleTerrainKey = function (p) {
  var d = keypadDirection(p), table = p.shift ? VI_FAST : VI_KEYS;
  if (d) return this.moveView(d[0], d[1]);
  if (table[p.key]) return this.moveView(table[p.key][0], table[p.key][1]);
  if (p.key !== 'z' && p.key !== 'Escape') return;
  var u = this.selectedUnit();
  this.situation = 'ViewingMap';
  if (this.terrainReturn === 'CurrentUnitActions' && u && this.myTurn &&
      !this.endOfTurn) {
    this.situation = 'CurrentUnitActions';
    this.focusOn(u.pos);
  }
  this.draw();
};

UI.handleUnitKey = function (p) {
  if (this.handleGlobalKey(p)) return;
  var unit = this.selectedUnit();
  if (p.shift && p.key === 'h' && unit && UNIT[unit.type].trader)
    return this.unitCommand(function (id) {
      return UI.game.helpWonder(UI.me, id);
    });
  var d = keypadDirection(p);
  if (d) return this.moveUnit(d[0], d[1]);
  if (VI_KEYS[p.key]) return this.moveUnit(VI_KEYS[p.key][0], VI_KEYS[p.key][1]);
  var game = this.game, me = this.me;
  switch (p.key) {
    case 'Escape':
      /* From a unit found with Tab, first back to the one that waits */
      if (!this.returnToWaiting()) this.situation = 'ViewingMap';
      this.draw();
      break;
    case 'Enter': this.passTurn(); break;
    case 'c': if (!p.shift) this.buildCity(); break;
    case 'f': if (!p.shift) this.giveOrders('Fortified'); break;
    case 'r': if (!p.shift) this.buildRoad(); break;
    case 'i': if (!p.shift) this.giveOrders('BuildIrrigation'); break;
    case 'm': if (!p.shift) this.giveOrders('BuildMine'); break;
    case 's': if (!p.shift) this.giveOrders('Sentry'); break;
    case 'x': if (!p.shift) this.unloadShip(); break;
    case ' ':
      this.unitCommand(function (id) { return game.skipUnit(me, id); });
      break;
    case 'd':
      if (p.shift)
        this.unitCommand(function (id) { return game.disbandUnit(me, id); });
      break;
    case 'w':
      if (!p.shift) {
        this.selectNextNeedingOrders(true);
        this.draw();
      }
      break;
    case 'Tab':
      this.selectNextUnitWithDelta(p.shift ? -1 : 1);
      this.draw();
      break;
  }
};

UI.handleViewingKey = function (p) {
  if (this.handleGlobalKey(p)) return;
  var d = keypadDirection(p);
  if (d) return this.moveView(d[0], d[1]);
  var table = p.shift ? VI_FAST : VI_KEYS;
  if (table[p.key]) return this.moveView(table[p.key][0], table[p.key][1]);
  switch (p.key) {
    case 'q':
      if (p.shift) this.quit();
      break;
    case 'Enter': this.passTurn(); break;
    case 'Tab': this.selectClosestUnit(); break;
  }
};

UI.quit = function () {
  if (!window.confirm('Leave this game? It is saved at the start of every ' +
                      'turn, so you can come back to it later.')) return;
  this.openSetup();
};

/*** Saving: at the start of each of our turns ***/

UI.save = function () {
  try {
    var g = this.game;
    var data = {
      width: g.map.width, height: g.map.height, tiles: g.map.tiles,
      units: g.units, nextUnitId: g.nextUnitId, cities: g.cities,
      worldWonders: g.worldWonders, turn: g.turn, current: g.current,
      battles: g.battles, captures: g.captures, history: g.history,
      turnFirstMessage: this.turnFirstMessage, alerts: this.alerts,
      civs: g.civs.map(function (c) {
        var o = {};
        for (var k in c) o[k] = c[k];
        o.known = Array.prototype.join.call(c.known, '');
        return o;
      })
    };
    var cities = data.cities.map(function (c) {
      var o = {};
      for (var k in c) if (k !== 'report') o[k] = c[k];
      return o;
    });
    data.cities = cities;
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (err) {
    /* No storage (private mode, file:// restrictions...): no saving */
  }
};

UI.loadSave = function () {
  try {
    var text = localStorage.getItem(SAVE_KEY);
    if (text) return JSON.parse(text);
    text = localStorage.getItem(OLD_SAVE_KEY);
    return text ? migrateSave(JSON.parse(text)) : null;
  } catch (err) {
    return null;
  }
};

UI.deleteSave = function () {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(OLD_SAVE_KEY);
  } catch (err) { /* ignore */ }
};

/* Games saved before the tables of Civ 1: whatever has no equivalent there
 * is dropped */
function migrateSave(data) {
  var units = {
    Archers: 'Legion', Spearmen: 'Phalanx', Horsemen: 'Cavalry',
    Swordsmen: 'Legion', Pikemen: 'Phalanx', Cavalry: 'Knights',
    Artillery: 'Cannon', MechInfantry: 'MechInf', Howitzer: 'Artillery',
    Caravel: 'Sail', Galleon: 'Frigate', Destroyer: 'Cruiser'
  };
  var wonders = {
    GreatObservatory: 'CopernicusObservatory', GenomeProject: 'CureForCancer',
    HagiaSophia: 'MichelangelosChapel', RoyalAcademy: 'IsaacNewtonsCollege',
    GreatShipyard: 'MagellansExpedition', EiffelTower: 'WomensSuffrage',
    GlobeTheatre: 'ShakespearesTheatre', HydroelectricDam: 'HooverDam',
    NaturalHistoryMuseum: 'DarwinsVoyage'
  };
  var techs = {Monotheism: 'Religion'};
  var imps = {ManufacturingPlant: 'MfgPlant'};
  var convert = function (names, table) {
    return function (id) { return table[names[id] || id] ? names[id] || id : null; };
  };
  var unit = convert(units, UNIT), wonder = convert(wonders, WONDER);
  var tech = convert(techs, TECH), imp = convert(imps, IMP);
  var all = function (list, f) {
    return list.map(f).filter(function (x) { return x !== null; });
  };
  data.units.forEach(function (u) { u.type = unit(u.type); });
  data.cities.forEach(function (c) {
    c.improvements = all(c.improvements, imp);
    c.wonders = all(c.wonders, wonder);
    var p = c.production, f = {unit: unit, imp: imp, wonder: wonder}[p.kind];
    var id = f ? f(p.id) : p.id;
    c.production = id ? P(p.kind, id) : P('unit', 'Militia');
  });
  data.worldWonders = data.worldWonders.filter(function (w) {
    w.wonder = wonder(w.wonder);
    return w.wonder !== null;
  });
  data.civs.forEach(function (c) {
    c.techs = all(c.techs, tech);
    c.researching = c.researching && tech(c.researching);
    if (!c.human) c.leader = TRIBE[c.tribe].leader;
  });
  return data;
}

UI.restore = function (data) {
  var g = Object.create(Game.prototype);
  g.map = new GameMap(data.width, data.height);
  g.map.tiles = data.tiles;
  g.units = data.units;
  g.nextUnitId = data.nextUnitId;
  g.cities = data.cities;
  g.worldWonders = data.worldWonders;
  g.turn = data.turn;
  g.current = data.current;
  g.winner = null;
  g.victory = null;
  g.battles = data.battles;
  g.captures = data.captures;
  g.history = data.history || [];   /* Older games did not record it */
  g.listeners = [];
  g.civs = data.civs.map(function (c) {
    var known = new Uint8Array(c.known.length);
    for (var k = 0; k < known.length; k++) known[k] = c.known.charCodeAt(k) - 48;
    c.known = known;
    /* Games saved before there were governments and greetings */
    if (!c.government) {
      c.government = 'Despotism';
      clampRates(c);
    }
    return c;
  });
  g.civs.forEach(function (c) {
    if (!c.met) {
      c.met = [];
      g.newContacts(c.id);
    }
  });
  g.civs.forEach(function (c) { g.refresh(c.id); });
  this.installGame(g);
  this.turnFirstMessage = data.turnFirstMessage || 0;
  this.alerts = data.alerts || [];
  this.startTurn();
};

/*** Start ***/

/* Sizes the screen: at first as big as fits in the window, and the browser
 * zoom makes it bigger or smaller from there (with scroll bars when it no
 * longer fits). The canvas is drawn at the display's own resolution: in the
 * sharp style each pixel of the font is a whole number of screen pixels, so
 * the size goes in steps; in the fill style it is drawn one step bigger and
 * the browser scales it down smoothly to the exact size. */
UI.fit = function () {
  var dpr = window.devicePixelRatio || 1;
  if (!this.baseRatio) this.baseRatio = dpr;
  var zoomed = Math.abs(dpr - this.baseRatio) > 1e-3;
  /* The window in screen pixels does not change with the zoom */
  var fill = Math.min(window.innerWidth * dpr / SCREEN_WIDTH,
                      window.innerHeight * dpr / SCREEN_HEIGHT);
  var target = fill * dpr / this.baseRatio, size, css;
  if (Screen.style === 'fill') {
    size = Screen.resize(Math.max(1, Math.ceil(target - 1e-6)));
    css = [SCREEN_WIDTH * target / dpr, size[1] * target / (Screen.cw /
           CHAR_WIDTH) / dpr];
  } else {
    /* Not bigger than the window, unless zoomed in */
    size = Screen.resize(Math.max(1, zoomed ? Math.round(target)
                                            : Math.floor(target + 1e-6)));
    css = [size[0] / dpr, size[1] / dpr];
  }
  Screen.canvas.style.width = css[0] + 'px';
  Screen.canvas.style.height = css[1] + 'px';
  this.draw();
};

UI.init = function (canvas) {
  var self = this;
  Screen.init(canvas);
  Music.init();
  window.addEventListener('keydown', function (e) { self.onKey(e); });
  window.addEventListener('resize', function () { self.fit(); });
  /* Moving the window to another monitor changes the pixel ratio */
  (function watchRatio() {
    if (!window.matchMedia) return;
    var mq = window.matchMedia('(resolution: ' +
                               (window.devicePixelRatio || 1) + 'dppx)');
    var once = function () {
      if (mq.removeEventListener) mq.removeEventListener('change', once);
      self.fit();
      watchRatio();
    };
    if (mq.addEventListener) mq.addEventListener('change', once);
  })();
  setInterval(function () {
    if (Date.now() < self.lockedUntil) return;
    self.blinking = !self.blinking;
    self.draw();
  }, BLINKING_PERIOD_MS);
  var saved = this.loadSave();
  if (saved) this.openResume(saved);
  else this.openSetup();
  this.fit();
};
