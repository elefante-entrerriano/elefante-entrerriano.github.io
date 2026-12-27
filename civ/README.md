# civ (browser version)

A single-player JavaScript game that began as a port of the Rust game in
`../civ`: the same map generator, computer players and text-mode screens, drawn
with the same 8x16 bitmap font on a canvas.

The civilizations, leaders, cities, units, technologies, improvements and
wonders are those of the original Sid Meier's Civilization (1991), with its
names, costs and requirements. There is no diplomacy or pollution here, so what depended on them has another effect (the civilopedia
lists them all).

## Playing

Open `index.html` in a browser (double-clicking it works: there is nothing
to build or serve). Choose a civilization, your name and the number of
civilizations (3-7), and press `Enter`. Everything is played with the
keyboard; `?` or `F1` opens the civilopedia with the rules and every key.

- `Enter` ends the turn.
- `Tab` goes through all your units, also fortified and sentried ones. `Esc`,
  `w` or finishing with one of them goes back to the unit that was waiting for
  your orders.
- `v` views your city closest to the cursor. There, `x` sells an improvement
  (one per city and turn, for 1 gold per shield it cost).
- `z` shows the bare terrain, without cities, units or roads.
- `p` shows the powergraph: the power of every civilization, met or not, since
  the beginning (also its population, technology and army).
- `g` changes the government, at once and without anarchy, among those whose
  technology you know.
- The leader of each civilization greets you the first time you see one of
  its units.
- When a city finishes an improvement or a wonder, a box announces it and then
  takes you to the city to choose what it builds next.

The game is saved in the browser's local storage at the start of each of
your turns. When you open the page again, you can continue it or start a
new one.

## Display

The screen fills the window (press `F11` for the browser's full screen);
the browser zoom (Ctrl + / Ctrl -, Ctrl 0 to go back) then makes it bigger
or smaller, with scroll bars when it no longer fits. It is drawn at the
display's own resolution, one whole step bigger than needed, and scaled
down smoothly: the letters stay regular, with slightly soft edges.

`F2` switches to sizes in steps instead, where every pixel of the font is
the same whole number of screen pixels: the letters keep their exact shape,
but the screen fills the window only at some sizes (in-between sizes would
make some strokes thicker than others). The choice is remembered.

## Music

Each civilization has its own background music, a loop of five minutes that
plays while you play with it. `F3` turns it on and off, and the choice is
remembered. The files are `music/<civilization>.ogg`, copied from
`../civjs_music`, where they are made; the volume is `MUSIC_VOLUME` in
`js/music.js`.

## Ships

Ships carry land units: Trireme 2, Sail 3, Frigate 4, Transport 8 (the other
ships carry none; Carriers carry 8 aircraft). Move a land
unit onto your ship at sea, or sentry it (`s`) in a city so that it boards
the next ship sailing from there. Units on board travel with the ship and
wake up when it enters a city or ends its move next to land (`x` wakes them
at any time). They cannot attack from the ship, do not defend it, and drown
if it sinks. The computer players use ships to settle other islands once
their own is full, and to look for such islands.

## Aircraft, Caravans and Diplomats

Fighters and Nuclear units must end every turn in a city or on a Carrier, and
Bombers every second turn, or they crash. Caravans trade by moving into a
foreign city, or add 50 shields to a wonder in one of yours (`H`). Diplomats
steal a technology by moving into a foreign city (once per city; then they
sabotage its production). The computer players build and use all of these too.

## Files

| File | Contents |
| --- | --- |
| `js/font.js` | The CP437 bitmap font |
| `js/tables.js` | Technologies, buildings, wonders, units and civilizations of Civ 1 |
| `js/rules.js` | Production, research, terrain, the spaceship |
| `js/map.js` | The cylindrical map and its random generator |
| `js/economy.js` | What each city works and produces |
| `js/game.js` | Game state, turns and every action (the Rust server) |
| `js/ai.js` | The computer players; they only use what their civilization has seen |
| `js/screen.js` | The character screen: a display list painted on the canvas at the display's resolution |
| `js/music.js` | The background music |
| `js/ui.js` | Map view, units, turn flow, saving |
| `js/views.js` | City view, menus, empire overview, setup, prompts, log, end of the game |
| `js/powergraph.js` | The powergraph |
| `js/help.js` | The civilopedia |

## Tests

They run in Node (18 or later), without a browser:

    node test/aigame.js [turns] [civs] [width] [height]   # computer players only
    node test/ui.js                                       # drives the interface with key presses
    node test/civ1.js                                     # tables, city keys, alerts, new units
    node test/aiunits.js                                  # computer players with aircraft, Caravans...
    node test/government.js                               # governments and greetings
    node test/music.js                                    # the background music
    node test/power.js                                    # the powergraph
    node test/tab.js                                      # going through the units with Tab
    node test/ships.js                                    # loading, sailing and unloading ships
