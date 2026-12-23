/* What is seen: the figures and the place where they are.
 *
 * The rules (fight.js) say where each fighter is and what it is doing; here
 * everything moves smoothly towards that. Positions are in units: x as in the
 * rules, and y goes down, unlike there. */

var PLAYER = 0, ENEMY = 1;

var GROUND_Y = 344;              /* where the fighters stand */
var FIGURE_SIZE = 6;             /* the width of the characters of the fighters */

function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

/* Goes from x to target in about tau milliseconds */
function approach(x, target, dt, tau) { return target + (x - target) * Math.exp(-dt / tau); }

/* How extended an attack is, from the start (0) to the end (1): a small windup,
 * the hit, and back */
function attack_curve(t) {
    if (t <= 0 || t >= 1) return 0;
    if (t < 0.12) return -0.2 * t / 0.12;
    if (t < 0.32) { var u = (t - 0.12) / 0.2; return -0.2 + 1.2 * (1 - (1 - u) * (1 - u)); }
    if (t < 0.52) return 1;
    var v = (t - 0.52) / 0.48;
    return 1 - v * v * (3 - 2 * v);
}

/* What is seen of a Body (see fight.js). body.fx, for the fatalities: sx and sy
 * (size), rot (angle) and hide */
function Fighter(body) {
    var that = this;
    var look = LOOKS[body.id];

    that.side = body.side;
    that.body = body;
    that.look = look;
    that.color = look.color;
    that.x = body.x;
    that.y = body.y;
    that.face = body.dir;
    that.speed = 0;
    that.phase = 0;              /* of the steps */
    that.time = 1000 * Math.random();
    that.punch = that.kick = that.hurt = that.walk = that.win = that.fall = 0;
    that.crouch = that.block = that.air = 0;
    that.dead = that.winner = that.gone = that.talking = false;
    that.talk = 0;
    that.wounds = 0;
    that.pool = 0;               /* of blood */
    that.blocked = 0;            /* time since it blocked something */

    that.update = function (dt) {
        var old = that.x, a = body.attack;
        that.x = approach(that.x, body.x, dt, 22);
        that.y = approach(that.y, body.y, dt, 18);
        /* It turns as a sheet of paper */
        that.face = approach(that.face, body.dir * 1.02, dt, 45);
        that.face = clamp(that.face, -1, 1);
        if (Math.abs(that.face) < 0.12) that.face = 0.12 * body.dir;
        if (!body.frozen) that.time += dt;
        that.speed = approach(that.speed, 1000 * (that.x - old) / dt, dt, 60);
        var walking = that.y < 3 && !(body.stun > 0) && !body.dizzy && !body.dead;
        that.walk = approach(that.walk, walking ? clamp(Math.abs(that.speed) / 70, 0, 1) : 0, dt, 60);
        that.phase += (that.x - old) * body.dir * 0.065;
        function extended(pose) { return a && a.pose == pose ? attack_curve(a.t / a.ms) : body.pose == pose ? 1 : 0; }
        that.punch = approach(that.punch, extended('punch'), dt, a ? 12 : 28);
        that.kick = approach(that.kick, extended('kick'), dt, a ? 12 : 28);
        that.hurt = approach(that.hurt, body.dizzy ? 0.45 + 0.35 * Math.sin(that.time * 0.005) : body.stun > 0 ? 1 : 0, dt, body.stun > 0 ? 20 : 80);
        that.crouch = approach(that.crouch, body.crouch || body.dizzy ? (body.dizzy ? 0.3 : 1) : 0, dt, 40);
        that.block = approach(that.block, body.block ? 1 : 0, dt, 35);
        that.air = approach(that.air, body.y > 6 && !body.flying ? 1 : 0, dt, 60);
        that.win = approach(that.win, that.winner || body.pose == 'cast' ? 1 : 0, dt, that.winner ? 200 : 50);
        that.talk = approach(that.talk, that.talking ? 1 : 0, dt, 120);
        that.wounds = Math.min(4, Math.floor(4.7 * (1 - Math.max(0, body.energy) / body.total)));
        that.blocked += dt;
        if (that.dead && !that.gone) that.fall = Math.min(1, that.fall + dt / 520);
        if (that.fall == 1 || that.gone) that.pool = approach(that.pool, 1, dt, 900);
    };

    /* (x, y): the feet, in units; size: the width of its characters. record:
     * see Puppeteer */
    that.draw = function (ctx, x, y, size, record) {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.translate(x, y);
        ctx.scale(size * look.size, size * look.size);
        draw_fighter(ctx, that, record);
        ctx.restore();
    };
}

var NAME_COLORS = [14, 10];   /* of the names and the speeches: the player, and the enemy */

/* Someone says something after doing this damage in a row; it forgets the old
 * hits in about RAGE_MS, and then is quiet for a while */
var RAGE = 13, RAGE_MS = 1500, QUIET_MS = 1500, LONG_QUIET_MS = 12000, SHOUT_MS = 8000;

var POSTCARD = 0.8, ABROAD = 0.1;    /* probabilities of each kind of place; the rest, at the home of the enemy */

function Scene(text) {
    var that = this;

    var menu = [], fighters = [], fight = null, stage = null, last_stage = {}, seen = [], stage_time = 0;
    var bars = [1, 1], trails = [1, 1], bars_visible = true;
    var particles = [], stains = [], chunks = [], props = [], lines = [], labels = [], ghosts = [], drops = [];
    var speeches = [], heard = {};       /* heard: what each one has already said */
    var camera = 0, shake = 0, banner = null, banner_y = 84, darkness = 0, dark = false, paused = false;
    var pen = make_canvas(1, 1).getContext('2d');      /* only to compute positions */

    that.evil = true;            /* with blood */
    that.sound = play_sound;

    /*** The menu ***/

    /* The one that is being chosen shows what it can do, or nothing: null */
    /* color: all of it of that one, or null */
    that.show_model = function (id, side, x, y, color) {
        stage = banner = fight = null;
        if (!id) return menu = [];
        var f = new Fighter(new Body(id, side, 0));
        f.body.color = color;
        f.menu_x = x;
        f.menu_y = y;
        f.next = 900;
        menu = [f];
    };

    function rehearse(f, dt) {
        var b = f.body, a = b.attack;
        f.next -= dt;
        if (a) {
            a.t += dt;
            if (a.t > a.ms) b.attack = null;
        }
        if (b.vy || b.y > 0) {
            b.vy -= GRAVITY * dt / 1000;
            b.y = Math.max(0, b.y + b.vy * dt / 1000);
            if (b.y == 0) b.vy = 0;
        }
        if (f.next > 0) return;
        b.crouch = b.block = false;
        var n = f.count = (f.count || 0) + 1;
        f.next = 750;
        if (n % 5 == 1) b.attack = {pose: 'punch', t: 0, ms: 330 / b.def.quick};
        else if (n % 5 == 2) b.attack = {pose: 'kick', t: 0, ms: 430 / b.def.quick};
        else if (n % 5 == 3) b.crouch = true;
        else if (n % 5 == 4) b.block = true;
        else if (b.def.jump > 0.8) b.vy = 330;
    }

    /*** The fight ***/

    /* At the home of the enemy, or sometimes in another part of the world, but
     * not in the same one as the last time */
    /* round: for the ones that have their own story, that goes from one place
     * to another */
    that.choose_stage = function (id, round) {
        var wanted = /[?&]stage=(\d+)/.exec(window.location.search), n;
        var r = Math.random(), postcard = r < POSTCARD;
        var home = STAGES.findIndex(function (s) { return s.home == id; });
        var story = STAGES.map(function (s, i) { return i; }).filter(function (i) { return STAGES[i].story == id; });
        if (wanted) n = wanted[1] % STAGES.length;
        else if (story.length) n = story[(round - 1) % story.length];
        else if (r >= POSTCARD + ABROAD && home >= 0) n = home;
        else {
            /* All the postcards are seen before any is repeated */
            var left = STAGES.map(function (s, i) { return i; }).filter(function (i) { return !STAGES[i].home && !STAGES[i].story && !!STAGES[i].postcard == postcard; });
            var fresh = left.filter(function (i) { return seen.indexOf(i) < 0; });
            if (!fresh.length) {
                seen = seen.filter(function (i) { return left.indexOf(i) < 0; });
                fresh = left.filter(function (i) { return i != last_stage[postcard]; });
            }
            n = last_stage[postcard] = fresh[Math.floor(Math.random() * fresh.length)];
            seen.push(n);
        }
        stage = new Stage(STAGES[n]);
        stage_time = 0;
        stains = [];
    };

    /* Each round. The blood of the previous ones is still there */
    that.start_fight = function (f) {
        menu = [];
        fight = f;
        fighters = fight.bodies.map(function (b) { return new Fighter(b); });
        if (fight.bodies[0].id == fight.bodies[1].id) {
            /* The negative of the film, other clothes, or another color */
            if (fighters[1].look.film) fighters[1].negative = true;
            else if (fighters[1].look.away) fighters[1].look = Object.assign({}, fighters[1].look, {draw: fighters[1].look.away});
            else fighters[1].color = fighters[1].look.other;
        }
        if (fight.bodies.some(function (b) { return b.def.peaceful; })) {
            fighters.forEach(function (f) { if (f.look.unarmed) f.look = Object.assign({}, f.look, {draw: f.look.unarmed}); });
        }
        particles = []; chunks = []; props = []; lines = []; labels = []; speeches = []; ghosts = []; drops = [];
        banner = null;
        banner_y = 84;
        bars = [1, 1];
        trails = [1, 1];
        bars_visible = true;
        camera = shake = darkness = 0;
        dark = paused = false;
    };

    function of(body) { return fighters[body.side]; }

    function middle(body) { return body.def.tall * (body.fx.sy || 1) * (body.crouch ? 0.35 : 0.55); }

    /* n characters that fly from (x, height). way: where most of them go, or 0 */
    function burst(x, height, n, chars, color, speed, way, more) {
        for (var i = 0; i < n && particles.length < 700; i++) {
            var a = Math.random() * 2 * Math.PI, v = speed * (0.2 + Math.random());
            particles.push(Object.assign({x: x, y: GROUND_Y - height, vx: v * Math.cos(a) + (way || 0) * speed * Math.random(), vy: v * Math.sin(a) - 0.6 * speed,
                                          color: typeof color == 'number' ? color : color[i % color.length], g: 520,
                                          ch: chars.charCodeAt(Math.floor(Math.random() * chars.length)), life: 0.7 + 0.7 * Math.random()}, more));
        }
    }

    that.blood_at = function (x, height, n, way, film) {
        if (that.evil) burst(x, height, n, "\xfe*o.,;\xf9%", film ? [8, 7, 8] : [4, 12, 4], 170, way, {blood: true, life: 2.2, size: Math.random() < 0.3 ? 2 : 1});
    };

    that.blood = function (body, n, way) { that.blood_at(body.x, body.y + middle(body), n, way, of(body).look.film); };

    that.hurt = function (body, where, damage, way) {
        shake = Math.max(shake, Math.min(9, 1.5 + damage * 0.3));
        burst(where[0], where[1], 7, "*+x\xf0", 14, 200, way);
        that.blood_at(where[0], where[1], Math.round(8 + damage * 2.6), way, of(body).look.film);
        if (body.energy > 0) provoke(fight.other(body), damage);
        /* A big hit stains the screen */
        if (damage > 17) that.splatter(2, of(body).look.film);
    };

    function provoke(body, damage) {
        var f = of(body);
        f.rage = (f.rage || 0) + damage;
        var s = SHOUTS[body.id];
        if (s && !speeches.length && !(f.quiet > 0) && !(f.shout > 0) && Math.random() < s[1]) {
            f.shout = SHOUT_MS;
            speeches.push({body: body, lines: [s[0]], life: 1300, color: NAME_COLORS[body.side], age: 0});
            return;
        }
        /* One at a time: they talk to each other. It boasts, or the other one
         * complains */
        if (f.rage < RAGE || speeches.length) return;
        var hurt = fight.other(body), boasts = !(f.quiet > 0), complains = !(of(hurt).quiet > 0);
        if (!boasts && !complains) return;
        f.rage = 0;
        if (complains && (!boasts || Math.random() < 0.45)) say(hurt, LAMENTS);
        else say(body, VOICES);
    }

    function say(body, phrases) {
        var parts = phrase(phrases, body.id, fight.other(body).id).split('//');
        var end = queue(parts.map(function (part) { return [body.side, part]; }), 0, 1300);
        /* Who says a lot at once, does it less often */
        of(body).quiet = end + (parts.length > 1 ? LONG_QUIET_MS : QUIET_MS);
    }

    /* A conversation, while they fight. list: [side, phrase] */
    that.talk = function (list) { queue(list, 1000, 1700); };       /* after the name of the place */

    that.talking = function () { return speeches.length > 0; };

    /* The next phrase, without waiting for this one to end */
    that.hurry = function () {
        if (!speeches.length) return;
        var first = speeches[0], ms = first.age < 0 ? -first.age : first.life - first.age;
        speeches.forEach(function (l) { l.age += ms; });
    };

    /* One after the other. Returns when the last one ends */
    function queue(list, start, life_ms) {
        list.forEach(function (t, i) {
            var lines = t[1].replace(/^[=~]/, '').split('/'), life = life_ms + 45 * lines.join('').length;
            if (i) start += 150;
            speeches.push({body: fight.bodies[t[0]], lines: lines, life: life, color: NAME_COLORS[t[0]], age: -start});
            start += life;
        });
        return start;
    }

    /* Something for this rival in particular (more often), or for anyone. Nobody
     * repeats a phrase until there is no other left */
    function phrase(phrases, id, foe) {
        var said = heard[id] || (heard[id] = {});
        function list(whom) {
            return phrases[id].filter(function (v) { return v[0].split(' ').indexOf(whom) >= 0; }).map(function (v) { return v[1]; });
        }
        function left(all) { return all.filter(function (s) { return !said[s]; }); }
        var own = list(foe), any = list('*');
        if (!left(own.concat(any)).length) own.concat(any).forEach(function (s) { delete said[s]; });
        var a = left(own), b = left(any), from = a.length && (!b.length || Math.random() < 0.65) ? a : b;
        var string = from[Math.floor(Math.random() * from.length)];
        said[string] = true;
        return string.replace(/^[=~]/, '');
    }

    that.blocked = function (body, where) {
        of(body).blocked = 0;
        burst(where[0], where[1], 8, "-+|x", 15, 170, -body.dir);
    };

    that.landed = function (body) {
        that.dust(body);
        if (body.def.weight > 1.5) that.quake(4);
    };

    that.dust = function (body) { burst(body.x, 3, 4, ".,\xb0", 8, 60, -body.dir, {g: 60, life: 0.5}); };
    that.smoke = function (body) { burst(body.x, body.def.tall * 0.5, 46, "\xb0\xb1\xb2@", [8, 7], 130, 0, {g: -90, life: 0.8, size: 2}); };
    that.sparkle = function (body) { burst(body.x + (Math.random() - 0.5) * body.def.front * 2, 20, 4, "+*\xfa", [10, 15], 70, 0, {g: -160, life: 0.9}); };
    that.splash = function (s) { burst(s.x, Math.max(4, s.y), 10, "*.'+", s.color, 150, 0); };
    that.quake = function (n) { shake = Math.max(shake, n || 8); };

    /* Drops of blood on the screen, that fall slowly */
    that.splatter = function (n, film) {
        if (!that.evil) return;
        for (var i = 0; i < n; i++) {
            drops.push({x: 30 + 580 * Math.random(), y: 40 + 230 * Math.random(), size: 3 + Math.floor(5 * Math.random()), life: 2600 + 2200 * Math.random(),
                        ch: "*\xfe%&@o".charCodeAt(Math.floor(6 * Math.random())), v: 4 + 22 * Math.random(), color: film ? 8 : 4});
        }
    };

    that.label = function (body, string, color) {
        labels = labels.filter(function (l) { return l.body != body; });
        labels.push({body: body, string: sign(string), color: color, age: 0});
    };

    /* from and to: [x, height]; they can be changed later. life: in ms */
    that.line = function (from, to, chars, color, life) {
        var l = {from: from, to: to, chars: chars, color: color, life: life, age: 0};
        lines.push(l);
        return l;
    };

    that.slash = function (body, height, slope) {
        var y = body.def.tall * height, w = body.def.front + 60;
        that.line([body.x - w, y - slope * w], [body.x + w, y + slope * w], "\xdf\xdb\xdc", 15, 130);
        that.quake(9);
    };

    /* A thing, that is moved by who asked for it */
    that.prop = function (art, color, x, y, size) {
        var p = {art: art, color: color, x: x, y: y, size: size, angle: 0, gone: false};
        props.push(p);
        return p;
    };

    /*** Taking the bodies apart ***/

    function capture(f) {
        var list = [];
        f.draw(pen, f.x, GROUND_Y - f.y, FIGURE_SIZE, list);
        list.forEach(function (r) {
            var m = r.matrix, x = r.to[0] + r.to[2] / 2, y = r.to[1] + r.to[3] / 2;
            r.x = m.a * x + m.c * y + m.e;
            r.y = m.b * x + m.d * y + m.f;
        });
        return list;
    }

    function chunk(parts, x, y, o) {
        chunks.push(Object.assign({parts: parts, x0: x, y0: y, x: x, y: y, vx: 0, vy: 0, a: 0, va: 0, wait: 0, bleed: 0}, o));
    }

    /* What is left standing falls after a while */
    function remains(f, parts, wait, cut) {
        chunk(parts, f.x, GROUND_Y, {falls: f.look.fall == 'back' ? -1.5 * f.body.dir : -0.12 * f.body.dir, wait: wait, fountain: wait + 900, top: cut});
    }

    /* mode: 'explode', 'letters', 'behead', 'halves' or 'bitten' */
    that.gore = function (body, mode) {
        var f = of(body), list = capture(f), n = list.length;
        f.gone = true;
        f.body.fx.hide = true;
        that.quake(12);
        that.sound('kick');
        function fly(parts, o) {
            var x = 0, y = 0;
            parts.forEach(function (r) { x += r.x / parts.length; y += r.y / parts.length; });
            /* How much of it is over the floor when it lies there */
            var tall = Math.max.apply(null, parts.map(function (r) { return Math.min(r.to[2], r.to[3]) * FIGURE_SIZE; }));
            chunk(parts, x, y, Object.assign({floor: GROUND_Y - Math.min(34, tall * 0.42)}, o));
        }
        if (mode == 'explode') {
            list.forEach(function (r) {
                var a = Math.atan2(r.y - (GROUND_Y - body.y - 60), r.x - f.x) + (Math.random() - 0.5), v = 120 + 330 * Math.random();
                fly([r], {vx: v * Math.cos(a), vy: v * Math.sin(a) - 230, va: 16 * (Math.random() - 0.5), bleed: 900});
            });
            that.blood(body, 170);
            that.splatter(7);
        } else if (mode == 'letters') {
            var cell_w = FW * DETAIL, cell_h = FH * DETAIL, cells = [];
            list.forEach(function (r) {
                var cols = Math.max(1, Math.round(r.from[2] / cell_w)), rows = Math.max(1, Math.round(r.from[3] / cell_h));
                for (var y = 0; y < rows; y++) {
                    for (var x = 0; x < cols; x++) {
                        var ch = (r.piece.lines[Math.round(r.from[1] / cell_h) + y] || '')[Math.round(r.from[0] / cell_w) + x];
                        if (!ch || ch == ' ' || ch == BLANK) continue;
                        var w = r.to[2] / cols, h = r.to[3] / rows, to = [r.to[0] + x * w, r.to[1] + y * h, w, h], m = r.matrix;
                        cells.push({image: r.image, from: [r.from[0] + x * cell_w, r.from[1] + y * cell_h, cell_w, cell_h], to: to, matrix: m,
                                    x: m.a * (to[0] + w / 2) + m.c * (to[1] + h / 2) + m.e, y: m.b * (to[0] + w / 2) + m.d * (to[1] + h / 2) + m.f});
                    }
                }
            });
            /* From the top to the bottom */
            cells.forEach(function (c) {
                fly([c], {vx: 70 * (Math.random() - 0.5), vy: -40 * Math.random(), va: 9 * (Math.random() - 0.5), soft: true, wait: 900 * clamp((c.y - (GROUND_Y - body.def.tall)) / body.def.tall, 0, 1) + 160 * Math.random()});
            });
            that.blood(body, 30);
        } else {
            var cut = GROUND_Y - body.y - body.def.tall * 0.5, up = [], down = [];
            list.forEach(function (r) { ((mode == 'behead' ? r.piece.head : r.y < cut) ? up : down).push(r); });
            var neck = GROUND_Y - body.def.tall * (mode == 'behead' ? 0.72 : 0.5);
            if (up.length && mode != 'bitten') {
                fly(up, mode == 'behead' ? {vx: -90 * body.dir, vy: -470, va: -9 * body.dir, bleed: 2600} : {vx: -70 * body.dir, vy: -170, va: -2.4 * body.dir, bleed: 1500});
            }
            if (down.length) remains(f, down, mode == 'behead' ? 1000 : 600, GROUND_Y - neck);
            that.blood_at(body.x, GROUND_Y - neck, 110, 0);
            that.splatter(5);
        }
    };

    /* The soul goes up */
    that.ghost = function (body) {
        var f = of(body), old = body.color;
        body.color = 15;
        ghosts.push({parts: capture(f), age: 0});
        body.color = old;
    };

    function draw_parts(ctx, parts, x0, y0) {
        parts.forEach(function (r) {
            var m = r.matrix;
            ctx.save();
            ctx.transform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0);
            ctx.drawImage(r.image, r.from[0], r.from[1], r.from[2], r.from[3], r.to[0], r.to[1], r.to[2], r.to[3]);
            ctx.restore();
        });
    }

    function draw_chunks(ctx, dt) {
        var s = dt / 1000;
        chunks.forEach(function (c) {
            if (c.wait > 0) {
                c.wait -= dt;
            } else if (c.falls !== undefined) {
                c.va += 9 * s;
                c.a += (c.falls < 0 ? -1 : 1) * c.va * s;
                if (Math.abs(c.a) > Math.abs(c.falls)) c.a = c.falls;
                c.y = c.y0 - 15 * Math.min(1, Math.abs(c.a));
            } else if (!c.still) {
                c.vy += (c.soft ? 420 : 760) * s;
                c.x = clamp(c.x + c.vx * s, camera + 8, camera + 632);
                c.y += c.vy * s;
                c.a += c.va * s;
                if (c.y > c.floor) {
                    c.y = c.floor;
                    if (c.vy > 150 && !c.soft) {
                        that.blood_at(c.x, 6, 5, 0);
                        c.vy *= -0.32;
                        c.vx *= 0.6;
                        c.va *= 0.5;
                    } else {
                        c.still = true;
                    }
                }
            }
            if (c.bleed > 0) {
                c.bleed -= dt;
                if (Math.random() < 0.35) that.blood_at(c.x, GROUND_Y - c.y, 1, 0);
            }
            if (c.fountain > 0) {
                c.fountain -= dt;
                var tip = turn([0, -c.top], c.a);
                if (that.evil) burst(c.x + tip[0], GROUND_Y - c.y - tip[1], 3, "\xfe*o.;", [4, 12], 110 + 60 * Math.sin(c.fountain * 0.02), 0, {vy: -260 * Math.cos(c.a) - 80 * Math.random(), vx: 110 * (Math.random() - 0.5) + 200 * Math.sin(c.a), blood: true, life: 2});
            }
            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.rotate(c.a);
            draw_parts(ctx, c.parts, c.x0, c.y0);
            ctx.restore();
        });
    }

    /*** The end ***/

    /* It can be finished */
    that.finish = function (body, by) {
        shake = 10;
        that.blood(body, 60);
        that.show_banner(by.side == PLAYER ? "Es la hora" : "Es tu hora", 12);
    };

    that.start_fatality = function (body) {
        banner = null;
        speeches = [];
        dark = true;
        bars_visible = false;
        text.clear();
        that.label(body, body.def.fatality.name, 12);
    };

    that.win = function (body) { of(body).winner = true; };

    /* mode: as in gore(), or nothing: it just falls */
    that.die = function (body, mode) {
        var f = of(body);
        if (f.dead) return;
        f.dead = true;
        banner = null;
        shake = 7;
        that.blood(body, 70);
        if (mode && that.evil) that.gore(body, mode);
    };

    /* Everything stops, and almost disappears */
    that.pause = function (on) { paused = on; };

    /* How the fight ended, in big letters */
    that.show_banner = function (string, color) {
        banner = {string: sign(string), color: color, time: 0};
        speeches = [];
    };

    that.hide_banner = function () { banner = null; };

    /* Under other big letters */
    that.lower_banner = function () {
        banner_y = 186;
        bars_visible = false;
    };

    /*** Drawing ***/

    /* ctx is in pixels */
    that.render = function (ctx, now, dt) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, 640 * PX, 384 * PX);
        menu.forEach(function (f) {
            rehearse(f, dt);
            f.update(dt);
            ctx.save();
            ctx.scale(PX, PX);
            f.draw(ctx, f.menu_x, f.menu_y - f.y, FIGURE_SIZE);
            ctx.restore();
        });
        if (stage) draw_fight(ctx, now, dt);
        ctx.drawImage(text.canvas(), 0, 0);
        if (banner) {
            banner.time += dt;
            draw_title(ctx, banner.string, banner.color, 320, banner_y, 5, 1, banner.time);
        }
    };

    function draw_fight(ctx, now, dt) {
        if (paused) dt = 0.001;
        stage_time += dt;
        shake = approach(shake, 0, dt, 70);
        fighters.forEach(function (f) {
            f.talking = speeches.some(function (l) { return l.body == f.body && l.age > 0 && l.age < l.life - 300; });
            f.update(dt);
            f.rage = (f.rage || 0) * Math.exp(-dt / RAGE_MS);
            f.shout = (f.shout || 0) - dt;
            f.quiet = Math.max(0, (f.quiet || 0) - dt);
        });
        var middle_x = (fighters[PLAYER].x + fighters[ENEMY].x) / 2;
        camera = approach(camera, clamp((middle_x - 320) * 0.4, -54, 54) + 5 * Math.sin(now * 0.0005), dt, 260);
        darkness = approach(darkness, dark ? 0.62 : 0, dt, 250);

        ctx.save();
        if (shake > 0.2) ctx.translate(Math.round(2 * shake * Math.sin(now * 0.09)), Math.round(shake * Math.cos(now * 0.11)));
        stage.draw(ctx, camera, now, dt);
        if (darkness > 0.01) {
            ctx.fillStyle = 'rgba(' + (that.evil ? 26 : 0) + ',0,0,' + darkness + ')';
            ctx.fillRect(-40, -40, 640 * PX + 80, 384 * PX + 80);
        }
        stains.forEach(function (s) { draw_char(ctx, s.ch, s.color, (s.x - camera) * PX, s.y * PX, s.size); });
        fighters.forEach(function (f) { draw_ground(ctx, f); });
        /* From here on, in units, and with the camera */
        ctx.scale(PX, PX);
        ctx.translate(-camera, 0);
        ctx.imageSmoothingEnabled = true;
        draw_chunks(ctx, dt);
        var order = [fighters[ENEMY], fighters[PLAYER]];
        if (Math.max(order[0].punch, order[0].kick) > Math.max(order[1].punch, order[1].kick) || order[1].dead) order.reverse();
        order.forEach(function (f) {
            if (f.body.fx.hide) return;
            /* An invisible one is seen a little */
            if (f.body.hidden && !f.dead) ctx.globalAlpha = 0.15;
            f.draw(ctx, f.x, GROUND_Y - f.y - (f.body.flying ? 3 * Math.sin(now * 0.004) : 0), FIGURE_SIZE);
            ctx.globalAlpha = 1;
            if (f.block > 0.05) draw_shield(ctx, f);
            if (f.body.dizzy && f.body.energy <= 0 && !dark) draw_dizzy(ctx, f);
            /* The wounds drip */
            if (that.evil && !f.gone && f.wounds > 1 && Math.random() < dt * 0.0022 * f.wounds) {
                burst(f.x + (Math.random() - 0.5) * f.body.def.front, f.y + f.body.def.tall * (0.3 + 0.5 * Math.random()), 1, ".,o\xf9", f.look.film ? 8 : 4, 12, 0, {blood: true, life: 2});
            }
        });
        fight.shots.forEach(function (s) { draw_art(ctx, s.art, s.color, s.x, s.y, s.size, s.angle, s.vx < 0 || !s.vx && s.dir < 0); });
        props = props.filter(function (p) { return !p.gone; });
        props.forEach(function (p) { draw_art(ctx, p.art, p.color, p.x, p.y, p.size, p.angle, p.mirror); });
        draw_lines(ctx, dt);
        ghosts.forEach(function (g) {
            g.age += dt;
            ctx.globalAlpha = 0.45 * clamp(1 - g.age / 3800, 0, 1);
            draw_parts(ctx, g.parts, 6 * Math.sin(g.age * 0.003), 0.05 * g.age);
            ctx.globalAlpha = 1;
        });
        ctx.translate(camera, 0);
        ctx.scale(1 / PX, 1 / PX);
        ctx.imageSmoothingEnabled = false;
        draw_particles(ctx, dt);
        draw_labels(ctx, dt);
        ctx.restore();
        draw_drops(ctx, dt);
        if (paused) {
            ctx.fillStyle = 'rgba(0,0,0,0.78)';
            ctx.fillRect(0, 0, 640 * PX, 384 * PX);
            return;
        }
        if (bars_visible) print_bars(dt);
        /* The name of the place comes and goes */
        if (stage_time < 2300 && !dark) draw_title(ctx, sign(stage.name), 15, 320, 138, 2, 1.3, stage_time, clamp((2300 - stage_time) / 500, 0, 1));
    }

    /* The shadow, or the blood */
    function draw_ground(ctx, f) {
        var w = 1.2 * f.look.width * (f.body.fx.sx || 1) * (1 - 0.4 * clamp(f.y / 90, 0, 1)) * (1 + 0.5 * f.pool);
        var x0 = f.x - camera, shift = f.fall * -44 * f.body.dir * (f.look.fall == 'back' ? 1 : 0);
        for (var row = 0; row < 2; row++) {
            var half = w * (row ? 0.75 : 1);
            for (var x = -half; x <= half; x += CW) {
                var edge = Math.abs(x) / half > 0.75;
                draw_char(ctx, edge ? 177 : 178, 0, (x0 + shift + x) * PX, (GROUND_Y - 5 + row * CH) * PX, 1);
                if (that.evil && Math.abs(x) / half < f.pool) draw_char(ctx, "~\xf7=\xb1"[Math.abs(Math.round(x / CW * 7 + row)) % 4].charCodeAt(0), 4, (x0 + shift + x) * PX, (GROUND_Y - 5 + row * CH) * PX, 1);
            }
        }
    }

    function draw_art(ctx, art, color, x, y, size, angle, mirror) {
        ctx.save();
        ctx.translate(x, GROUND_Y - y);
        ctx.scale(mirror ? -size : size, size);
        new Puppeteer(ctx, color, {mirror: mirror}).put(art, 0, 0, angle);
        ctx.restore();
    }

    /* Something that is seen when it covers itself. It turns red when it is
     * about to break */
    function draw_shield(ctx, f) {
        var hit = f.blocked < 160, color = f.body.guard < 35 ? 12 : hit ? 15 : 7;
        var tall = f.body.def.tall * (1 - 0.4 * f.crouch), n = Math.round(tall / 15);
        ctx.globalAlpha = f.block * (hit ? 1 : 0.45);
        for (var i = 0; i < n; i++) {
            var u = 2 * i / (n - 1) - 1, x = f.x + f.body.dir * (f.body.def.front + 16 - 11 * u * u + (hit ? 4 : 0));
            draw_glyph(ctx, f.body.dir > 0 ? 41 : 40, color, x, GROUND_Y - f.y - tall * (0.08 + 0.92 * i / (n - 1)), hit ? 8 : 7, 0);
        }
        ctx.globalAlpha = 1;
    }

    function draw_dizzy(ctx, f) {
        for (var i = 0; i < 5; i++) {
            var a = f.time * 0.006 + i * 1.257;
            draw_glyph(ctx, 42, i % 2 ? 14 : 15, f.x - 14 * f.body.dir + 26 * Math.cos(a), GROUND_Y - f.y - f.body.def.tall - 6 + 6 * Math.sin(a), 6, 0);
        }
    }

    /* A character centered in (x, y), in units */
    function draw_glyph(ctx, ch, color, x, y, w, angle) {
        ctx.save();
        ctx.translate(x, y);
        if (angle) ctx.rotate(angle);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(atlas, ch * FW, color * FH, FW, FH, -w / 2, -w, w, 2 * w);
        ctx.restore();
    }

    function draw_lines(ctx, dt) {
        lines = lines.filter(function (l) { return l.age < l.life; });
        lines.forEach(function (l) {
            l.age += dt;
            var dx = l.to[0] - l.from[0], dy = l.from[1] - l.to[1], d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), step = 9;
            for (var s = 0, i = 0; s < d; s += step, i++) {
                var shift = Math.floor(l.age / 30);
                var x = l.from[0] + dx * s / d, y = GROUND_Y - l.from[1] + dy * s / d;
                draw_glyph(ctx, l.chars.charCodeAt((i + shift) % l.chars.length), (i + shift) % 5 ? l.color : 15, x, y, 9, a);
            }
        });
    }

    function draw_particles(ctx, dt) {
        particles = particles.filter(function (p) { return p.life > 0; });
        particles.forEach(function (p) {
            p.life -= dt / 550;
            p.vy += p.g * dt / 1000;
            p.x += p.vx * dt / 1000;
            p.y += p.vy * dt / 1000;
            if (p.blood && p.y > p.floor) {
                p.life = 0;
                if (Math.random() < 0.6) stains.push({x: p.x, y: p.y, ch: "~.,\xf9=*".charCodeAt(Math.floor(6 * Math.random())), color: p.color == 7 || p.color == 8 ? 8 : Math.random() < 0.8 ? 4 : 12, size: p.size || 1});
                if (stains.length > 320) stains.shift();
            } else if (p.blood && p.floor === undefined) {
                p.floor = GROUND_Y - 8 + 34 * Math.random();
            } else if (!p.blood) {
                p.y = Math.min(GROUND_Y, p.y);
            }
            draw_char(ctx, p.ch, p.color, (p.x - camera) * PX, p.y * PX, p.size || 1);
        });
    }

    /* The names of the tricks, and over them, what they say */
    function draw_labels(ctx, dt) {
        labels = labels.filter(function (l) { return l.age < 1300; });
        speeches = speeches.filter(function (l) { return l.age < l.life; });
        speeches.forEach(function (l) { draw_label(ctx, l, dt, 72, l.life); });
    }

    function draw_label(ctx, l, dt, height, life) {
        l.age += dt;
        var f = of(l.body), lines = l.lines || [l.string], up = 20 * (lines.length - 1);
        var half = 5 * Math.max.apply(null, lines.map(function (s) { return s.length; }));
        l.x = clamp(f.x - camera, half + 8, 632 - half);
        l.y = Math.max(88 + up, GROUND_Y - l.body.def.tall - height - Math.min(60, f.y));
        lines.forEach(function (s, i) {
            draw_title(ctx, s, l.color, l.x, l.y - up + 20 * i, 2, 1.2, l.age * 3, clamp((life - l.age) / 300, 0, 1));
        });
    }

    function draw_drops(ctx, dt) {
        drops = drops.filter(function (d) { return d.life > 0; });
        drops.forEach(function (d) {
            d.life -= dt;
            d.y += d.v * dt / 1000;
            ctx.globalAlpha = 0.75 * clamp(d.life / 900, 0, 1);
            draw_char(ctx, d.ch, d.color, d.x * PX, d.y * PX, d.size);
        });
        ctx.globalAlpha = 1;
    }

    /* Letters centered in x that fall one by one, and then move in waves. size:
     * as in outlined(); space: between the letters, compared to their width */
    function draw_title(ctx, string, color, center, y, size, space, time, alpha) {
        for (var i = 0; i < string.length; i++) {
            var u = clamp((time - 45 * i) / 260, 0, 1), ch = string.charCodeAt(i);
            if (u == 0 || ch == 32) continue;
            var fall = (1 - u) * (1 - u), image = outlined(ch, color, size);
            var x = center * PX + (i - string.length / 2) * FW * size * space;
            ctx.globalAlpha = u * (alpha === undefined ? 1 : alpha);
            ctx.drawImage(image, Math.round(x), Math.round(y * PX - 14 * size * fall + (u == 1 ? 0.7 * size * Math.sin(time * 0.004 - i * 0.6) : 0)));
        }
        ctx.globalAlpha = 1;
    }

    /* Energy, and the power for the tricks */
    function print_bars(dt) {
        fighters.forEach(function (f, side) {
            var b = f.body, col = side == PLAYER ? 5 : 50, SIZE = 25, i;
            var e = clamp(b.energy / b.total, 0, 1);
            bars[side] = approach(bars[side], e, dt, 60);
            trails[side] = Math.max(bars[side], approach(trails[side], e, dt, 420));
            var danger = e <= NEARLY_DEAD && stage_time % 300 < 150;
            for (i = 0; i < SIZE; i++) {
                var full = bars[side] * SIZE - i, trail = trails[side] * SIZE - i;
                if (full >= 0.99) text.print(3, col + i, "\xdb", danger ? 12 : 14);
                else if (full >= 0.5) text.print(3, col + i, "\xdd", danger ? 12 : 14);
                else if (trail > 0.5) text.print(3, col + i, "\xb1", 12);
                else text.print(3, col + i, "\xb0", 4);
            }
            text.print(4, col, (sign(b.name) + " " + Math.ceil(Math.max(0, b.energy)) + new Array(26).join(" ")).substr(0, 25), NAME_COLORS[side]);
            for (i = 0; i < 12; i++) {
                var on = b.power / MAX_POWER * 12 > i + 0.01, whole = Math.floor(b.power / POWER_STEP) * 4 > i;
                text.print(5, col + i + Math.floor(i / 4), on ? "\xdc" : "_", whole ? 11 : on ? 3 : 8);
            }
            /* The rounds that it has won */
            for (i = 0; i < 2; i++) text.print(5, col + 20 + 2 * i, "\x04", fight.wins[side] > i ? 12 : 8);
        });
    }
}

/* The canvas. It fills the window, but for the logo: it is drawn at the
 * next whole number of screen pixels per pixel of the font and the browser
 * scales it down smoothly to the exact size; the browser zoom makes it bigger
 * or smaller from there. */
function Display(container, logo) {
    var that = this;
    var buffer = make_canvas(640 * PX, 384 * PX);
    var canvas = make_canvas(buffer.width, buffer.height), ctx = canvas.getContext('2d', {alpha: false});
    var base_ratio = window.devicePixelRatio || 1;
    var wanted = 1, limit = 3, average = 16;

    that.context = buffer.getContext('2d');
    that.context.imageSmoothingEnabled = false;
    container.appendChild(canvas);

    function resize(n) {
        canvas.width = n * buffer.width;
        canvas.height = n * buffer.height;
        ctx.imageSmoothingEnabled = false;
    }

    function fit() {
        var dpr = window.devicePixelRatio || 1;
        /* The window in screen pixels does not change with the zoom */
        var width = window.innerWidth * dpr, height = window.innerHeight * dpr;
        if (logo) {
            /* As big as it can be without taking much from the game */
            var rows = logo.textContent.trim().split('\n').length;
            var size = Math.min(width * 0.0105, height * 0.86 / rows / 0.92);
            logo.style.fontSize = size / base_ratio + 'px';
            width -= (logo.offsetWidth + 2) * base_ratio;
        }
        var fill = Math.min(width / buffer.width, height / buffer.height);
        var target = fill * dpr / base_ratio;
        wanted = Math.max(1, Math.ceil(target - 1e-6));
        resize(Math.min(limit, wanted));
        canvas.style.width = buffer.width * target / dpr + 'px';
        canvas.style.height = buffer.height * target / dpr + 'px';
    }

    that.show = function (dt) {
        ctx.drawImage(buffer, 0, 0, canvas.width, canvas.height);
        /* Without graphics acceleration the big sizes are too slow */
        if (dt < 200) average += (dt - average) * 0.02;
        if (average > 22 && canvas.width > buffer.width) {
            limit = canvas.width / buffer.width - 1;
            average = 16;
            fit();
        }
    };

    window.addEventListener('resize', fit);
    fit();
}
