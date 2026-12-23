/* The game: the menus, the keyboard and the words that can be typed. The rules
 * of the fights are in fight.js, and the characters in roster.js.
 *
 * It is written as generators, that work as threads: "yield n" waits n
 * milliseconds. See run_game() at the end. */

var LOOP_MS = 20;            /* of the menus */
var ATTACK_WAIT_MS = 40;

/* The keys to choose each one, in the order of the roster */
var CHOICES = "123456789ABCDE";

var ROUNDS_TO_WIN = 2;

var WOMEN = ['evita', 'susana', 'cristina', 'moria', 'mirtha'];

/* How a fight ends: for who wins (over a man, or a woman), for who loses, and
 * when both fall */
var ENDINGS = [
    {man: "\xadLo dormiste!", woman: "\xadLa dormiste!", lost: "Te durmieron", both: "Se durmieron los dos"},
    {man: "\xadLo surtiste!", woman: "\xadLa surtiste!", lost: "Te surtieron", both: "Se surtieron los dos"},
    {man: "\xadLe diste murra!", woman: "\xadLe diste murra!", lost: "Te dieron murra", both: "Se dieron murra"}
];

var COMBO_MS = 450;          /* between a key of a trick and the next one */
var BUFFER_MS = 150;         /* an attack waits this for the previous one */

var APOCALYPSE = [
    " \xdb\xdf\xdb \xdb\xdf\xdb \xdb\xdf\xdb \xdb\xdf \xdb\xdf\xdb \xdb  \xdb \xdb\xdf\xdb \xdb\xdf \xdb \xdb\xdf",
    " \xdb \xdb \xdb \xdb \xdb \xdb \xdb  \xdb \xdb \xdb  \xdb \xdb \xdb \xdb  \xdb \xdb ",
    " \xdb\xdf\xdb \xdb\xdf\xdf \xdb \xdb \xdb  \xdb\xdf\xdb \xdb  \xdb \xdb\xdf\xdf \xdf\xdb \xdb \xdf\xdb",
    " \xdb \xdb \xdb   \xdb\xdc\xdb \xdb\xdc \xdb \xdb \xdb\xdc \xdb \xdb   \xdc\xdb \xdb \xdc\xdb",
    " \xdb \xdb \xdb   \xdb\xdb\xdb \xdb\xdb \xdb \xdb \xdb\xdb \xdb \xdb   \xdb\xdb \xdb \xdb\xdb"];

var FATALITY = [
    " \xdb\xdb\xdb\xdb\xdb\xdb\xdb \xdc\xdb\xdc \xdb\xdb\xdb\xdb\xdb \xdc\xdb\xdc \xdb   \xdb \xdb\xdb\xdb\xdb\xdb \xdb   \xdb",
    " \xdb       \xdb \xdb   \xdb   \xdb \xdb \xdb   \xdb   \xdb   \xdf\xdb \xdb\xdf",
    " \xdb\xdf\xdf\xdf\xdf\xdf\xdf \xdb\xdc\xdb   \xdb   \xdb\xdc\xdb \xdb   \xdb   \xdb    \xdf\xdb\xdf",
    " \xdb       \xdb \xdb   \xdb   \xdb \xdb \xdb   \xdb   \xdb     \xdb",
    " \xdb       \xdb \xdb   \xdb   \xdb \xdb \xdb\xdb\xdb \xdb   \xdb     \xdb"];

/* The same ones in Latin: FATALITAS and APOCALYPSIS */
var FATALITAS = ["\xdc\xdb\xdc \xdb\xdb\xdb\xdb", "\xdb \xdb \xdb", "\xdb\xdc\xdb \xdf\xdf\xdf\xdb", "\xdb \xdb    \xdb", "\xdb \xdb \xdb\xdb\xdb\xdb"].map(function (end, i) {
    return (FATALITY[i] + "     ").substr(0, FATALITY[0].length - 5) + end;
});
var APOCALYPSIS = ["\xdb \xdb", "\xdb \xdb", "\xdf\xdb\xdf", " \xdb ", " \xdb "].map(function (y, i) {
    return APOCALYPSE[i].substr(0, 23) + y + APOCALYPSE[i].substr(24);
});

var MOON = ["\xdf\xdf\xdf\xdb\xdb\xdb\xdc", "     \xdb\xdb\xdb\xdc", "     \xdb\xdb\xdb\xdf", "\xdc\xdc\xdc\xdb\xdb\xdb\xdf"];

var STARS = [[5, 21, "\x0f"], [5, 37, "."], [5, 64, "."], [6, 54, "."], [6, 22, "."], [7, 24, "."], [7, 33, "."], [7, 42, "."],
    [7, 60, "\x0f"], [7, 79, "."], [8, 24, "."], [8, 29, "."], [8, 41, "."], [8, 57, "."], [9, 48, "."], [9, 36, "."], [9, 53, "."],
    [9, 19, "."], [10, 22, "."], [10, 4, "."], [10, 56, "."], [10, 6, "."], [10, 49, "."], [10, 15, "."]];

/* Who has been beaten. It is remembered by the browser, if it can */
var MEMORY = 'a-la-salida';

function read_beaten() {
    try {
        return JSON.parse(window.localStorage.getItem(MEMORY)) || {};
    } catch (e) {
        return {};
    }
}

function write_beaten(beaten) {
    try {
        window.localStorage.setItem(MEMORY, JSON.stringify(beaten));
    } catch (e) { /* only until the page is closed */ }
}

function random_int(n) { return Math.floor(Math.random() * n); }

function play_sound(name) {
    var sound = play_sound[name] || (play_sound[name] = new Audio(SOUND_DATA[name]));
    sound.currentTime = 0;
    var playing = sound.play();
    if (playing) playing.catch(function () { /* not allowed */ });
}

/* The keys of a trick, as they are shown. For who looks to the right */
function show_keys(keys) {
    return keys.split('').map(function (k) { return {D: "\x19", U: "\x18", F: "\x1a", B: "\x1b"}[k] || k; }).join(" ");
}

function Game(text, input, scene) {
    var that = this;
    var score = 0;
    var ending = random_int(ENDINGS.length), talk = random_int(GUAYAQUIL.length);
    var fight, player, enemy, typed, night, eternal;
    var beaten = read_beaten(), mourning = false;
    var pressed, asked;          /* the last keys, and what was asked to do */

    /*** Before the fight ***/

    function* wait_key(accept) {
        for (;;) {
            var key = input.read();
            if (key && (!accept || accept(key))) return key;
            yield LOOP_MS;
        }
    }

    function print_meter(row, col, name, value) {
        text.print(row, col, name, 7);
        for (var i = 0; i < 6; i++) text.print(row, col + 10 + i, "\xfe", i < value ? 10 : 8);
    }

    function print_tricks(def, row, col) {
        def.tricks.concat([def.fatality]).forEach(function (t, i) {
            var fatal = i == def.tricks.length;
            text.print(row + i, col, new Array(47).join(" "), 0);
            text.print(row + i, col, show_keys(t.keys), 15);
            text.print(row + i, col + 10, sign(t.name) + (fatal ? " " + sign("(fatality)") : ""), fatal ? 12 : 11);
        });
    }

    function print_controls(row) {
        text.print(row, 5, "\x1b \x1a " + sign("mover") + "   \x18 " + sign("saltar") + "   \x19 " + sign("agacharse") +
                           "   Z " + sign("pi\xa4a") + "   X " + sign("patada") + "   " + sign("C o Shift tapar"), 7);
    }

    function missing() {
        return ROSTER.filter(function (id) { return id != BOSS && !beaten[id]; }).length;
    }

    /* Words that can be typed in the menus. They can not have the letters that
     * choose someone */
    var secrets = {
        LUTO: function () { mourning = true; },          /* to be the last one without beating it */
        HUMO: function () { beaten = {}; write_beaten(beaten); }
    };

    /* The enemy that is pointed at first: the last one. It is not the same
     * character, unless that was what was chosen the last time (by: for whom) */
    function suggest(id, last, by) {
        if (last && (last != id || by == id)) return last;
        var others = ROSTER.filter(function (r) { return r != BOSS || r == id; });
        return others[(others.indexOf(id) + 1) % others.length];
    }

    /* Returns an id, or null to go back. Each one is at its side of the screen,
     * as in the fight, and the list is at the other one */
    function* choose(question, chosen, side) {
        var list = side == PLAYER ? 57 : 5, info = side == PLAYER ? 5 : 34;
        var n = Math.max(0, ROSTER.indexOf(chosen)), word = '', key, step;
        function locked(id) { return id == BOSS && (side == PLAYER ? !mourning && !beaten[BOSS] : missing() > 0); }
        for (;;) {
            var id = ROSTER[n], def = CHARACTERS[id], closed = locked(id);
            text.clear();
            text.print(2, list, question, 14);
            ROSTER.forEach(function (r, i) {
                text.print(4 + i, list, CHOICES[i] + ". " + (locked(r) ? "???" : CHARACTERS[r].name), i == n ? 15 : locked(r) ? 8 : 6);
                if (i == n) text.print(4 + i, list - 2, "\x10", 12);
                if (side == ENEMY && beaten[r]) text.print(4 + i, list + 20, "\xfb", 10);
            });
            text.print(18, list, "Z. Al azar", 6);
            if (closed) {
                text.print(15, info, side == PLAYER ? "Solo sigue a quien lo venci\xa2." : missing() == 1 ? "Falta uno." : "Faltan " + missing() + ".", 8);
            } else {
                text.print(15, info, def.mood, 14);
                print_meter(16, info, "Fuerza", Math.round(def.strength * 5.2 - 2.4));
                print_meter(16, info + 22, "Rapidez", Math.round(def.quick * 4.4 - 1));
                print_meter(17, info, "Aguante", Math.round((def.energy - 50) / 18));
                print_meter(17, info + 22, "Andar", Math.round(def.walk / 34));
                print_tricks(def, 18, info);
            }
            print_controls(23);
            scene.show_model(id, side, side == PLAYER ? 200 : 440, 212, closed ? 8 : null);
            for (step = 0; !step;) {
                key = yield* wait_key();
                if (key == 'escape') return null;
                if (key == 'enter' || key == 'space') {
                    if (!closed) return id;
                } else if (key == 'Z') {
                    var open = ROSTER.filter(function (r) { return !locked(r); });
                    return open[random_int(open.length)];
                } else if (key.length == 1 && CHOICES.indexOf(key) >= 0) {
                    /* The locked one can only be looked at */
                    var wanted = CHOICES.indexOf(key);
                    if (!locked(ROSTER[wanted])) return ROSTER[wanted];
                    step = wanted - n;
                    if (!step) continue;
                } else if (key.length == 1) {
                    word = (word + key).substr(-4);
                    if (secrets[word]) {
                        secrets[word]();
                        play_sound('thor');
                        break;
                    }
                } else {
                    step = {up: -1, left: -1, down: 1, right: 1}[key];
                }
            }
            n = (n + step + ROSTER.length) % ROSTER.length;
        }
    }

    /*** The keyboard in the fight ***/

    function ask(what, value) {
        asked = {what: what, value: value, until: fight.time + (what == 'trick' || what == 'fatality' ? 300 : BUFFER_MS)};
    }

    /* Whether the last keys are the ones of a trick */
    function find_trick() {
        var now = window.performance.now(), keys = '';
        for (var i = pressed.length - 1, next = now; i >= 0 && next - pressed[i][1] < COMBO_MS; i--) {
            keys = pressed[i][0] + keys;
            next = pressed[i][1];
        }
        function matches(t) { return keys.substr(-t.keys.length) == t.keys; }
        if (fight.can_finish(player) && matches(player.def.fatality)) return ask('fatality', true);
        var found = player.def.tricks.filter(matches)[0];
        if (!found) return false;
        if (player.power < POWER_STEP) {
            scene.label(player, "Vac\xa1o", 7);
            return false;
        }
        ask('trick', found);
        return true;
    }

    function* handle_key(key) {
        var side = {left: -1, right: 1}[key];
        if (side || key == 'down' || key == 'up' || key == 'Z' || key == 'X') {
            pressed.push([side ? (side == player.dir ? 'F' : 'B') : {down: 'D', up: 'U'}[key] || key, window.performance.now()]);
            if (pressed.length > 8) pressed.shift();
            if (key == 'up') ask('up', true);
            if ((key == 'Z' || key == 'X') && find_trick() === false) ask(key == 'Z' ? 'punch' : 'kick', true);
        } else if (key == 'enter') {
            yield* pause();
        } else if (key == 'escape') {
            throw LEAVE;
        } else if (key.length == 1) {
            typed = (typed + key).substr(-10);
            for (var word in cheats) {
                if (typed.substr(-word.length) == word) {
                    typed = '';
                    return yield* cheats[word]();
                }
            }
        }
    }

    function controls() {
        var c = {left: input.held('left'), right: input.held('right'), down: input.held('down'), block: input.held('C') || input.held('shift')};
        if (c.left && c.right) c.left = c.right = false;
        if (asked && fight.time > asked.until) asked = null;
        if (asked && fight.free(player)) {
            /* To jump again it can be held */
            c[asked.what] = asked.value;
            asked = null;
        }
        if (input.held('up') && player.y <= 0) c.up = true;
        return c;
    }

    function* pause() {
        text.clear();
        scene.pause(true);
        text.print(8, 26, "Pausa - " + sign(player.name), 14);
        print_tricks(player.def, 10, 22);
        text.print(15, 14, sign("Los trucos gastan una barra de poder. La fatality se puede"), 7);
        text.print(16, 14, sign("hacer cuando la energ\xa1a del otro titila en rojo."), 7);
        print_controls(18);
        text.print(20, 14, sign("Enter o Escape: seguir     S: elegir otra pelea"), 7);
        var key = yield* wait_key(function (key) { return key == 'enter' || key == 'escape' || key == 'S'; });
        if (key == 'S') throw LEAVE;
        text.clear();
        scene.pause(false);
    }

    /*** Words that can be typed in a fight ***/

    function* rain(ch, color) {
        for (var i = 0, drops = []; i < 50; i++) drops.push([5, random_int(80) + 1]);
        for (var k = 0; k < 15; k++) {
            var visible = [];
            drops.forEach(function (d) {
                d[0] += random_int(5) + 1;
                if (d[0] <= 23) visible.push(d.slice());
            });
            visible.forEach(function (d) { text.print(d[0], d[1], ch, color); });
            yield ATTACK_WAIT_MS;
            visible.forEach(function (d) { text.print(d[0], d[1], ' ', color); });
        }
    }

    /* These ones can not be blocked */
    function throw_ball(art, color, size, damage, effect) {
        play_sound('ball');
        fight.shoot(player, {art: ART[art], color: color, size: size, radius: 2 * size, vx: 520 * player.dir, damage: damage / player.strength, effect: effect, y: 60,
                             step: function () { enemy.block = false; }});
    }

    function print_big(lines) {
        scene.lower_banner();
        text.clear();
        lines.forEach(function (line, i) { text.print(3 + i, 40 - Math.floor(lines[0].length / 2), line, 4); });
    }

    function* grow_big(lines) {
        for (var i = 0; i < 5; i++) {
            text.print(7 + i, 40 - Math.floor(lines[0].length / 2), lines[4], 4);
            yield 80;
        }
    }

    function set_energy(n) { return function (f) { f.energy = f.total = n; }; }

    var cheats = {
        ETERNA: function* () { eternal = true; [player, enemy].forEach(set_energy(1000000)); },
        FLYING: function* () { player.flying = true; },
        DOWN: function* () { player.flying = false; },
        GODWAR: function* () { [player, enemy].forEach(set_energy(1000)); },
        BEGOD: function* () { set_energy(1000)(player); },
        SHADOW: function* () { player.hidden = true; player.safe = 1e9; },
        BLOOD: function* () { yield* rain("\xdc", 4); player.energy = player.total; },
        SUPER: function* () { player.strength *= 2; },
        PAUSE: function* () { yield* pause(); },
        NIGHT: function* () { night = true; },
        FATAL: function* () {
            enemy.energy = 0;
            player.y = 0;
            fight.decides[PLAYER] = true;
            fight.start_fatality(player);
        },
        THOR: function* () {
            for (var i = 0; i < 20; i++) {
                player.color = i % 2 ? 15 : 12;
                play_sound('thor');
                yield 12;
            }
            player.color = null;
            fight.drain = fight.drain ? 2 * fight.drain : 6;
        },
        CARE: function* () { enemy.strength = 0; },
        ACID: function* () {
            yield* rain("|", 10);
            [player, enemy].forEach(function (f) {
                f.energy = Math.max(1, f.energy - Math.floor(f.total / 10));
                scene.blood(f, 40);
            });
        },
        SNOW: function* () { yield* rain("*", 15); enemy.frozen = 3500; },
        FIRE: function* () { throw_ball('fire', 14, 9, 16, 'burn'); },
        ICE: function* () { throw_ball('ring', 11, 9, 2, 'freeze'); },
        NUKE: function* () { throw_ball('cannonball', 14, 20, enemy.total / 2, 'burn'); },
        DUMB: function* () { enemy.dumb = true; },
        EXIT: function* () { throw EXIT; },
        QUIT: function* () { throw EXIT; },
        DOOM: function* () {
            for (var i = 0; i < 4; i++) {
                for (var row = 1; row <= 24; row++) text.print(row, 1, new Array(81).join("\xdb"), [4, 6, 12, 14][i]);
                yield ATTACK_WAIT_MS;
            }
            fight.kill(player, 'letters');
            fight.kill(enemy, 'letters');
            var end = in_latin ? APOCALYPSIS : APOCALYPSE;
            print_big(end);
            yield* grow_big(end);
            play_sound('doom');
        },
        EVIL: function* () { scene.evil = !scene.evil; },
        ';': function* () { fight.kill(enemy, 'letters'); }
    };

    /* In the middle of the row, over what was there */
    function print_centered(row, string, color) {
        string = sign(string);
        var left = Math.floor((30 - string.length) / 2);
        text.print(row, 26, new Array(left + 1).join(" ") + string + new Array(31 - left - string.length).join(" "), color);
    }

    function print_status() {
        print_centered(1, String(score), 14);
        print_centered(2, scene.evil ? "Evil Mode" : "", 12);
        print_centered(3, eternal ? "Infinito" : "", 10);
        print_centered(4, enemy.dumb ? "Imb\x82cil" : "", 11);
        print_centered(24, fight.time < 5000 ? "Enter: pausa y trucos" : "", 7);
        if (night) {
            MOON.forEach(function (line, i) { text.print(6 + i, 10, line, 15); });
            STARS.forEach(function (s) { text.print(s[0] + 1, s[1], s[2], 15); });
        }
    }

    /*** The fight ***/

    /* wins: the rounds that each one has won. Returns the side of the winner, or
     * null if both died */
    function* run_round(id, other, wins, number) {
        player = new Body(id, PLAYER, 170);
        enemy = new Body(other, ENEMY, 470);
        fight = new Fight(player, enemy, scene);
        fight.wins = wins;
        fight.decides = wins.map(function (n) { return n == ROUNDS_TO_WIN - 1; });
        typed = '';
        pressed = [];
        asked = null;
        night = eternal = false;
        text.clear();
        scene.start_fight(fight);
        print_status();
        scene.show_banner(number == 3 ? "Desempate" : "Round " + number, 15);
        yield 1300;
        scene.hide_banner();
        if (other == CHARACTERS[id].double) scene.talk(MEETING[(number - 1) % MEETING.length]);
        input.clear();

        while (!fight.over) {
            for (var key = input.read(); key; key = input.read()) yield* handle_key(key);
            if (!fight.in_cinema() && !fight.over) print_status();
            var before = enemy.energy;
            fight.step(TICK_MS, controls());
            score += 10 * Math.max(0, Math.round(before - enemy.energy));
            yield TICK_MS;
        }
        if (player.dead && enemy.dead) return null;
        var side = player.dead ? ENEMY : PLAYER;
        if (side == PLAYER) score += player.energy == player.total ? 200 : 100;
        scene.win(fight.bodies[side]);
        return side;
    }

    /* At random, but not the same one twice in a row */
    function next_ending() {
        ending = (ending + 1 + random_int(ENDINGS.length - 1)) % ENDINGS.length;
        return ENDINGS[ending];
    }

    /* The ones that do not fight. They only talk, and the player wins, but nobody
     * dies. Whether to do it again */
    function* run_meeting(id, other, rival) {
        player = new Body(id, PLAYER, 215);
        enemy = new Body(other, ENEMY, 425);
        enemy.dumb = true;
        fight = new Fight(player, enemy, scene);
        text.clear();
        scene.choose_stage(other, 1);
        scene.start_fight(fight);
        print_centered(24, "Enter: seguir", 7);
        talk = (talk + 1) % GUAYAQUIL.length;
        yield 1300;
        scene.talk(GUAYAQUIL[talk]);
        input.clear();
        while (scene.talking()) {
            for (var key = input.read(); key; key = input.read()) {
                if (key == 'escape') throw LEAVE;
                if (key == 'enter') scene.hurry();
            }
            fight.step(TICK_MS, {});
            yield TICK_MS;
        }
        yield 500;
        fight.wins[PLAYER] = ROUNDS_TO_WIN;
        score += 200;
        beaten[rival] = true;
        write_beaten(beaten);
        scene.win(player);
        scene.show_banner("\xadLo charlaste!", 14);
        return yield* ask_again("otra charla");
    }

    function* ask_again(again) {
        print_centered(24, "Enter: elegir   R: " + again, 7);
        input.clear();
        var key = yield* wait_key(function (key) { return key == 'enter' || key == 'R'; });
        stop_music();
        return key == 'R';
    }

    /* The first one that wins two rounds. Whether to fight again */
    function* run_fight(id, other) {
        var wins = [0, 0], side, rival = other;
        in_latin = id == 'francisco';
        /* Someone who is not in the menu, instead of a second copy */
        if (id == other && CHARACTERS[id].double) other = CHARACTERS[id].double;
        if (CHARACTERS[other].peaceful) return yield* run_meeting(id, other, rival);
        scene.choose_stage(other, 1);
        make_music(id);
        make_music(other);
        for (var number = 1; ; number++) {
            side = yield* run_round(id, other, wins, number);
            if (side !== null) wins[side]++;
            if (side === null || fight.fatality || wins[side] == ROUNDS_TO_WIN) break;
            yield 400;
            scene.show_banner(fight.bodies[side].name, NAME_COLORS[side]);
            yield 1900;
            if (other != rival) scene.choose_stage(other, number + 1);
        }
        var won = side == PLAYER;
        if (won) {
            beaten[rival] = true;
            write_beaten(beaten);
        }
        if (fight.fatality) {
            if (won) score += 500;
            var big = in_latin ? FATALITAS : FATALITY;
            print_big(big);
            yield* grow_big(big);
            play_music(fight.fatality.id);
            scene.show_banner(fight.fatality.def.fatality.name, won ? 14 : 12);
            yield 300;
        } else if (side !== null) {
            yield 500;
        }
        if (fight.fatality) { /* its name is already there */ }
        else if (won) scene.show_banner(next_ending()[WOMEN.indexOf(other) >= 0 ? 'woman' : 'man'], 14);
        else scene.show_banner(next_ending()[side === null ? 'both' : 'lost'], 12);
        return yield* ask_again("revancha");
    }

    that.main = function* () {
        var id = null, other = null, by = null, rival;
        for (;;) {
            score = 0;
            for (var playing = true; playing;) {
                in_latin = false;
                play_menu_music();
                id = yield* choose("\xa8Qui\x82n sos?", id, PLAYER);
                if (!id) break;
                rival = yield* choose("\xa8A qui\x82n esper\xa0s?", suggest(id, other, by), ENEMY);
                if (!rival) continue;
                other = rival;
                by = id;
                stop_music();
                try {
                    while (yield* run_fight(id, other)) { /* again */ }
                } catch (e) {
                    if (e === EXIT) playing = false;
                    else if (e !== LEAVE) throw e;
                }
            }
        }
    };
}

var LEAVE = {};              /* the fight, to choose another */
var EXIT = {};

function run_game(container, logo) {
    var text = new TextScreen(80, 24);
    var scene = new Scene(text);
    var display = new Display(container, logo);
    var game = new Game(text, new Input(), scene).main();
    var due = window.performance.now(), last = due;

    function frame(now) {
        window.requestAnimationFrame(frame);
        /* The rules advance in their own time, not once per frame */
        if (now - due > 100) due = now - 100;
        while (due <= now) due += game.next().value;
        scene.render(display.context, now, Math.min(50, Math.max(1, now - last)));
        display.show(now - last);
        last = now;
    }
    window.requestAnimationFrame(frame);
}
