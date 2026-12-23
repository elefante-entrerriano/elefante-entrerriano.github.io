/* The rules of a fight. The same ones for both fighters: the only difference
 * is that one is moved by the keyboard and the other by think().
 *
 * Distances are in units of the screen (640 of width), and heights go up from
 * the ground. Nothing is drawn here: the scene is told what happens. */

var TICK_MS = 10;
var GRAVITY = 1500;
var MIN_X = 36, MAX_X = 604;
var POWER_STEP = 100, MAX_POWER = 300;     /* a trick costs one step */
var NEARLY_DEAD = 0.15;                    /* of the energy, for a fatality */
var DIZZY_MS = 4200;

/* hit: when it hits, from 0 to 1. level: 'high' passes over the ones that are
 * crouching; 'low' must be blocked crouching, and 'over' standing */
var MOVES = {
    punch:      {pose: 'punch', ms: 300, hit: 0.34, damage: 5, reach: 44, level: 'high', push: 110},
    kick:       {pose: 'kick', ms: 430, hit: 0.36, damage: 8, reach: 54, level: 'mid', push: 190},
    low_punch:  {pose: 'punch', ms: 300, hit: 0.34, damage: 4, reach: 42, level: 'mid', push: 90},
    low_kick:   {pose: 'kick', ms: 450, hit: 0.38, damage: 7, reach: 52, level: 'low', push: 120},
    air_punch:  {pose: 'punch', ms: 420, hit: 0.2, damage: 6, reach: 38, level: 'over', push: 120},
    air_kick:   {pose: 'kick', ms: 480, hit: 0.2, damage: 9, reach: 46, level: 'over', push: 180}
};

function limit(x, a, b) { return Math.max(a, Math.min(b, x)); }

/* What changes in a fight of someone of the roster */
function Body(id, side, x) {
    var def = CHARACTERS[id];
    Object.assign(this, {
        id: id, def: def, name: def.name, side: side, dir: side ? -1 : 1,
        total: def.energy, energy: def.energy, strength: def.strength,
        x: x, y: 0, vx: 0, vy: 0, crouch: false, block: false, guard: 100, power: POWER_STEP,
        attack: null, pose: null, script: null, wait: 0,
        stun: 0, safe: 0, hits: 0, frozen: 0, dizzy: 0, slow: 0,
        burn: 0, burn_color: 12, burn_rate: 0,
        color: null, hidden: false, flying: false, dead: false,
        fx: {},                  /* for the fatalities; see Fighter */
        ai: {wait: 400, guard: 0, move: 0, crouch: false, seen: null}
    });
}

function Fight(player, enemy, scene) {
    var that = this;
    var bodies = [player, enemy];
    var stop = 0;                /* everything stops for a moment in each hit */
    var cinema = null, cinema_wait = 0;

    that.bodies = bodies;
    that.shots = [];
    that.scene = scene;
    that.time = 0;
    that.over = false;
    that.fatality = null;        /* who did it */
    /* For each side, whether this round would be the last one if it wins. The
     * others end with a simple fall, and without fatalities */
    that.decides = [true, true];
    that.wins = [0, 0];          /* rounds */
    that.drain = 0;              /* energy that the enemy loses per second */

    that.other = function (b) { return bodies[1 - b.side]; };

    /* The space between them */
    that.gap = function () {
        return Math.abs(player.x - enemy.x) - player.def.front - enemy.def.front;
    };

    function free(b) { return !b.attack && !b.script && b.stun <= 0 && b.frozen <= 0 && !b.dizzy && !b.dead; }
    that.free = free;

    that.can_finish = function (b) {
        var foe = that.other(b);
        return that.decides[b.side] && !cinema && !that.over && !foe.dead && foe.energy <= NEARLY_DEAD * foe.total;
    };

    /*** Hits ***/

    /* o: damage, level, push, stun, effect, trick. Whether it was not blocked */
    that.apply = function (from, to, o) {
        if (to.dead || cinema) return false;
        var scale = from.strength, damage = o.damage * scale;
        var where = [to.x + (from.x < to.x ? -1 : 1) * to.def.front * 0.5, to.y + to.def.tall * (to.crouch ? 0.35 : o.level == 'low' ? 0.2 : 0.62)];
        var away = o.away || (from.x <= to.x ? 1 : -1);
        if (to.block && to.stun <= 0 && !to.dizzy && !to.frozen &&
            !(o.level == 'low' && !to.crouch) && !(o.level == 'over' && to.crouch)) {
            to.guard -= damage * 2.4 / to.def.guard;
            to.vx = away * o.push * 0.9 / to.def.weight;
            if (o.trick) to.energy = Math.max(1, to.energy - Math.ceil(damage * 0.15));
            from.power = Math.min(MAX_POWER, from.power + damage * 0.6);
            stop = 30;
            if (to.guard <= 0) {
                to.guard = 100;
                to.stun = 900;
                to.block = false;
                scene.label(to, "Quiebre", 12);
            }
            scene.blocked(to, where);
            return false;
        }
        to.energy = Math.max(0, to.energy - (scale ? Math.max(1, Math.round(damage)) : 0));
        to.power = Math.min(MAX_POWER, to.power + damage * 1.1);
        from.power = Math.min(MAX_POWER, from.power + damage * 1.6);
        /* The heavy ones do not even notice the small hits */
        var solid = to.def.armor && damage < to.def.armor && !o.effect;
        if (!solid) {
            to.stun = Math.max(to.stun, (o.stun || 170 + 9 * damage));
            to.attack = to.script = to.pose = null;
            to.vx = away * o.push / to.def.weight;
            if (to.y > 2) to.vy = Math.max(to.vy, 160);
            /* Nobody can be hit forever */
            if (++to.hits >= 5) {
                to.hits = 0;
                to.safe = 700;
                to.vx = away * 420;
            }
        }
        if (to.frozen && o.effect != 'freeze') to.frozen = 0;
        if (o.effect) effects[o.effect](to, from, away);
        stop = 45 + 2 * Math.min(20, damage);
        scene.hurt(to, where, damage, away);
        if (to.energy <= 0) knock_out(to, from);
        return true;
    };

    var effects = {
        freeze: function (b) { b.frozen = 1500; },
        burn: function (b) { b.burn = 1600; b.burn_rate = 4; b.burn_color = 12; },
        poison: function (b) { b.burn = 4200; b.burn_rate = 2.6; b.burn_color = 10; },
        stun: function (b) { b.stun = Math.max(b.stun, 800); },
        slow: function (b) { b.slow = 3000; },
        pull: function (b, from, away) { b.vx = -away * 560; b.stun = 420; },
        lift: function (b) { b.vy = 430; b.y = Math.max(b.y, 3); }
    };

    /* Not dead yet: it can be finished */
    function knock_out(b, by) {
        if (b.dizzy || b.dead || !that.decides[by.side]) return that.kill(b);
        b.energy = 0;
        b.dizzy = DIZZY_MS;
        b.burn = b.frozen = 0;
        b.color = null;
        b.attack = b.script = b.pose = null;
        b.block = b.crouch = false;
        that.shots = [];
        scene.finish(b, by);
    }
    that.knock_out = knock_out;

    that.kill = function (b, mode) {
        if (b.dead) return;
        b.energy = 0;
        b.dead = that.over = true;
        b.dizzy = b.stun = b.frozen = 0;
        b.color = null;
        scene.die(b, mode);
    };

    /* Whether the attack arrives */
    function near(from, to, reach, level) {
        var d = (to.x - from.x) * from.dir;
        if (d < -24 || d > from.def.front + reach + to.def.front) return false;
        if (to.safe > 0) return false;
        if (level == 'over') return from.y < to.y + to.def.tall;
        if (level == 'high' && to.crouch && to.y < 2) return false;
        return to.y - from.y < (level == 'low' ? 24 : 58);
    }

    that.strike = function (from, o) {
        var to = that.other(from);
        return near(from, to, o.reach, o.level) && that.apply(from, to, o);
    };

    that.near = near;

    /*** What the fighters do ***/

    that.start_attack = function (b, kick) {
        var type = (b.y > 2 ? 'air_' : b.crouch ? 'low_' : '') + (kick ? 'kick' : 'punch'), m = MOVES[type];
        b.attack = {type: type, pose: m.pose, move: m, t: 0, ms: m.ms / b.def.quick, done: false};
        b.block = false;
        scene.sound(m.pose);
    };

    /* Whether there was enough power */
    that.start_trick = function (b, trick) {
        if (b.power < POWER_STEP || !free(b) && !(b.attack && b.attack.t < 90)) return false;
        b.power -= POWER_STEP;
        b.attack = null;
        b.block = b.crouch = false;
        b.script = trick.run(that, b, that.other(b));
        b.wait = 0;
        scene.label(b, trick.name, 15);
        return true;
    };

    that.start_fatality = function (b) {
        if (!that.can_finish(b)) return false;
        var foe = that.other(b);
        [b, foe].forEach(function (x) {
            x.attack = x.script = x.pose = null;
            x.stun = x.frozen = x.burn = x.vx = x.vy = x.y = 0;
            x.color = null;
            x.block = x.crouch = false;
        });
        foe.dizzy = 1e9;
        foe.energy = 0;
        that.shots = [];
        b.dir = b.x < foe.x ? 1 : -1;
        foe.dir = -b.dir;
        scene.start_fatality(b);
        cinema = (function* () {
            yield 350;
            yield* b.def.fatality.run(that, b, foe);
            foe.dead = true;
            b.pose = null;
            yield 700;
            that.fatality = b;
            that.over = true;
        })();
        cinema_wait = 0;
        return true;
    };

    that.in_cinema = function () { return !!cinema; };

    /* c: left, right, up, down, block, punch, kick, trick, fatality */
    function act(b, c, ms) {
        b.block = b.crouch = false;
        if (c.fatality && that.start_fatality(b)) return;
        if (c.trick && that.start_trick(b, c.trick)) return;
        var walk = b.def.walk * (b.slow > 0 ? 0.45 : 1), way = (c.right ? 1 : 0) - (c.left ? 1 : 0);
        if (b.y > 2) {
            if (c.punch || c.kick) that.start_attack(b, c.kick);
            if (b.flying) b.vx = way * walk;
            return;
        }
        b.crouch = !!c.down;
        if (c.punch || c.kick) return that.start_attack(b, c.kick);
        if (c.block) {
            b.block = true;
            b.vx = 0;
        } else if (c.up) {
            b.vy = 540 * Math.sqrt(b.def.jump);
            b.y = 3;
            b.vx = way * walk * 1.35;
            b.crouch = false;
        } else {
            /* Going back is slower */
            b.vx = c.down ? 0 : way * walk * (way == b.dir ? 1 : 0.8);
        }
    }

    function run_attack(b, ms) {
        var a = b.attack, u;
        a.t += ms;
        u = a.t / a.ms;
        if (b.y <= 2) {
            b.vx *= 0.9;
            b.crouch = a.type.indexOf('low') == 0;
        }
        if (!a.done && u >= a.move.hit && u < a.move.hit + (a.move.level == 'over' ? 0.6 : 0.2)) {
            if (near(b, that.other(b), a.move.reach * b.def.reach, a.move.level)) {
                a.done = true;
                that.apply(b, that.other(b), a.move);
            }
        }
        if (b.attack == a && (u >= 1 || a.landed)) b.attack = null;
    }

    function step_body(b, c, ms) {
        var s = ms / 1000;
        b.safe = Math.max(0, b.safe - ms);
        b.slow = Math.max(0, b.slow - ms);
        b.guard = Math.min(100, b.guard + (b.block ? 3 : 16) * s);
        if (!b.dead && !b.dizzy) b.power = Math.min(MAX_POWER, b.power + 7 * s);
        if (b.burn > 0) {
            b.burn = Math.max(0, b.burn - ms);
            /* It can not kill */
            b.energy = Math.max(1, b.energy - b.burn_rate * s);
            b.color = b.burn > 0 && Math.floor(b.burn / 90) % 2 ? b.burn_color : null;
        }
        if (b.frozen > 0) {
            b.frozen = Math.max(0, b.frozen - ms);
            b.color = b.frozen > 0 ? 11 : null;
            b.vx *= 0.9;
        } else if (b.dizzy) {
            b.dizzy -= ms;
            b.vx *= 0.93;
            if (b.dizzy <= 0) that.kill(b);
        } else if (b.dead) {
            b.vx *= 0.93;
        } else if (b.stun > 0) {
            b.stun -= ms;
            if (b.y <= 2) b.vx *= 0.955;
        } else {
            b.hits = 0;
            if (b.script) {
                b.wait -= ms;
                while (b.script && b.wait <= 0) {
                    var next = b.script.next();
                    /* Being hit in the middle of it cancels it */
                    if (next.done) b.script = b.pose = null;
                    else b.wait += next.value;
                }
            } else if (b.attack) {
                run_attack(b, ms);
            } else {
                act(b, c, ms);
            }
        }
        /* Movement */
        if (b.flying && !b.dead) {
            b.y += (64 - b.y) * 0.06;
            b.vy = 0;
            if (b.stun > 0 || b.attack) b.vx *= 0.95;
        } else if (b.y > 0 || b.vy > 0) {
            b.vy -= GRAVITY * s;
            b.y += b.vy * s;
            if (b.y <= 0) {
                b.y = b.vy = 0;
                if (b.attack && b.attack.type.indexOf('air') == 0) b.attack.landed = true;
                scene.landed(b);
            }
        }
        b.x = limit(b.x + b.vx * s, MIN_X, MAX_X);
    }

    /* They can not be in the same place, unless one jumps over the other */
    function separate() {
        var together = player.def.front + enemy.def.front, d = enemy.x - player.x;
        if (Math.abs(player.y - enemy.y) > 60 || player.dead || enemy.dead) return;
        var over = together * 0.92 - Math.abs(d);
        if (over <= 0) return;
        var way = d > 0 || d == 0 && player.dir > 0 ? 1 : -1, w = player.def.weight + enemy.def.weight;
        var push = Math.min(over, 5);
        player.x = limit(player.x - way * push * enemy.def.weight / w, MIN_X, MAX_X);
        enemy.x = limit(enemy.x + way * push * player.def.weight / w, MIN_X, MAX_X);
    }

    /*** Shots: x, y, vx, vy, g, art, color, damage, level, effect, owner... ***/

    that.shoot = function (from, o) {
        that.shots.push(Object.assign({owner: from, dir: from.dir, x: from.x + from.dir * from.def.front, y: 84, vx: 0, vy: 0, g: 0,
                                       age: 0, life: 2600, spin: 0, angle: 0, size: 6, radius: 10, level: 'mid', push: 200, trick: true}, o));
    };

    function step_shot(s, ms) {
        var to = that.other(s.owner), k = ms / 1000;
        s.age += ms;
        if (s.step) s.step(s, to, k);
        s.vy -= s.g * k;
        s.x += s.vx * k;
        s.y += s.vy * k;
        s.angle += s.spin * k;
        if (s.age > s.life || s.x < -60 || s.x > 700) return false;
        if (s.g && s.y < 6) {
            if (s.bounce) {
                s.y = 6;
                s.vy = Math.abs(s.vy) * s.bounce;
            } else {
                scene.splash(s);
                return false;
            }
        }
        var tall = to.def.tall * (to.crouch ? 0.6 : 1);
        if (Math.abs(s.x - to.x) < to.def.front * 0.6 + s.radius && s.y > to.y - s.radius && s.y < to.y + tall + s.radius * 0.5 && to.safe <= 0 && !to.dead) {
            that.apply(s.owner, to, Object.assign({}, s, {away: s.vx ? (s.vx > 0 ? 1 : -1) : 0}));
            scene.splash(s);
            if (!s.pierce) return false;
            to.safe = 260;
        }
        return true;
    }

    /*** Everything ***/

    /* controls: for the player, or null: then it plays alone */
    that.step = function (ms, controls) {
        if (stop > 0) {
            stop -= ms;
            return;
        }
        that.time += ms;
        if (cinema) {
            cinema_wait -= ms;
            while (cinema_wait <= 0) {
                var next = cinema.next();
                if (next.done) {
                    cinema_wait = 1e9;
                    break;
                }
                cinema_wait += next.value;
            }
            /* There are also shots that are only seen */
            that.shots = that.shots.filter(function (s) {
                s.age += ms;
                s.x += s.vx * ms / 1000;
                s.y += s.vy * ms / 1000;
                return s.age < s.life;
            });
            return;
        }
        if (that.drain && !enemy.dizzy && !enemy.dead) {
            enemy.energy = Math.max(0, enemy.energy - that.drain * ms / 1000);
            if (enemy.energy <= 0) knock_out(enemy, player);
        }
        bodies.forEach(function (b) {
            var foe = that.other(b);
            step_body(b, b == player && controls ? controls : think(that, b, foe, ms), ms);
            if (free(b) && b.y <= 2 && Math.abs(foe.x - b.x) > 6) b.dir = foe.x > b.x ? 1 : -1;
        });
        if (cinema) return;
        separate();
        that.shots = that.shots.filter(function (s) { return step_shot(s, ms); });
    };
}

/*** Who moves the enemy. ai is its personality (see roster.js):
 *
 *   distance  how far it likes to be, in units
 *   attack    probability of attacking when it is near
 *   block     ... of blocking an attack
 *   jump      ... of jumping, to avoid something or to arrive
 *   retreat   ... of going back after attacking, or when someone is near
 *   crouch    ... of crouching, and of attacking the feet
 *   magic     ... of doing a trick when it has the power
 *   cruel     ... of doing its fatality
 *   react     milliseconds that it takes to decide something
 *   temper    how much it changes when it is losing: with more than 0 it
 *             becomes aggressive, and with less, a coward */
function think(fight, me, foe, ms) {
    var p = me.def.ai, m = me.ai, c = {}, gap = fight.gap(), chance = Math.random;
    var forward = foe.x > me.x ? 'right' : 'left', back = foe.x > me.x ? 'left' : 'right';
    if (me.dumb || me.dead || foe.dead) return c;
    m.wait -= ms;
    m.guard -= ms;

    if (foe.dizzy) {
        /* It takes its time */
        if (m.verdict === undefined) {
            m.verdict = chance() < p.cruel;
            m.wait = 700 + 700 * chance();
        }
        if (gap > 26) c[forward] = true;
        else if (m.wait < 0) c[m.verdict ? 'fatality' : 'kick'] = true;
        return c;
    }

    var losing = 1 - me.energy / me.total, anger = p.temper * losing;
    var attack = limit(p.attack + 0.35 * anger, 0.05, 0.95), retreat = limit(p.retreat - 0.4 * anger, 0, 0.9);
    var distance = Math.max(0, p.distance * (1 - 0.7 * anger));

    /* Something is coming */
    var threat = foe.attack && !foe.attack.done && gap < 70 ? foe.attack : null;
    fight.shots.forEach(function (s) {
        if (s.owner == foe && Math.abs(s.x - me.x) < 40 + me.def.front + 0.22 * Math.abs(s.vx)) threat = s;
    });
    if (foe.script && gap < 90) threat = threat || foe.script;
    if (threat && threat !== m.seen) {
        m.seen = threat;
        var luck = chance(), level = threat.move ? threat.move.level : threat.level;
        if (luck < p.block) {
            m.guard = 380;
            m.low = level == 'low' ? chance() < 0.75 : level == 'over' ? chance() < 0.2 : chance() < 0.4;
        } else if (luck < p.block + p.jump * 0.6) {
            c.up = c[chance() < 0.5 ? forward : back] = true;
            return c;
        }
    }
    if (m.guard > 0) {
        c.block = true;
        c.down = m.low;
        return c;
    }

    if (me.y > 2) {
        if (gap < 34 && me.vy < 60 && chance() < 0.06 + 0.1 * attack) c[chance() < 0.6 ? 'kick' : 'punch'] = true;
        return c;
    }

    if (m.wait <= 0) {
        m.wait = p.react * (0.5 + chance());
        m.move = 0;
        m.crouch = false;
        var cornered = me.x < MIN_X + 30 || me.x > MAX_X - 30;
        if (me.power >= POWER_STEP && chance() < p.magic) {
            var tricks = me.def.tricks.filter(function (t) { return gap >= t.range[0] && gap <= t.range[1] && !(t.heal && losing < 0.35); });
            if (tricks.length) {
                c.trick = tricks[Math.floor(chance() * tricks.length)];
                return c;
            }
        }
        if (gap < 40 * me.def.reach) {
            if (chance() < attack) {
                var low = foe.block && !foe.crouch ? 0.7 : p.crouch * 0.6;
                if (chance() < low) c.down = c.kick = true;
                else c[foe.crouch || chance() < 0.5 ? 'kick' : 'punch'] = true;
                m.wait = p.react * (0.3 + 0.5 * chance()) + 200;
                if (chance() < retreat) m.after = back;
                return c;
            }
            if (cornered && chance() < 0.5) c.up = c[forward] = true;
            else if (chance() < retreat) m.move = back;
            else if (chance() < p.crouch) m.crouch = true;
            else if (chance() < p.jump * 0.3) c.up = c[chance() < 0.5 ? forward : back] = true;
        } else if (gap > distance + 20) {
            if (chance() < p.jump * 0.35 && gap < 210) c.up = c[forward] = true;
            else if (chance() < 0.55 + 0.45 * attack) m.move = forward;
        } else if (gap < distance - 25 && !cornered && chance() < 0.3 + retreat) {
            m.move = back;
        } else if (chance() < attack * 0.7 || cornered) {
            /* It is where it wants to be, but someone has to do something */
            m.move = forward;
            m.wait += 160;
        } else {
            m.move = chance() < 0.4 ? back : 0;
        }
    }
    if (m.after && !me.attack) {
        m.move = m.after;
        m.after = null;
        m.wait = 220 + 200 * chance();
    }
    if (m.move) c[m.move] = true;
    if (m.crouch) c.down = true;
    return c;
}
