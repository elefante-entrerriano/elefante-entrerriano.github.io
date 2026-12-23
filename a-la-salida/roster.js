/* Who fights: their numbers, their tricks, their fatality and their
 * personality. What they look like is in fighters.js.
 *
 * The keys of the tricks: D down, F forward, B back, and then Z or X. */

/*** Things that fly ***/

/* Drawn as if they went to the right */
var ART = {
    egg: piece(["/oo\\", "\\oo/"], [2, 1], [" aa", " aa"]),
    fire: piece([" ~=*@)", "~==@O@", " ~=*@)"], [4, 1.5], [" 4cee", "44ceff", " 4cee"]),
    flame: piece(["~*@", "=@O"], [2, 1], ["4ce", "cef"]),
    wave: piece(["-)))", "=)))", "-)))"], [2, 1.5]),
    quack: piece(["CUAC!"], [2.5, 0.5]),
    missile: piece(["*~}=##>"], [4, 0.5], ["ec7   c"]),
    venom: piece([" o@", "oO@"], [2, 1]),
    slime: piece(["(@@)", "`~~~"], [2, 1]),
    ring: piece(["(@)", "(@)"], [1.5, 1]),
    bolt: piece(["-=<*>"], [3, 0.5]),
    spike: piece(["--=>>"], [3, 0.5]),
    water: piece(["~~~~~O", "~~~~~O"], [3, 1]),
    cannonball: piece(["/##\\", "\\##/"], [2, 1]),
    bomb: piece(["\\|/", "(#)", " V "], [1.5, 1.5]),
    mine: piece([" * ", "/X\\"], [1.5, 1.5], [" c"]),
    quake: piece(["^A^", "AMA"], [1.5, 1]),
    scythe: piece([" ▄██▄", "█▀  █", "    █"], [2.5, 1.5]),
    skull: piece(["/oo\\", "\\HH/"], [2, 1]),
    ball: piece(["/*\\", "\\*/"], [1.5, 1]),
    note: piece(["♫"], [0.5, 0.5]),
    phone: piece(["▄██▄", "█  █"], [2, 1]),
    dino: piece(["    ▄██°▄", "▄  ▄███▀▀", " █████   ", "  █ ▀█   "], [4.5, 2], ["       f"]),
    horse: piece(["      ▄█▄  ", "  ▄▄▄███°█▄", "\\██████  ▀ ", " █▀  ▀█    "], [5.5, 2], ["      8  ", "      888c"]),
    tiger: piece(["        ▄▄^▄^ ", "~~▄█#█#█#█°°█▄", "   █▀  █▀  ▀▀ "], [7, 1.5], ["", "    8 8 8 cc"]),
    letter: piece(["┌──────┐", "│\\__/ │", "└──────┘"], [4, 1.5], ["", "      c"]),
    bird: piece(["\\\\_ ", "=██°>", " ▀▀ "], [2.5, 1.5], ["", "   8e"]),
    plume: piece(["~≈≈≈>"], [2.5, 0.5]),
    bottle: piece(["▄", "█", "█"], [0.5, 1.5], ["e"]),
    bill: piece(["[$1]"], [2, 0.5]),
    dollar: piece(["┌────────────┐", "│1  (°_°)   1│", "│1   1964   1│", "└────────────┘"], [7, 2], ["", " f  fffff   f", " f   ffff   f"]),
    half: piece(["┌─────/", "│1  (°\\", "│1   19/", "└─────\\"], [3.5, 2], ["", " f  ff", " f   ff"]),
    coin: piece([" ▄██▄ ", "██$$██", " ▀██▀ "], [3, 1.5], ["", "  88"]),
    novel: piece(["▄▄▄▄", "█≡≡█", "▀▀▀▀"], [2, 1.5], ["", " ee"]),
    river: piece(["  ▄≈▄ ~  ", "≈~≈≈≈≈≈~≈"], [4.5, 1], ["   f"]),
    bolas: piece(["O-.-O", "  |  ", "  O  "], [2.5, 1], [" 8 8", "  8"]),
    ashtray: piece(["\\▄▄▄/"], [2.5, 0.5]),
    cup: piece([" ▄██▄ ", " ████ ", " ▀██▀ ", "  ██  ", " ▄██▄ ", " ████ "], [3, 3], ["", "", "", "", " aaaa", " aaaa"]),
    mountain: piece(["         ▄^▄          ", "      ▄^^/^\\^▄   ▄    ", "    ▄/^/^^/^^^\\▄^^\\▄  ", "  ▄/^^/^^/^^\\^^^/^^^\\▄", " /^^/^^^/^^^^\\^/^^\\^^^\\"], [11, 5], ["         fff", "      ffffffff   f", "        ff ff   ff"]),
    curtain: piece(["▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒", "▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒", "▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒", "▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒", "▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒", "▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒", "▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀"], [8, 7], ["cccccccccccccccc", "", "", "", "", "", "eeeeeeeeeeeeeeee"]),
    plane: piece(["▄▄              ", "███▄▄▄▄▄▄▄▄▄▄▄  ", "▀█████████████°▄", "     ▀███▀      "], [8, 2], ["", "", "bb            1"]),
    people: piece([" o ", "/#\\", "/ \\"], [1.5, 3], [" 7"]),
    book: piece(["┌───┬───┐", "│≡≡≡│≡≡≡│", "│≡≡≡│≡≡≡│", "└───┴───┘"], [4.5, 4], ["", " fff fff", " fff fff"]),
    halo: piece(["(═══)"], [2.5, 0.5])
};

/*** Kinds of tricks. range: from which distances the enemy uses it ***/

function trick(name, keys, range, run, more) { return Object.assign({name: name, keys: keys, range: range, run: run}, more); }

function* pose(me, type, ms) {
    me.pose = type;
    me.vx = 0;
    yield ms;
}

/* Things that are thrown. o: as in Fight.shoot(), and
 *   n, every  how many, and the time between them
 *   speed     forward */
function shot(name, keys, art, color, o) {
    return trick(name, keys, o.range || [60, 420], function* (fight, me) {
        yield* pose(me, o.pose || 'punch', o.charge || 160);
        for (var i = 0; i < (o.n || 1); i++) {
            fight.scene.sound('ball');
            fight.shoot(me, Object.assign({art: ART[art], color: color, vx: me.dir * o.speed}, o, o.spread ? {vy: (i - (o.n - 1) / 2) * o.spread} : null));
            yield o.every || 120;
        }
        yield 160;
    });
}

/* Runs until it hits */
function rush(name, keys, type, o) {
    return trick(name, keys, [30, 230], function* (fight, me, foe) {
        yield* pose(me, 'cast', 130);
        me.pose = type;
        for (var t = 0; t < 480; t += 10) {
            me.vx = me.dir * o.speed;
            if (o.level == 'low') me.crouch = true;
            if (t % 60 == 0) fight.scene.dust(me);
            if (fight.near(me, foe, 16, o.level)) {
                for (var i = 0; i < (o.n || 1); i++) {
                    fight.scene.sound(type);
                    fight.strike(me, Object.assign({reach: 40, trick: true, push: 260}, o));
                    yield 90;
                }
                break;
            }
            yield 10;
        }
        me.vx = 0;
        yield 180;
    });
}

/* Many hits without moving */
function flurry(name, keys, o) {
    return trick(name, keys, [-20, 40], function* (fight, me) {
        for (var i = 0; i < o.n; i++) {
            me.pose = i % 2 && !o.same ? 'kick' : 'punch';
            yield 45;
            fight.scene.sound(me.pose);
            var last = i == o.n - 1;
            if (fight.strike(me, {reach: 58, level: 'mid', damage: o.damage, push: last ? 320 : 24, stun: last ? 0 : 240, trick: true}) && o.steal) {
                me.energy = Math.min(me.total, me.energy + o.steal);
            }
            me.pose = null;
            yield 45;
        }
        yield 160;
    });
}

/* Jumps on the other one */
function leap(name, keys, o) {
    return trick(name, keys, [20, 260], function* (fight, me, foe) {
        yield* pose(me, 'cast', 110);
        me.y = 3;
        me.vy = 660;
        me.vx = limit((foe.x - me.x) / 0.86, -420, 420);
        me.pose = 'kick';
        yield 60;
        while (me.y > 0) {
            if (me.vy < 0 && Math.abs(me.x - foe.x) < 20) me.vx = 0;
            yield 10;
        }
        me.vx = 0;
        fight.scene.quake();
        if (Math.abs(me.x - foe.x) < me.def.front + foe.def.front + 14 && foe.y < 40) {
            fight.apply(me, foe, Object.assign({level: 'over', push: 330, trick: true}, o));
        }
        yield 240;
    });
}

/* A line that arrives at once. o: chars, color, y, back (what it does to
 * who does it) */
function beam(name, keys, o) {
    return trick(name, keys, o.range || [40, 420], function* (fight, me, foe) {
        yield* pose(me, 'cast', o.charge || 330);
        me.pose = o.pose || 'punch';
        fight.scene.sound('ball');
        var from = [me.x + me.dir * me.def.front, o.y || 92];
        var hit = !(o.level == 'high' && foe.crouch) && foe.y < (o.y || 92) && foe.safe <= 0 && (foe.x - me.x) * me.dir > 0;
        fight.scene.line(from, [hit ? foe.x : me.dir > 0 ? 700 : -60, hit && !o.straight ? foe.y + foe.def.tall * 0.6 : from[1]], o.chars, o.color, 300);
        if (hit && fight.apply(me, foe, Object.assign({level: 'mid', push: 260, trick: true}, o)) && o.steal) {
            me.energy = Math.min(me.total, me.energy + o.steal);
        }
        yield 340;
    });
}

/* Things that fall on the other one */
function rain(name, keys, art, color, o) {
    return trick(name, keys, [70, 420], function* (fight, me, foe) {
        yield* pose(me, 'cast', 260);
        for (var i = 0; i < o.n; i++) {
            fight.shoot(me, Object.assign({art: ART[art], color: color, x: foe.x + (i % 2 ? 1 : -1) * 26 * Math.random() * (i ? 1.6 : 0), y: 330, vy: -160, g: 420, level: 'over', push: 90}, o));
            fight.scene.sound('ball');
            yield o.every || 130;
        }
        yield 200;
    });
}

function teleport(name, keys) {
    return trick(name, keys, [40, 400], function* (fight, me, foe) {
        yield* pose(me, 'cast', 120);
        fight.scene.smoke(me);
        me.hidden = true;
        yield 190;
        var side = foe.x > 320 ? -1 : 1, x = foe.x - foe.dir * (me.def.front + foe.def.front + 8);
        me.x = x > MIN_X && x < MAX_X ? x : foe.x + side * (me.def.front + foe.def.front + 8);
        me.dir = foe.x > me.x ? 1 : -1;
        me.hidden = false;
        fight.scene.smoke(me);
        me.pose = 'kick';
        yield 110;
        fight.scene.sound('kick');
        fight.strike(me, {reach: 54, level: 'mid', damage: 11, push: 280, trick: true});
        yield 220;
    });
}

function heal(name, keys, amount) {
    return trick(name, keys, [110, 420], function* (fight, me) {
        me.pose = 'cast';
        me.vx = 0;
        for (var i = 0; i < 10; i++) {
            yield 75;
            me.energy = Math.min(me.total, me.energy + amount / 10);
            fight.scene.sparkle(me);
        }
    }, {heal: true});
}

/*** Fatalities ***/

function* tween(ms, f) {
    for (var t = 0; t < ms; t += TICK_MS) {
        f(t / ms);
        yield TICK_MS;
    }
    f(1);
}

/* Moves until there is some distance between them */
function* approach_to(fight, me, foe, gap) {
    var x0 = me.x, x1 = limit(foe.x - me.dir * (me.def.front + foe.def.front + gap), MIN_X, MAX_X);
    yield* tween(Math.abs(x1 - x0) / 0.35 + 10, function (u) { me.x = x0 + (x1 - x0) * u; });
}

/* They are not cruel: people from here end up in absurd ways, but whole */

function* prop_moves(ms, p, x0, y0, x1, y1) {
    yield* tween(ms, function (u) { p.x = x0 + (x1 - x0) * u; p.y = y0 + (y1 - y0) * u; });
}

/* The hotel, the piano and all the rest */
function* demolish(fight, me, foe) {
    yield* approach_to(fight, me, foe, 14);
    for (var i = 0; i < 12; i++) {
        me.pose = i % 2 ? 'cast' : 'punch';
        fight.scene.sound('punch');
        fight.shoot(me, {art: ART.note, color: 9 + i % 7, x: foe.x, y: 90, vx: 300 * (Math.random() - 0.5), vy: 120 + 160 * Math.random(), size: 14, life: 900});
        foe.fx.rot = 0.12 * (i % 2 ? 1 : -1);
        if (i % 3 == 2) fight.scene.quake(8);
        yield 110;
    }
    foe.fx.rot = 0;
    me.pose = null;
    fight.scene.gore(foe, 'letters');
    yield 1500;
}

/* They come from everywhere */
function* millions(fight, me, foe) {
    me.pose = 'cast';
    var crowd = [];
    for (var i = 0; i < 26; i++) {
        var side = i % 2 ? 1 : -1;
        crowd.push({p: fight.scene.prop(ART.people, [7, 15, 11, 14, 6][i % 5], foe.x + side * 420, 0, 6 + i % 3), from: foe.x + side * (380 + 16 * i), to: foe.x + side * (4 + 3.4 * i), step: i});
    }
    fight.scene.sound('doom');
    yield* tween(1700, function (u) {
        crowd.forEach(function (c) {
            c.p.x = c.from + (c.to - c.from) * Math.min(1, u * 1.15);
            c.p.y = 6 * Math.abs(Math.sin(u * 30 + c.step));
        });
        if (u > 0.75) foe.y = 260 * (u - 0.75);
    });
    /* They carry it away */
    var x0 = foe.x, way = -me.dir;
    way = foe.x > 320 ? 1 : -1;
    yield* tween(1500, function (u) {
        foe.x = x0 + way * 480 * u * u;
        foe.fx.rot = 0.25 * Math.sin(u * 20);
        crowd.forEach(function (c) { c.p.x = c.to + way * 480 * u * u; c.p.y = 6 * Math.abs(Math.sin(u * 30 + c.step)); });
    });
    foe.fx.hide = true;
    foe.fx.rot = 0;
    yield 300;
}

/* It tears the impossible bill, wakes up, and the one it was dreaming with is
 * not there. The coin is */
function* wake(fight, me, foe) {
    me.pose = 'cast';
    var x = (me.x + foe.x) / 2, bill = fight.scene.prop(ART.dollar, 10, x, 190, 9);
    yield* tween(900, function (u) { bill.y = 190 + 5 * Math.sin(u * 9); });
    bill.gone = true;
    fight.scene.sound('kick');
    var halves = [-1, 1].map(function (side) {
        var p = fight.scene.prop(ART.half, 10, x + side * 16, 190, 9);
        p.mirror = side > 0;
        return p;
    });
    yield* tween(1100, function (u) {
        halves.forEach(function (p, i) {
            var side = i ? 1 : -1;
            p.x = x + side * (16 + 60 * u + 14 * Math.sin(u * 11));
            p.y = 190 * (1 - u * u);
            p.angle = side * 1.4 * Math.sin(u * 8);
        });
    });
    halves.forEach(function (p) { p.gone = true; });
    me.pose = null;
    /* Less and less real */
    fight.scene.sound('thor');
    for (var i = 0; i < 9; i++) {
        foe.hidden = i % 2 == 0;
        fight.scene.sparkle(foe);
        yield 60 + 28 * i;
    }
    yield* tween(1100, function (u) {
        foe.y = 50 * u;
        foe.fx.sy = 1 + 0.35 * u;
        if (Math.random() < 0.3) fight.scene.sparkle(foe);
    });
    foe.fx.hide = true;
    foe.y = 0;
    var coin = fight.scene.prop(ART.coin, 15, foe.x, 150, 8);
    yield* tween(420, function (u) { coin.y = 8 + 142 * (1 - u * u); coin.angle = 2 * Math.PI * u; });
    fight.scene.sound('ball');
    yield* tween(300, function (u) { coin.y = 8 + 22 * Math.sin(u * Math.PI); coin.angle = 2 * Math.PI * u; });
    coin.angle = 0;
    yield 700;
}

/* Walking to the horizon */
function* leave(fight, me, foe) {
    me.pose = 'cast';
    yield 500;
    me.pose = null;
    var x0 = foe.x;
    foe.dir = foe.x > 320 ? -1 : 1;
    yield* tween(2600, function (u) {
        foe.x = x0 + (320 - x0) * u;
        foe.fx.sx = foe.fx.sy = 1 - 0.95 * u;
        foe.y = 78 * u + 3 * Math.abs(Math.sin(u * 40)) * (1 - u);
    });
    foe.fx.hide = true;
    yield 500;
}

/* Something very big falls on it */
function* weight(fight, me, foe) {
    me.pose = 'cast';
    var cup = fight.scene.prop(ART.cup, 14, foe.x, 520, 22);
    yield 700;
    yield* tween(330, function (u) { cup.y = 520 - 390 * u * u; });
    foe.fx.sy = 0.08;
    foe.fx.sx = 1.6;
    fight.scene.sound('kick');
    fight.scene.quake(16);
    fight.scene.dust(foe);
    yield* tween(300, function (u) { cup.y = 130 + 24 * Math.sin(u * Math.PI); });
    fight.scene.quake(8);
    for (var i = 0; i < 10; i++) {
        fight.scene.sparkle(foe);
        yield 90;
    }
}

/* As an old television */
function* switch_off(fight, me, foe) {
    me.pose = 'punch';
    fight.scene.sound('ball');
    yield 500;
    foe.color = 15;
    fight.scene.sound('thor');
    yield* tween(260, function (u) { foe.fx.sy = 1 - 0.97 * u; foe.fx.sx = 1 + 0.9 * u; foe.y = 66 * u; });
    yield 240;
    yield* tween(340, function (u) { foe.fx.sx = 1.9 * (1 - 0.98 * u); });
    yield 500;
    foe.fx.hide = true;
    me.pose = null;
    yield 500;
}

/* Everything exists to end in a book */
function* library(fight, me, foe) {
    me.pose = 'cast';
    yield 500;
    var book = fight.scene.prop(ART.book, 6, foe.x, 0, 11);
    fight.scene.sound('thor');
    var x0 = foe.x;
    yield* tween(1500, function (u) {
        foe.fx.sx = foe.fx.sy = 1 - 0.96 * u;
        foe.fx.rot = 9 * u;
        foe.y = 60 * (1 - u) * Math.sin(u * Math.PI) + 60 * u;
        if (Math.random() < 0.2) fight.scene.sparkle(foe);
    });
    foe.fx.hide = true;
    foe.fx.rot = 0;
    me.pose = null;
    fight.scene.sound('kick');
    yield* tween(250, function (u) { book.y = 16 * Math.sin(u * Math.PI); });
    foe.x = x0;
    yield 700;
}

/* It goes up as a kite */
function* kite(fight, me, foe) {
    yield* approach_to(fight, me, foe, 8);
    me.crouch = true;
    yield 420;
    me.crouch = false;
    me.pose = 'kick';
    fight.scene.sound('kick');
    fight.scene.quake(12);
    var x0 = foe.x;
    yield* tween(1500, function (u) {
        foe.x = x0 + 60 * Math.sin(u * 9);
        foe.y = 420 * u;
        foe.fx.rot = 0.6 * Math.sin(u * 9) + u;
        foe.fx.sx = foe.fx.sy = 1 - 0.6 * u;
        if (u > 0.2) me.pose = null;
        if (Math.random() < 0.2) fight.scene.sparkle(me);
    });
    foe.fx.hide = true;
    foe.fx.rot = 0;
    yield 500;
}

/* Folded, and sent by post */
function* post(fight, me, foe) {
    me.pose = 'cast';
    yield 400;
    yield* tween(300, function (u) { foe.fx.sy = 1 - 0.7 * u; });
    fight.scene.sound('punch');
    yield* tween(300, function (u) { foe.fx.sx = 1 - 0.75 * u; });
    fight.scene.sound('punch');
    foe.fx.hide = true;
    var letter = fight.scene.prop(ART.letter, 15, foe.x, 24, 9);
    me.pose = null;
    yield 650;
    var x0 = foe.x, way = foe.x > 320 ? 1 : -1;
    fight.scene.sound('ball');
    yield* tween(1100, function (u) {
        letter.x = x0 + way * 460 * u * u;
        letter.y = 24 + 190 * u;
        letter.angle = 0.25 * Math.sin(u * 14);
    });
    letter.gone = true;
    yield 300;
}

/* The Andes grow under its feet */
function* andes(fight, me, foe) {
    me.pose = 'cast';
    var m = fight.scene.prop(ART.mountain, 7, foe.x, -150, 13);
    fight.scene.sound('doom');
    yield* tween(1500, function (u) {
        m.y = -150 + 150 * u;
        foe.y = 125 * u;
        foe.fx.sx = foe.fx.sy = 1 - 0.6 * u;
        fight.scene.quake(5);
    });
    /* And it is cold up there */
    yield* tween(700, function (u) { foe.fx.rot = 0.08 * Math.sin(u * 60); foe.color = u > 0.5 ? 11 : null; });
    foe.fx.rot = 0;
    foe.color = 11;
    yield 700;
}

function* curtain_falls(fight, me, foe) {
    me.pose = 'cast';
    yield 350;
    var c = fight.scene.prop(ART.curtain, 4, foe.x, 330, 11);
    yield* tween(520, function (u) { c.y = 330 * (1 - u * u); });
    fight.scene.sound('kick');
    fight.scene.quake(7);
    foe.fx.hide = true;
    yield 900;
    yield* tween(900, function (u) { c.y = 340 * u * u; });
    c.gone = true;
    me.pose = null;
    yield 400;
}

function* ascend(fight, me, foe) {
    me.pose = 'cast';
    foe.pose = 'cast';
    var halo = fight.scene.prop(ART.halo, 14, foe.x, 300, 8);
    yield* prop_moves(700, halo, foe.x, 300, foe.x, foe.def.tall + 14);
    fight.scene.sound('thor');
    yield* tween(2300, function (u) {
        foe.y = 390 * u * u;
        halo.y = foe.y + foe.def.tall + 14;
        halo.x = foe.x;
        foe.color = Math.floor(u * 16) % 2 ? 15 : null;
        if (Math.random() < 0.2) fight.scene.sparkle(foe);
    });
    halo.gone = true;
    foe.fx.hide = true;
    foe.pose = null;
    yield 300;
}

/* The black plane takes it far away */
function* exile(fight, me, foe) {
    me.pose = 'cast';
    var way = foe.x > me.x ? 1 : -1, plane = fight.scene.prop(ART.plane, 8, foe.x - way * 640, 210, 11), x0 = foe.x;
    plane.mirror = way < 0;
    fight.scene.sound('doom');
    yield* tween(900, function (u) { plane.x = x0 - way * 640 * (1 - u); plane.y = 210 - 50 * u; });
    fight.scene.sound('ball');
    yield* tween(1100, function (u) {
        plane.x = x0 + way * 640 * u;
        plane.y = 160 + 90 * u;
        foe.x = plane.x;
        foe.y = Math.max(0, plane.y - 150);
        foe.fx.rot = 0.5 * way * Math.min(1, u * 4) + 0.2 * Math.sin(u * 20);
    });
    foe.fx.hide = true;
    foe.fx.rot = 0;
    plane.gone = true;
    me.pose = null;
    yield 500;
}

function* run_over(fight, me, foe) {
    var x0 = me.x;
    me.pose = 'cast';
    yield* tween(300, function (u) { me.x = x0 - me.dir * 24 * u; });
    me.pose = null;
    for (var i = 0; i < 3; i++) {
        var from = me.x, to = i % 2 ? limit(foe.x - me.dir * 170, 40, 600) : limit(foe.x + me.dir * 170, 40, 600), crushed = false;
        yield* tween(620, function (u) {
            me.x = from + (to - from) * u;
            if (!crushed && Math.abs(me.x - foe.x) < 40) {
                crushed = true;
                foe.fx.sy = [0.35, 0.18, 0.08][i];
                foe.fx.sx = [1.2, 1.35, 1.6][i];
                fight.scene.sound('kick');
                fight.scene.quake(9);
                fight.scene.blood(foe, 70);
            }
        });
        yield 80;
    }
    me.dir = foe.x > me.x ? 1 : -1;
}

function* harvest(fight, me, foe) {
    fight.scene.smoke(me);
    me.hidden = true;
    yield 420;
    me.x = limit(foe.x - me.dir * (me.def.front + foe.def.front + 4), MIN_X, MAX_X);
    me.hidden = false;
    fight.scene.smoke(me);
    me.pose = 'cast';
    yield 620;
    me.pose = 'kick';
    yield 70;
    fight.scene.sound('punch');
    fight.scene.slash(foe, 0.5, 0.35);
    fight.scene.ghost(foe);
    foe.color = 8;
    yield 700;
    fight.scene.gore(foe, 'letters');
    yield 1800;
}

/*** The list ***/

/* energy; strength: multiplies the damage; walk: units per second; quick: how
 * fast its attacks are; jump: how high; weight: how much the hits move it;
 * guard: how much it can block before the guard breaks; reach: of its
 * attacks; armor: hits smaller than this do not stop it; front, tall: its size.
 * For ai, see think() in fight.js. */
var CHARACTERS = {
    charly: {
        name: "Charly", mood: "Siempre cae de pie.",
        energy: 73, strength: 0.81, walk: 160, quick: 1.2, jump: 1.4, weight: 0.9, guard: 0.7, reach: 1.15, front: 24, tall: 142,
        ai: {distance: 50, attack: 0.65, block: 0.15, jump: 0.85, retreat: 0.3, crouch: 0.15, magic: 0.35, cruel: 0.6, react: 150, temper: 0.4},
        tricks: [shot("Cuchillos", 'DFZ', 'note', 14, {speed: 340, damage: 5, n: 3, every: 100, spread: 60, y: 90, size: 14, effect: 'stun'}),
                 leap("Me tir\x82 por vos", 'FFX', {damage: 16}),
                 flurry("Rasgu\xa4a las piedras", 'BFZ', {n: 6, damage: 3, same: true})],
        fatality: {name: "Pegando abajo", keys: 'DDDZ', run: demolish}
    },
    evita: {
        name: "Mar\xa1a Eva", mood: "Volver\xa0.",
        energy: 99, strength: 1.10, walk: 155, quick: 1.15, jump: 1, weight: 0.9, guard: 1.2, reach: 1, front: 24, tall: 142,
        ai: {distance: 140, attack: 0.6, block: 0.4, jump: 0.2, retreat: 0.4, crouch: 0.15, magic: 0.5, cruel: 0.6, react: 190, temper: 0.6},
        tricks: [shot("Ning\xa3n ladrillo", 'DFZ', 'wave', 14, {speed: 420, damage: 12, y: 96, pose: 'cast'}),
                 rain("Nace un derecho", 'DDX', 'bottle', 10, {n: 5, damage: 7, spin: 7, size: 9}),
                 heal("Jirones de mi vida", 'DDZ', 18)],
        fatality: {name: "Ser\x82 millones", keys: 'FBFZ', run: millions}
    },
    fierro: {
        name: "Fierro", mood: "Aqu\xa1 se pone a cantar.",
        energy: 111, strength: 1.01, walk: 135, quick: 1, jump: 0.9, weight: 1.2, guard: 1, reach: 1.15, front: 28, tall: 142,
        ai: {distance: 40, attack: 0.7, block: 0.35, jump: 0.1, retreat: 0.2, crouch: 0.25, magic: 0.35, cruel: 0.8, react: 210, temper: 0.5},
        tricks: [shot("Desat\x82 las tres mar\xa1as", 'DFZ', 'bolas', 7, {speed: 360, damage: 8, effect: 'slow', y: 50, spin: 14, size: 8}),
                 rush("Por fin en una topada", 'FFZ', 'punch', {speed: 470, damage: 14, level: 'mid'}),
                 flurry("Ni las moscas se me arriman", 'BFX', {n: 5, damage: 3.2})],
        fatality: {name: "Vaca yendo...", keys: 'FFBZ', run: leave}
    },
    messi: {
        name: "Lionel", mood: "No trates de analizarlo, s\xa2lo disfrutalo.",
        energy: 98, strength: 1.09, walk: 190, quick: 1.35, jump: 1, weight: 0.8, guard: 0.9, reach: 1, front: 24, tall: 142,
        ai: {distance: 60, attack: 0.65, block: 0.25, jump: 0.2, retreat: 0.4, crouch: 0.25, magic: 0.4, cruel: 0.4, react: 150, temper: 0.3},
        tricks: [shot("Gol seiscientos", 'DFZ', 'ball', 15, {speed: 420, vy: 170, g: 420, damage: 13, y: 40, spin: 12, size: 7, pose: 'kick'}),
                 teleport("La cadera de Boateng", 'DBX'),
                 rush("Getafe", 'FFX', 'kick', {speed: 520, damage: 11, level: 'low'})],
        fatality: {name: "La tercera", keys: 'DBFZ', run: weight}
    },
    susana: {
        name: "Susana", mood: "Atiende cuando quiere.",
        energy: 134, strength: 1.28, walk: 140, quick: 1, jump: 0.8, weight: 1, guard: 0.9, reach: 1, front: 24, tall: 142,
        ai: {distance: 130, attack: 0.6, block: 0.3, jump: 0.1, retreat: 0.35, crouch: 0.1, magic: 0.5, cruel: 0.5, react: 220, temper: 0.4},
        tricks: [shot("Shock", 'DFZ', 'phone', 15, {speed: 380, damage: 9, effect: 'stun', y: 92, spin: 8, size: 8}),
                 shot("Vivo?", 'DFX', 'dino', 10, {speed: 230, damage: 13, y: 24, size: 8, level: 'low', effect: 'lift', pose: 'cast'}),
                 shot("Cenicerazo", 'DBZ', 'ashtray', 7, {speed: 260, vy: 260, g: 640, damage: 14, spin: 10, size: 9, y: 100, range: [90, 280]})],
        fatality: {name: "Corte", keys: 'BFFZ', run: switch_off}
    },
    borges: {
        name: "Jorge Luis", mood: "El otro, el mismo.",
        energy: 90, strength: 1.18, walk: 95, quick: 0.95, jump: 0.6, weight: 0.9, guard: 1.6, reach: 1.2, front: 24, tall: 142,
        ai: {distance: 130, attack: 0.5, block: 0.7, jump: 0.02, retreat: 0.4, crouch: 0.1, magic: 0.6, cruel: 0.4, react: 190, temper: 0.2},
        tricks: [teleport("Milagro secreto", 'DBX'),
                 shot("Aciaga joya", 'DFZ', 'tiger', 14, {speed: 400, damage: 14, y: 26, size: 7, pose: 'cast'}),
                 beam("El peor de los pecados", 'BFZ', {chars: "\xec*\xfa", color: 11, damage: 12, charge: 380})],
        fatality: {name: "El olvido", keys: 'DBDX', run: library},
        double: 'otro'
    },
    /* Borges at nineteen, as in his story "El otro". Only for who fights
     * against Borges being Borges: nobody can choose it */
    otro: {
        name: "El otro", mood: "Cree que lo est\xa0 so\xa4ando.", secret: true,
        energy: 98, strength: 1.4, walk: 135, quick: 1.05, jump: 0.85, weight: 0.85, guard: 1.5, reach: 1.05, front: 24, tall: 142,
        ai: {distance: 120, attack: 0.55, block: 0.55, jump: 0.05, retreat: 0.3, crouch: 0.1, magic: 0.6, cruel: 0.5, react: 200, temper: 0.4},
        tricks: [shot("Los demonios", 'DFZ', 'novel', 12, {speed: 400, damage: 13, y: 84, spin: 7, size: 9, pose: 'cast'}),
                 shot("Her\xa0clito", 'DDX', 'river', 11, {speed: 330, damage: 11, y: 8, level: 'low', pose: 'kick', effect: 'lift'}),
                 beam("Hydre-univers", 'BFZ', {chars: "*\xf7\xfa\xf7", color: 14, damage: 12, charge: 380})],
        fatality: {name: "Vigilia", keys: 'DBDX', run: wake}
    },
    maradona: {
        name: "Diego", mood: "Quiere volver a ser Diego Armando Maradona.",
        energy: 88, strength: 0.88, walk: 170, quick: 1.25, jump: 1, weight: 1.1, guard: 0.8, reach: 1, front: 24, tall: 142,
        ai: {distance: 10, attack: 0.8, block: 0.15, jump: 0.3, retreat: 0.1, crouch: 0.2, magic: 0.35, cruel: 0.6, react: 150, temper: 0.7},
        tricks: [shot("Igual le hago el gol", 'DFZ', 'ball', 15, {speed: 480, damage: 12, y: 50, spin: 14, size: 7, pose: 'kick'}),
                 rush("Un poco con la cabeza", 'FFZ', 'punch', {speed: 500, damage: 13, level: 'mid', effect: 'lift'}),
                 flurry("Segurola y Habana", 'BFX', {n: 6, damage: 2.9})],
        fatality: {name: "Barrilete c\xa2smico", keys: 'DFDX', run: kite}
    },
    cristina: {
        name: "Cristina", mood: "Toma la palabra. No la suelta.",
        energy: 123, strength: 1.12, walk: 130, quick: 1, jump: 0.7, weight: 1, guard: 1.3, reach: 1, front: 24, tall: 142,
        ai: {distance: 120, attack: 0.6, block: 0.45, jump: 0.05, retreat: 0.25, crouch: 0.1, magic: 0.5, cruel: 0.7, react: 210, temper: 0.6},
        tricks: [beam("Y un poquito a m\xa1", 'DBZ', {chars: "8=", color: 11, damage: 8, effect: 'pull', charge: 220, y: 84}),
                 shot("Sinceramente", 'DFZ', 'letter', 15, {speed: 380, damage: 12, y: 86, spin: 3, size: 6}),
                 shot("No se hagan rulos", 'BFX', 'wave', 13, {speed: 330, damage: 6, y: 80, n: 2, every: 240, pose: 'cast'})],
        fatality: {name: "Posdata", keys: 'FBFX', run: post}
    },
    sanmartin: {
        name: "San Mart\xa1n", mood: "Ser\xa0 lo que deba ser.",
        energy: 95, strength: 0.93, walk: 140, quick: 1.05, jump: 1, weight: 1.2, guard: 1.3, reach: 1.3, front: 24, tall: 142,
        ai: {distance: 40, attack: 0.68, block: 0.45, jump: 0.12, retreat: 0.15, crouch: 0.15, magic: 0.35, cruel: 0.6, react: 200, temper: 0.4},
        tricks: [rush("Opiniones pol\xa1ticas", 'FFZ', 'punch', {speed: 480, damage: 14, level: 'mid'}),
                 shot("Sordos ruidos", 'DFZ', 'horse', 6, {speed: 340, damage: 6, y: 28, size: 7, n: 3, every: 200, pose: 'cast'}),
                 leap("Paso de Los Patos", 'DBX', {damage: 15})],
        fatality: {name: "Esos inmensos montes", keys: 'DDDX', run: andes},
        double: 'bolivar'
    },
    /* Only for who is San Martin and waits for San Martin. They do not fight:
     * see run_meeting() in game.js */
    bolivar: {
        name: "Bol\xa1var", mood: "", secret: true, peaceful: true,
        energy: 95, strength: 1, walk: 140, quick: 1, jump: 1, weight: 1.2, guard: 1, reach: 1, front: 24, tall: 142, tricks: []
    },
    moria: {
        name: "Moria", mood: "Ya sab\x82s de d\xa2nde colgarte.",
        energy: 98, strength: 0.95, walk: 140, quick: 1.1, jump: 0.9, weight: 1.1, guard: 0.9, reach: 1.1, front: 30, tall: 173,
        ai: {distance: 40, attack: 0.72, block: 0.25, jump: 0.2, retreat: 0.2, crouch: 0.1, magic: 0.4, cruel: 0.7, react: 190, temper: 0.5},
        tricks: [shot("Se calla el decorado", 'DFZ', 'plume', 13, {speed: 440, damage: 5, n: 3, every: 90, spread: 80, y: 105, size: 7}),
                 flurry("Lengua karateca", 'FFZ', {n: 7, damage: 2.7, same: true}),
                 shot("Playa Franka", 'BFX', 'water', 11, {speed: 340, damage: 5, n: 3, every: 110, y: 88, push: 320})],
        fatality: {name: "Tel\xa2n", keys: 'BDFZ', run: curtain_falls}
    },
    francisco: {
        name: "Francisco", mood: "Pugnemus, pontifex.",
        energy: 106, strength: 0.99, walk: 110, quick: 0.95, jump: 0.7, weight: 1.1, guard: 1.6, reach: 1.25, front: 24, tall: 142,
        ai: {distance: 110, attack: 0.5, block: 0.65, jump: 0.03, retreat: 0.3, crouch: 0.05, magic: 0.5, cruel: 0.3, react: 220, temper: 0.1},
        tricks: [shot("Laudato si'", 'DFZ', 'bird', 15, {speed: 330, damage: 12, y: 96, size: 7}),
                 heal("Hospital de campa\xa4a", 'DDZ', 20),
                 beam("Lumen fidei", 'BFZ', {chars: "*+", color: 14, damage: 13, charge: 420, straight: true, y: 100, level: 'high'})],
        fatality: {name: "Gloria", keys: 'DFDZ', run: ascend}
    },
    menem: {
        name: "Carlos Sa\xa3l", mood: "Lo hizo.",
        energy: 149, strength: 1.26, walk: 190, quick: 0.9, jump: 0.6, weight: 1.7, guard: 1, reach: 1, front: 50, tall: 116,
        ai: {distance: 60, attack: 0.65, block: 0.25, jump: 0.05, retreat: 0.3, crouch: 0.05, magic: 0.4, cruel: 0.7, react: 230, temper: 0.2},
        tricks: [rush("Es m\xa1a, m\xa1a, m\xa1a", 'FFX', 'kick', {speed: 620, damage: 14, level: 'mid'}),
                 rain("Salariazo", 'DDZ', 'bill', 10, {n: 6, damage: 6, spin: 4, size: 8, every: 110}),
                 leap("Jap\xa2n en hora y media", 'DBX', {damage: 15})],
        fatality: {name: "S\xa1ganme", keys: 'BBFX', run: run_over}
    },
    peron: {
        name: "Juan Domingo", mood: "Vuelve.",
        energy: 125, strength: 1.12, walk: 120, quick: 0.95, jump: 0.8, weight: 1.3, guard: 1.3, reach: 1, front: 24, tall: 142,
        ai: {distance: 90, attack: 0.62, block: 0.45, jump: 0.05, retreat: 0.2, crouch: 0.1, magic: 0.45, cruel: 0.7, react: 220, temper: 0.5},
        tricks: [shot("Tronar el escarmiento", 'DFZ', 'wave', 15, {speed: 360, damage: 13, y: 92, pose: 'cast'}),
                 shot("La m\xa0s maravillosa m\xa3sica", 'DDX', 'quake', 7, {speed: 330, damage: 11, y: 8, level: 'low', pose: 'kick', effect: 'lift'}),
                 teleport("Avi\xa2n negro", 'DBX')],
        fatality: {name: "Puerta de Hierro", keys: 'BFBX', run: exile}
    },
    mirtha: {
        name: "Mirtha", mood: "Ya estaba ac\xa0.",
        energy: 112, strength: 1.16, walk: 120, quick: 0.95, jump: 0.9, weight: 1.3, guard: 1.2, reach: 1.3, front: 38, tall: 148,
        ai: {distance: 50, attack: 0.7, block: 0.48, jump: 0.08, retreat: 0.15, crouch: 0.2, magic: 0.42, cruel: 1, react: 180, temper: 0.3},
        tricks: [teleport("Rosas rococ\xa2 rosadas", 'DBX'),
                 shot("La vueltita", 'DFZ', 'scythe', 15, {speed: 420, damage: 9, y: 80, spin: 16, size: 7, pierce: true, life: 1900, step: function (s, to, k) {
                     /* It comes back */
                     s.vx -= s.dir * 460 * k;
                 }}),
                 beam("El p\xa3blico se renueva", 'BFZ', {chars: "\xf7~", color: 13, damage: 11, steal: 9, charge: 400})],
        fatality: {name: "Las masitas de Yiya", keys: 'DBFX', run: harvest}
    }
};

/* The ones that can be chosen */
var ROSTER = Object.keys(CHARACTERS).filter(function (id) { return !CHARACTERS[id].secret; });

/* The last one: only for who has beaten all the others */
var BOSS = 'mirtha';
