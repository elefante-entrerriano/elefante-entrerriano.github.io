/* The civilopedia: rules, keys and tables, opened with `?` or F1. */

var HELP_PAGES = ['Basics', 'Keys', 'Units', 'Combat', 'Terrain', 'Cities',
                  'Improvements', 'Wonders', 'Technology', 'Space',
                  'Government'];

UI.openHelp = function () {
  if (this.situation === 'Help') return;
  this.helpReturn = this.situation;
  this.situation = 'Help';
  this.draw();
};

UI.handleHelpKey = function (p) {
  var n = HELP_PAGES.length;
  switch (p.key) {
    case 'Escape': case 'q': case 'F1': this.situation = this.helpReturn; break;
    case 'ArrowRight': case 'l': case ' ': case 'Tab': case 'PageDown':
      this.helpPage = (this.helpPage + 1) % n;
      break;
    case 'ArrowLeft': case 'h': case 'Backspace': case 'PageUp':
      this.helpPage = (this.helpPage + n - 1) % n;
      break;
    case '-': this.helpPage = 10; break;
    default:
      if (p.code === 'Numpad6') this.helpPage = (this.helpPage + 1) % n;
      else if (p.code === 'Numpad4') this.helpPage = (this.helpPage + n - 1) % n;
      else if (p.text && /^[0-9]$/.test(p.text)) {
        var d = +p.text, page = d === 0 ? 9 : d - 1;
        if (page < n) this.helpPage = page;
      }
  }
  this.draw();
};

UI.drawHelp = function () {
  this.putTitle(0, 'CIVILOPEDIA  -  ' + HELP_PAGES[this.helpPage].toUpperCase());
  var x = 1, self = this;
  HELP_PAGES.forEach(function (name, k) {
    var label = (k < 10 ? (k + 1) % 10 : '-') + ' ' + name;
    if (k === self.helpPage) Screen.putText(x, 1, label, COL_BLACK, COL_HEADING);
    else Screen.putText(x, 1, label, COL_DIM, null);
    x += label.length + 2;
  });
  this.helpPageLines(this.helpPage).forEach(function (l, k) {
    var y = 3 + k;
    if (y >= SCREEN_HEIGHT_TILES - 1) return;
    Screen.putHighlighted(1, y, truncate(l[0], SCREEN_WIDTH_TILES + 20), l[1],
                          COL_DIM, COL_LIGHTGREEN, null);
  });
  this.putCommands('`Left`/`Right` previous/next page  `1`-`9`,`0`,`-` go to ' +
                   'page  `Esc` back to the game');
};

/* Lines of a page, with their colors. Text between backquotes is
 * highlighted. */
UI.helpPageLines = function (page) {
  var v = [], civ = this.civ(), game = this.game;
  var width = SCREEN_WIDTH_TILES - 4;
  var para = function (text) {
    wrapText(text, width).forEach(function (l) { v.push([l, COL_WHITE]); });
  };
  var head = function (text) { v.push([text, COL_HEADING]); };
  var blank = function () { v.push(['', COL_WHITE]); };
  var techName = function (t) { return t ? TECH[t].name : '-'; };

  switch (HELP_PAGES[page]) {
    case 'Basics':
      head('The goal');
      para('You lead a people from 4000 BC into the space age. You win by ' +
           'conquering every other civilization, or by being the first to ' +
           'land a spaceship on Alpha Centauri.');
      blank();
      head('A turn');
      para('Every turn, each of your units waits for orders: the selected ' +
           'one blinks on the map. Move it, give it orders, or press ' +
           '`Space` to leave it for this turn. When no unit needs orders, ' +
           '(End of Turn) blinks on the right: press `Enter` to let the ' +
           'others play. Between turns your cities grow, produce, trade and ' +
           'research on their own.');
      blank();
      head('The screen');
      para('The map is on the left. Units are letters on the color of their ' +
           'owner (gray letters have standing orders); cities are digits, ' +
           'their size, with their name below. Rivers are cyan lines, roads ' +
           'brown lines and railroads gray double lines. Blue background ' +
           'marks irrigation, brown background a mine. The small map, your ' +
           'treasury and research are on the right, with what is under the ' +
           'cursor at the bottom right. The newest message is on the line ' +
           'above the status bar: press `o` for the whole log.');
      blank();
      head('Getting started');
      para('Found your first city right away with your Settlers (`c`), keep ' +
           'the Militia inside to defend it, and send the second Settlers a ' +
           'few tiles away for a second city. When a city finishes an ' +
           'improvement or a wonder, a box tells you and takes you there to ' +
           'choose what it builds next. Choose research with `t`, and ' +
           'look at the closest city with `v`. Spread out: more cities mean more ' +
           'production, trade and science.');
      blank();
      head('Saving');
      para('The game is saved in this browser at the start of each of your ' +
           'turns; open the page again to continue it.');
      break;

    case 'Keys':
      head('Moving units (unit mode)');
      para('`h` `j` `k` `l` or the arrow keys: left, down, up, right.  `y` ' +
           '`u` `b` `n`: diagonals (up-left, up-right, down-left, ' +
           'down-right).  The numeric keypad moves in all eight directions ' +
           'too. Moving into an enemy attacks it.');
      blank();
      head('Unit orders');
      para('`c` found a city   `f` fortify   `s` sentry (sleep until an ' +
           'enemy comes close; in a city, board the next ship that sails)   ' +
           '`x` wake the units on board a ship   `r` build road (or railroad, ' +
           'once there is a road)   `i` irrigate   `m` mine   `Space` done ' +
           'for this turn   `w` wait   `D` (shift-d) ' +
           'disband   `H` (shift-h) a Caravan helps build a wonder   `Tab` ' +
           'next unit   `Esc` back from it, or map');
      blank();
      head('Map mode');
      para('Moving keys scroll the cursor; with shift they scroll faster.  ' +
           '`Tab` selects the unit closest to the cursor.  `Enter` ends the ' +
           'turn.  `Q` (shift-q) leaves the game.');
      blank();
      head('Anywhere');
      para('`v` view your city closest to the cursor   `z` the bare terrain, ' +
           'without cities, units or roads (`z` or `Esc` to go back)   `e` ' +
           'empire overview: rates, cities, spaceship   `g` change the ' +
           'government   `t` choose research   `p` powergraph: the strength of ' +
           'every civilization   ' +
           '`o` message log   `?` or `F1` this civilopedia.  The browser ' +
           'zoom (Ctrl +/-) makes the screen bigger or smaller; `F2` ' +
           'switches to sizes that keep every pixel of the letters exact.  `F3` music on or off.');
      blank();
      head('City view');
      para('Moving keys move the tile cursor.  `Space` or `Enter` works or ' +
           'frees the tile (on the city center: let the governor choose the ' +
           'tiles again).  `p` change production   `g` buy it with gold   ' +
           '`x` sell an improvement (one per turn)   ' +
           '`s` turn an idle citizen into a specialist (entertainer, tax ' +
           'collector, scientist)   `Tab` next city   `Esc` back');
      blank();
      head('Empire overview');
      para('`x` more taxes   `l` more luxuries   `s` more science   `t` ' +
           'research   `g` government   `v` cities   `a` launch the spaceship');
      break;

    case 'Units':
      para('`A/D/M` = attack / defense / moves per turn (e.g. Militia ' +
           '1/1/1). Next to a unit on the right, `m` is the moves left this ' +
           'turn: a road step costs 1/3, a railroad step nothing. Cost is in ' +
           'shields.');
      para('The letter before each name is how the unit looks on the map. ' +
           'Green: units you can build now.');
      blank();
      var row = function (u) {
        var name = u.glyph + ' ' + padRight(u.name, 14);
        var current = hasTech(civ, u.tech) &&
                      !(u.obsolete && hasTech(civ, u.obsolete)) &&
                      (!u.nuclear || wonderBuilt(game, 'ManhattanProject'));
        if (current) name = '`' + name + '`';
        return name + padLeft(u.attack, 3) + padLeft(u.defense, 3) +
               padLeft(u.moves, 3) + padLeft(u.cost, 5) +
               (isLand(u) ? '' : padLeft(u.capacity || '-', 4)) + '  ' +
               padRight(techName(u.tech), 17) +
               (isLand(u) ? padRight(u.notes, 24) : '');
      };
      var land = UNIT_TYPES.filter(function (u) { return isLand(u); });
      var sea = UNIT_TYPES.filter(function (u) { return !isLand(u); });
      v.push([padRight('  Land unit', 16) + padLeft('A', 3) + padLeft('D', 3) +
              padLeft('M', 3) + padLeft('Cost', 5) + '  ' +
              padRight('Requires', 17) + padRight('Notes', 24) + '  ' +
              padRight('  Ship, aircraft', 16) + padLeft('A', 3) + padLeft('D', 3) +
              padLeft('M', 3) + padLeft('Cost', 5) + padLeft('Cap', 4) +
              '  Requires', COL_HEADING]);
      for (var k = 0; k < Math.max(land.length, sea.length); k++) {
        var left = land[k] ? row(land[k]) : repeat(' ', 72);
        var right = sea[k] ? row(sea[k]) : '';
        v.push([left + '  ' + right, COL_WHITE]);
      }
      para('`Cap`: land units a ship carries. They board by moving onto ' +
           'your ship at sea, or when sentried (`s`) in a city the ship sails ' +
           'from; they wake in a city or when it stops by land (`x` wakes ' +
           'them). They cannot attack from it, do not defend it and drown if ' +
           'it sinks. Carriers take aircraft instead. Fighters and Nuclear ' +
           'units must end every turn in a city or on a Carrier, Bombers ' +
           'every second turn. Caravans and Diplomats act by moving into a ' +
           'foreign city. Upkeep: 1 shield a unit beyond the free ones; Settlers ' +
           'also eat 1 food.');
      break;

    case 'Combat':
      head('Attacking');
      para('Move a unit into an enemy to attack it. The strongest defender ' +
           'on the tile defends. Both units start with ' + MAX_HP + ' hit ' +
           'points; each round, the attacker wins with probability A / (A + ' +
           'D) and the loser of the round loses a hit point, until one of ' +
           'them dies. A survivor may become a veteran (+50%), and damaged ' +
           'units heal over the turns, faster in cities.');
      blank();
      head('Defense bonuses (multiplied)');
      para('Forest, jungle, swamp x1.5   hills x2   mountains x3   river ' +
           'x1.5   fortified or inside a city x1.5   veteran x1.5   City ' +
           'Walls (or the Great Wall) x3 against land units, ' +
           'except Artillery and Bombers.');
      blank();
      head('Losses');
      para('When the defender of a tile outside a city loses, every unit on ' +
           'that tile dies with it. A city loses its units one at a time; ' +
           'when no defender is left, the attacker walks in and takes it, ' +
           'with a third of its owner\'s gold. A civilization that loses all ' +
           'its cities and units is out of the game.');
      blank();
      head('Advice');
      para('Defend with defensive units (high D), fortified, behind walls, ' +
           'on hills. Attack with high-A units, in groups, and look at the ' +
           'odds: a 1-attack unit rarely beats a fortified 2-defense unit.');
      break;

    case 'Terrain':
      para('`F/S/T` = food / shields / trade a tile yields when a citizen ' +
           'works it, shown at the bottom right for the tile under the ' +
           'cursor (e.g. Grassland 2/0/0). Food feeds and grows the city, ' +
           'shields build things, trade becomes gold, luxuries and science.');
      blank();
      v.push([padRight('Terrain', 12) + padLeft('F/S/T', 8) +
              padLeft('Moves', 7) + padLeft('Defense', 9) +
              padLeft('Irrigation', 12) + padLeft('Mine', 9) +
              padLeft('Road', 8), COL_HEADING]);
      ['Grassland', 'Plains', 'Desert', 'Forest', 'Hills', 'Mountains',
       'Tundra', 'Glacier', 'Swamp', 'Jungle', 'Ocean'].forEach(function (t) {
        var tr = newTerrain(t), y = tileYield(tr);
        var bonus = function (b, what) { return b > 0 ? '+' + b + ' ' + what : '-'; };
        v.push([padRight(t, 12) + padLeft(y.food + '/' + y.shields + '/' +
                y.trade, 8) + padLeft(t === 'Ocean' ? '-' : TERRAIN_MOVES[t], 7) +
                padLeft(terrainDefense(tr), 8) + '%' +
                padLeft(bonus(irrigationBonus(t), 'F'), 12) +
                padLeft(bonus(mineBonus(t), 'S'), 9) +
                padLeft(roadGivesTrade(t) ? '+1 T' : '-', 8), COL_WHITE]);
      });
      blank();
      para('Rich grassland, shown as \x04, yields one more shield. A river ' +
           'adds 1 trade and +50% defense. Irrigation needs water next to the ' +
           'tile (a river, the ocean or other irrigation). Roads make moving ' +
           'cost 1/3 of a move and add trade on open land. With the Railroad ' +
           'technology, a road can be upgraded to a railroad: moving along ' +
           'it is free, and it adds 1 shield to tiles that already produce ' +
           'shields. Roads over rivers need Bridge Building. Settlers build all of these; cities count ' +
           'as having roads and railroads.');
      break;

    case 'Cities':
      head('Growth');
      para('A city of size N has N working citizens, each working one tile ' +
           'within its radius (the 21 tiles around it) plus the city tile ' +
           'itself, which is worked for free. A governor picks the tiles: ' +
           'food while the city can grow, shields and trade when it cannot. ' +
           'Once you pick a tile yourself in the city view, the city keeps ' +
           'your choices. Each citizen eats 2 food (Settlers being supported ' +
           'eat 1 more); the rest fills the food box, and the city grows ' +
           'when it is full. A Granary keeps half of the food when growing. ' +
           'Size is limited to 10 without an Aqueduct.');
      blank();
      head('Production');
      para('Shields go to the current production. Each city supports ' +
           FREE_UNITS_PER_CITY + ' units for free; every other unit it ' +
           'supports costs 1 shield per turn. Changing to a different kind of ' +
           'production (unit, building, wonder, spaceship part) loses half of ' +
           'the shields stored this turn. Unfinished production can be ' +
           'bought with gold (`g`); it is cheaper when some shields are ' +
           'already stored.');
      blank();
      head('Trade');
      para('Trade is reduced by corruption, which grows with the distance ' +
           'to your capital (the city with the Palace); a Courthouse halves ' +
           'it. What is left is split into taxes (gold), luxuries and science ' +
           'by the rates in the empire overview (`e`). Marketplaces, ' +
           'libraries and similar buildings multiply each part.');
      blank();
      head('Content and idle citizens');
      para('Only the first 4 citizens of a city are content to work; the ' +
           'others stay idle and produce nothing. Temples, Colosseums, ' +
           'Cathedrals, some wonders and luxuries (2 luxuries per citizen) ' +
           'raise the limit. Idle citizens can become specialists: ' +
           'entertainers (2 luxuries), tax collectors (2 gold) or scientists ' +
           '(2 science).');
      blank();
      head('Upkeep');
      para('Buildings cost gold every turn. If the treasury runs out, a ' +
           'building is sold. You can also sell one yourself in the city view ' +
           '(`x`), one per city and turn, for 1 gold per shield it cost.');
      break;

    case 'Improvements':
      v.push([padRight('Building', 20) + padLeft('Cost', 5) + padLeft('Upk', 5) +
              '  ' + padRight('Requires', 20) + padRight('Needs', 14) + 'Effect',
              COL_HEADING]);
      IMPROVEMENTS.forEach(function (i) {
        var needs = i.requires ? IMP[i.requires].name : '';
        if (i.water) needs = needs ? needs + ', water' : 'water';
        v.push([padRight(i.name, 20) + padLeft(i.cost, 5) +
                padLeft(i.maintenance, 5) + '  ' + padRight(techName(i.tech), 20) +
                padRight(needs || '-', 14) + i.effect,
                hasTech(civ, i.tech) ? COL_WHITE : COL_DIM]);
      });
      blank();
      para('Cost in shields, upkeep in gold per turn. A city has each ' +
           'building at most once.');
      break;

    case 'Wonders':
      v.push([padRight('Wonder', 24) + padLeft('Cost', 5) + '  ' +
              padRight('Requires', 20) + padRight('Effect', 47) + padRight('Until', 18) +
              'Built',
              COL_HEADING]);
      WONDERS.forEach(function (w) {
        var built = game.worldWonders.filter(function (x) {
          return x.wonder === w.id;
        })[0];
        var by = built ? game.tribeName(built.owner) : '';
        var color = by ? COL_DIM : hasTech(civ, w.tech) ? COL_WHITE : COL_GRAY;
        v.push([padRight(w.name, 24) + padLeft(w.cost, 5) + '  ' +
                padRight(techName(w.tech), 20) + padRight(w.effect, 47) +
                padRight(w.obsolete ? techName(w.obsolete) : '-', 18) + by,
                color]);
      });
      blank();
      para('`Until`: learning that technology ends the effect for the ' +
           'owner. Each wonder exists only once in the world: the first ' +
           'civilization to finish it gets it. Shields put into a wonder ' +
           'somebody else finished can go to another wonder without loss.');
      break;

    case 'Technology':
      para('Science from your cities fills the research box; when it is full ' +
           'you learn the technology being researched. Each technology needs ' +
           'the ones after the arrow. Green: known.');
      blank();
      var rows = Math.floor((TECHS.length + 2) / 3);
      var colWidth = Math.floor((SCREEN_WIDTH_TILES - 4) / 3);
      for (var r = 0; r < rows; r++) {
        var line = '';
        for (var c = 0; c < 3; c++) {
          var t = TECHS[c * rows + r];
          if (!t) continue;
          var pre = t.prereqs.map(function (q) { return TECH[q].name; });
          var entry = truncate(t.name + ' <- ' +
                               (pre.length ? pre.join(', ') : '(none)'),
                               colWidth - 2);
          var shown = entry.length;
          if (hasTech(civ, t.id)) entry = '`' + entry + '`';
          line += entry + repeat(' ', colWidth - shown);
        }
        v.push([line, COL_WHITE]);
      }
      break;

    case 'Government':
      para('A revolution (`g`, on the map or in the empire overview) changes ' +
           'the government at once: there is no anarchy in between. Each one ' +
           'can only be chosen after discovering its technology.');
      blank();
      v.push([padRight('Government', 14) + padRight('Requires', 14) +
              padLeft('Max rate', 9) + padLeft('Martial law', 13) +
              padLeft('War upsets', 12) + '   Effect', COL_HEADING]);
      GOVERNMENTS.forEach(function (g) {
        v.push([padRight(g.name, 14) + padRight(techName(g.tech), 14) +
                padLeft(g.maxRate * 10 + '%', 9) +
                padLeft(g.martialLaw ? 'up to ' + g.martialLaw : '-', 13) +
                padLeft(g.weariness || '-', 12) + '   ' + g.effect,
                g.id === civ.government ? COL_CYAN :
                canGovern(civ, g.id) ? COL_WHITE : COL_DIM]);
      });
      blank();
      para('Max rate: the most that taxes, luxuries or science can take. ' +
           'Martial law: each land military unit inside a city keeps one more ' +
           'citizen content. War upsets: citizens made unhappy by each ' +
           'military unit that their city supports and is not in a city of ' +
           'yours (one less with Women\'s Suffrage).');
      break;

    case 'Space':
      head('The space race');
      para('The Apollo Program (a wonder, after Space Flight) starts the ' +
           'race: once anybody has built it, every civilization with the ' +
           'technology can build spaceship parts in its cities, and its ' +
           'builder sees the whole world.');
      blank();
      SPACE_PARTS.forEach(function (p) {
        v.push(['  ' + padRight(p.name, 18) + padLeft(p.cost, 5) + ' shields   ' +
                padRight(techName(p.tech), 18) + p.effect, COL_WHITE]);
      });
      blank();
      para('A ship needs at least 2 structurals, 1 component and 1 module, ' +
           'and enough structurals to hold the other parts (2 each, at most ' +
           MAX_SPACE_STRUCTURALS + ' structurals). Launch it from the empire ' +
           'overview (`e`, then `a`). The trip takes 22 turns with one ' +
           'component, 2 turns less with each extra one (8 at least), and 4 ' +
           'turns less again with Fusion Power. Once launched a ship cannot ' +
           'be changed.');
      blank();
      para('The first ship to reach Alpha Centauri wins the game. If its ' +
           'owner loses the capital on the way, the ship is lost.');
      blank();
      var ship = civ.spaceship;
      v.push(['Your spaceship: ' + ship.structurals + ' structurals, ' +
              ship.components + ' components, ' + ship.modules + ' modules' +
              (ship.arrival !== null ? ', arriving in ' + year(ship.arrival) : ''),
              COL_CYAN]);
      break;
  }
  return v;
};
