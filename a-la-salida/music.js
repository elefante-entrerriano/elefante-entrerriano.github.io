/* The music. First the one of the fatalities, one for each character, as the NES would play
 * it: two pulse waves, a triangle wave and noise. No recordings: only these
 * scores, and a small synthesizer that imitates the sound chip.
 *
 *   bpm, steps   the speed, and how many steps there are in a beat
 *   up           semitones to add to the lead and the chords
 *   duty         of the first pulse: 0.125, 0.25 or 0.5 (the thinnest, the
 *                thin one and the hollow one)
 *   lead         first pulse: note/steps, or -/steps for silence
 *   chords       second pulse: the notes of the chord, one after the other and
 *                very fast, since it can only play one at a time
 *   bass         triangle: x*n repeats something n times; (a b)*n, a group
 *   drums        noise, one character per step, repeated: k (bass drum),
 *                s (snare), h (cymbal), - (nothing)
 *   pickup       steps before the first beat of the drums
 *   loop         whether it is repeated, so it must not fade away at the end */
var TUNES = {
    /* Nos siguen pegando abajo: miren, lo estan golpeando todo el tiempo */
    charly: {bpm: 155, steps: 4, up: 12, duty: 0.25,
        lead: "B3/4 B3/2 D4/3 F#4/1 G4/5 -/1 A3/4 A3/2 D4/3 F#4/1 F#4/2 G4/2 D4/2 " +
              "E4/2 D4/2 E4/2 E4/2 E4/4 E4/4 E4/6 D4/2 E4/8",
        chords: "G/16 D/16 A/16 E/16",
        bass: "G2/2*8 D2/2*8 A2/2*8 E2/2*8",
        drums: "k-h-s-h-k-k-s-h-"},
    /* Don't cry for me Argentina */
    evita: {bpm: 96, steps: 4, up: 12, duty: 0.5,
        lead: "E4/3 E4/3 E4/2 E4/3 F4/3 G4/2 A4/3 G4/9 -/4",
        chords: "C/16 F/3 C/13",
        bass: "C3/6 G2/2 C3/6 G2/2 F2/3 C3/9 C2/4",
        drums: "k-----h-s---h---"},
    /* Luna tucumana, from the beginning: yo no le canto a la luna. A zamba: six steps are a bar */
    fierro: {bpm: 96, steps: 3, up: 0, duty: 0.25, pickup: 1,
        lead: "G5/1 G5/3 G5/1 F#5/2 E5/4 B5/2 F#5/3 F#5/3 -/3 C#5/2 D5/1 E5/3 E5/3 -/3 D5/2 E5/1 F#5/9",
        chords: "-/1 Em/12 Bm/12 F#7/12 Bm/9",
        bass: "-/1 (E2/3 B2/1 E2/2)*2 (B2/3 F#2/1 B2/2)*2 (F#2/3 C#3/1 F#2/2)*2 B2/3 F#2/1 B2/5",
        drums: "k--sh-"},
    /* Muchachos, ahora nos volvimos a ilusionar: a line of the song in each line */
    messi: {bpm: 110, steps: 4, up: 0, duty: 0.25, pickup: 6,
        lead: "D5/2 D5/6 C5/9 -/3 " +
              "C5/4 C5/2 C5/2 D#5/2 D5/2 C5/2 C5/2 A#4/1 D5/9 -/6 " +
              "A#4/4 A#4/2 A#4/2 D5/2 C5/2 A#4/2 A#4/6 A4/8 -/4 " +
              "D5/4 D#5/2 D5/2 C5/2 A#4/2 C5/2 D5/12",
        chords: "G7/6 Cm/32 Gm/32 D/32 Gm/8",
        bass: "G2/2*3 (C3/2 C3/2 G2/2 C3/2)*4 (G2/2 G2/2 D3/2 G2/2)*4 (D3/2 D3/2 A2/2 D3/2)*4 G2/8",
        drums: "k-shk-s-k-shk-ss"},
    /* Hola Susana: te estamos llamando, queremos jugar */
    susana: {bpm: 127, steps: 4, up: 12, duty: 0.25,
        lead: "G4/2 G4/2 G4/2 A4/4 G4/4 E4/2 G4/2 G4/2 G4/2 A4/4 G4/4 G4/2 " +
              "G4/2 F4/2 E4/2 G4/4 D4/2 G4/2 B4/2 A4/3 F4/5 G4/4 G4/10",
        chords: "C/32 Em/16 F/8 G/8 C/6",
        bass: "(C3/2 C3/2 G2/2 C3/2)*4 (E2/2 E2/2 B2/2 E2/2)*2 F2/2 F2/2 C3/2 F2/2 G2/2 G2/2 D3/2 G2/2 C3/6",
        drums: "k-h-s-h-k-k-s-h-"},
    /* La cumparsita, the end of its first part, with the chan-chan. The one of the
     * menus is another piece of it: see menu */
    borges: {bpm: 138, steps: 4, up: 0, duty: 0.5,
        lead: "-/2 D4/1 -/1 D#4/1 -/1 D4/1 -/1 C#4/2 -/2 D4/1 -/3 D4/2 -/2 A4/2 -/2 F#4/2 -/2 D4/2 -/2 " +
              "-/2 D#4/2 D4/2 C4/2 A#3/2 A3/2 -/2 G3/1 F#3/1 G3/3 -/1 D4/3 -/1 G4/3 -/5",
        chords: "(Gm/2 -/2)*4 (D7/2 -/2)*8 Gm/3 -/1 D7/3 -/1 Gm/3 -/5",
        bass: "G2/2 -/2 A#2/2 -/2 D3/2 -/2 D2/4 (D3/2 -/2 F#2/2 -/2 A2/2 -/2 A2/4)*2 G2/3 -/1 D2/3 -/1 G2/3 -/5",
        drums: "h---h---h---h-s-"},
    /* In the menus: how La cumparsita begins, again and again */
    menu: {loop: true, bpm: 172, steps: 2, up: 0, duty: 0.5,
        lead: "D4/1 -/1 D5/1 -/1 A#4/1 -/1 G4/1 -/2 D4/1 D#4/1 D4/1 C#4/2 D4/2 D4/1 -/1 C5/1 -/1 A4/1 -/1 F#4/1 -/2 D4/1 D#4/1 D4/1 C#4/2 D4/2",
        chords: "(Gm/1 -/1)*8 (D7/1 -/1)*8",
        bass: "(G2/1 -/1 A#2/1 -/1 D3/1 -/1 D2/2)*2 (D3/1 -/1 F#2/1 -/1 A2/1 -/1 A2/2)*2",
        drums: "h-h-h-hs"},
    /* La mano de Dios, by Rodrigo: the riff of the beginning and what follows. It is a
     * cuarteto: the bass on the beat and the piano between the beats */
    maradona: {bpm: 155.5, steps: 2, up: 12, duty: 0.25, pickup: 1,
        lead: "C4/1 F4/1 G4/1 G#4/1 G4/1 F4/1 G#4/2 F3/1 G3/1 G#3/1 -/1 G#3/1 G3/1 F3/2 " +
              "C4/1 F4/1 G4/1 G#4/1 G4/1 F4/1 C#5/2 A#3/1 C4/1 C#4/1 -/1 C#4/1 C4/1 A#3/1 " +
              "A#3/1 F3/1 -/1 C4/1 C#4/1 C4/1 A#3/2 -/5 " +
              "C#4/1 C4/1 A#3/2 C#4/1*4 D#4/2 C#4/1 C#4/1 C4/4 C4/4",
        chords: "-/8 (Fm/1 -/1)*8 (A#m/1 -/1)*7 (D#7/1 -/1)*9 (G#/1 -/1)*3 G#/2",
        bass: "-/1 C3/2 C3/2 C3/2 (F2/2 C3/2)*4 (A#2/2 F2/2)*4 (D#3/2 A#2/2)*4 (G#2/2 D#3/2)*2 G#2/1",
        drums: "ksks"},
    /* Ji ji ji, the chorus: a line of the song in each line */
    cristina: {bpm: 88, steps: 4, up: 0, duty: 0.25, pickup: 5,
        lead: "C5/1 F5/1 F5/2 F5/10 F5/3 F5/3 E5/1 D5/1 C5/9 -/1 " +
              "A4/3 A#4/1 A#4/1 A#4/2 A4/2 A#4/2 C5/1 D5/1 A4/2 A4/2 G4/6 -/14",
        chords: "F/13 C/16 A#/16 Dm/16 F/8",
        bass: "F2/1*13 C3/1*8 C2/1*8 A#2/1*16 D3/1*8 D2/1*8 F2/8",
        drums: "k-h-s-h-k-k-s-h-"},
    /* San Lorenzo, the first four verses */
    sanmartin: {bpm: 109, steps: 4, up: 12, duty: 0.5,
        lead: "F#4/3 E4/1 D4/4 D4/4 A3/2 -/2 F#4/3 E4/1 D4/7 -/1 A3/2 -/2 " +
              "F#4/3 E4/1 D4/3 E4/1 F#4/3 G4/1 B4/3 A4/1 G4/3 F#4/1 E4/7 -/1 A3/3 -/1",
        chords: "(-/2 D/1 -/1)*11 -/2 Bm/1 -/1 -/2 D/1 -/1 (-/2 Em/1 -/1)*2 -/2 A7/2",
        bass: "(D3/2 -/2 A2/2 -/2)*5 D3/2 -/2 B2/2 -/2 D3/2 -/2 E3/2 -/2 B2/2 -/2 A2/4",
        drums: "k-ssk-s-"},
    /* Muriendo de plena */
    moria: {bpm: 125, steps: 4, up: 0, duty: 0.25, pickup: 3,
        lead: "A4/2 A4/1 D5/2 E5/2 F#5/2 F#5/2 D5/3 F#5/1 -/1 F#5/2 D5/1 F#5/2 D5/2 G5/2 G5/2 E5/3 " +
              "G5/2 G5/2 F#5/2 -/1 D5/2 C#5/2 D5/2 B4/3 A4/2 A4/2 D5/3 -/2 F#4/2 F#4/6 -/4",
        chords: "-/3 D/20 G/4 Em/8 A7/16 D/16",
        bass: "-/3 (D2/3 A2/3 D2/2)*2 D2/4 G2/4 E2/3 B2/3 E2/2 (A2/3 E3/3 A2/2)*2 D2/3 A2/3 D2/2 D2/8",
        drums: "k-hsk-shk-hsk-sh"},
    /* Misa Criolla, by Ariel Ramírez: a line of the Gloria, and three times the
     * answer of the charango. It was played for him in Saint Peter's, in 2014 */
    francisco: {bpm: 175, steps: 4, up: 0, duty: 0.5,
        lead: "G4/4 A4/4 A4/7 -/1 E5/2 E5/4 D5/2 C5/4 A4/4 G4/4 A4/4 A4/5 -/1 A4/2 " +
              "(C5/2 A4/4 G4/2 A4/4 A4/3 -/1)*2 C5/2 A4/4 G4/2 A4/2 A4/6",
        chords: "G/2 -/1 G/1 (Am/2 -/1 Am/1)*7 G/2 -/1 G/1 (Am/2 -/1 Am/1)*13 Am/8",
        bass: "G2/4 E2/4 A2/4 E2/4 (A2/4 E2/4)*2 G2/4 E2/4 A2/4 E2/4 (A2/4 E2/4)*5 A2/8",
        drums: "k---h-h-s---h-h-"},
    /* The jingle of the campaign, as it was whistled. The melody enters half a beat
     * before each chord */
    menem: {bpm: 130, steps: 2, up: 12, duty: 0.25, pickup: 1,
        lead: "F4/1*8 -/1 F4/1 F4/1 G4/1 A4/2 E4/1 F4/1 " +
              "A#4/1*3 A4/1*2 F4/1*6 G4/1 A4/2 E4/1 F4/5",
        chords: "-/1 F/4 A#/4 C/4 F/4 A#/2 F/2 A#/4 C/4 F/7",
        bass: "-/1 F2/1*3 C3/1 A#2/1*3 F2/1 C3/1*3 G2/1 F2/1*3 C3/1 " +
              "A#2/1*2 F2/1*2 A#2/1*3 F2/1 C3/1*3 G2/1 F2/1 C3/1 F2/5",
        drums: "khshkksh"},
    /* Los muchachos peronistas. A march that swings: three steps are a beat */
    peron: {bpm: 124, steps: 3, up: 0, duty: 0.5, pickup: 4,
        lead: "C5/1 C5/2 C5/1 C5/8 A#4/1 G#4/2 G4/1 G#4/8 C5/1 C5/2 C5/1 C5/8 A#4/1 G#4/2 G4/1 G#4/8 " +
              "F4/1 F4/2 F4/1 C#5/8 G#4/1 G#4/2 A#4/1 C5/8 G4/1 G#4/2 A4/1 C5/3 A#4/1 A#4/2 G#4/3 G4/3 F4/8",
        chords: "-/4 C7/12 Fm/12 C7/12 Fm/12 A#m/12 Fm/12 Fm/3 A#m/3 Fm/3 C7/3 Fm/8",
        bass: "-/4 (C3/2 -/1 G2/2 -/1)*2 (F2/2 -/1 C3/2 -/1)*2 (C3/2 -/1 G2/2 -/1)*2 (F2/2 -/1 C3/2 -/1)*2 " +
              "(A#2/2 -/1 F2/2 -/1)*2 (F2/2 -/1 C3/2 -/1)*2 F2/2 -/1 A#2/2 -/1 C3/2 -/1 C3/2 -/1 F2/8",
        drums: "k-hs-hk-hs-s"},
    /* The same march, a bit later: Peron, Peron, que grande sos */
    peron_alt: {bpm: 128, steps: 3, up: 0, duty: 0.5,
        lead: "D5/3 A#4/2 G4/1 D5/3 A#4/2 G4/1 D5/6 A#4/6 D5/3 A#4/2 G4/1 D5/3 C5/2 A#4/1 C5/6 A4/6 -/7",
        chords: "Gm/36 D7/12 Gm/7",
        bass: "(G2/2 -/1 D3/2 -/1)*6 (D3/2 -/1 A2/2 -/1)*2 G2/7",
        drums: "k-hs-hk-hs-s"},
    /* Emperatriz, by Luis María Serra */
    mirtha: {bpm: 136, steps: 4, up: 0, duty: 0.5, pickup: 4,
        lead: "E5/6 E5/1 F5/1 G5/2 F5/2 E5/2 D5/2 E5/3 D5/1 C5/12 -/2 D5/1 E5/1 F5/6 E5/2 D5/1 E5/1 C5/2 D5/8",
        chords: "C/20 Am/16 F/12 G/8",
        bass: "-/4 C3/4 G2/4 C3/4 G2/4 A2/4 E2/4 A2/4 E2/4 F2/4 C3/4 F2/4 G2/8",
        drums: "k---h-h-s---h-h-"}
};

var NES_CLOCK = 1789773;
var CHORDS = {'': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10]};
var NOTES = {C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11};

/* The words of a part, with the repetitions done: [[what, steps], ...] */
function read_part(part) {
    part = part.replace(/\(([^)]*)\)\*(\d+)/g, function (all, group, n) { return new Array(+n + 1).join(group + ' '); });
    var list = [];
    part.trim().split(/\s+/).forEach(function (word) {
        var m = /^(.+)\/(\d+)(?:\*(\d+))?$/.exec(word);
        for (var i = 0; i < +(m[3] || 1); i++) list.push([m[1], +m[2]]);
    });
    return list;
}

/* The sound of a tune: numbers from -1 to 1, "rate" of them per second */
function synthesize(tune, rate) {
    var step = 60 / tune.bpm / tune.steps, lead = read_part(tune.lead);
    var steps = lead.reduce(function (n, v) { return n + v[1]; }, 0);
    var OVER = 4, n = Math.floor((steps * step + (tune.loop ? 0 : 0.35)) * rate), out = new Float32Array(n);

    /* The chip can only divide its clock: the high notes are a bit off */
    function timer(note, cycle) {
        return Math.round(NES_CLOCK / (cycle * 440 * Math.pow(2, (note - 69) / 12))) - 1;
    }
    function frequency(note, cycle) { return NES_CLOCK / (cycle * (timer(note, cycle) + 1)); }
    function pitch(name, up) {
        var m = /^([A-G]#?)(\d)$/.exec(name);
        return NOTES[m[1]] + 12 * (+m[2] + 1) + up;
    }

    /* What each channel does at each frame: the NES changes 60 times a second */
    var frames = Math.ceil(n / rate * 60) + 1;
    function channel() { return {f: new Float32Array(frames), v: new Uint8Array(frames), duty: 0.25, phase: 0}; }
    function fill(part, play) {
        var at = 0;
        part.forEach(function (v) {
            var a = Math.round(at * step * 60), b = Math.round((at + v[1]) * step * 60);
            if (at + v[1] >= steps) b = frames;     /* the last one fades away */
            if (v[0] != '-') for (var i = a; i < Math.min(b, frames); i++) play(v[0], i, i - a, b - a);
            at += v[1];
        });
    }
    var p1 = channel(), p2 = channel(), tri = channel(), noise = channel();
    p1.duty = tune.duty;
    p2.duty = 0.125;
    fill(lead, function (name, i, age, length) {
        var vibrato = age > 14 ? 0.18 * Math.sin((age - 14) * 0.62) : 0;
        p1.f[i] = frequency(pitch(name, tune.up) + vibrato, 16);
        p1.v[i] = age >= length - 1 ? 0 : Math.max(age < 2 ? 15 : 12 - Math.floor(age / 9), 5);
    });
    fill(read_part(tune.chords), function (name, i, age) {
        var m = /^([A-G]#?)(m|7|)$/.exec(name), notes = CHORDS[m[2]];
        var root = 60 + NOTES[m[1]] - (NOTES[m[1]] > 7 ? 12 : 0);
        p2.f[i] = frequency(root + notes[Math.floor(age / 2) % notes.length], 16);
        p2.v[i] = Math.max(8 - Math.floor(age / 12), 4);
    });
    fill(read_part(tune.bass), function (name, i, age, length) {
        tri.f[i] = frequency(pitch(name, 0), 32);
        tri.v[i] = age < length - 1 ? 1 : 0;        /* it has no volume: on or off */
    });
    /* Bass drum: also a fast fall of the triangle. The number is how many
     * cycles of the clock each random bit lasts */
    var DRUMS = {k: [1016, 13, 2.6], s: [202, 12, 1.3], h: [16, 6, 2]};
    for (var s = 0; s < steps; s++) {
        var d = DRUMS[tune.drums[((s - (tune.pickup || 0)) % tune.drums.length + tune.drums.length) % tune.drums.length]];
        if (!d || s < (tune.pickup || 0)) continue;
        for (var a = Math.round(s * step * 60), k = 0; k < 14 && a + k < frames; k++) {
            noise.f[a + k] = NES_CLOCK / d[0];
            noise.v[a + k] = Math.max(0, d[1] - Math.floor(k * d[2]));
            if (d[0] == 1016 && k < 3) { tri.f[a + k] = 190 - 55 * k; tri.v[a + k] = 1; }
        }
    }

    var shift = 1, bit = 0, last = 0, low = 0, stair = 0;
    for (var i = 0; i < n; i++) {
        var fr = Math.floor(i / rate * 60), sum = 0;
        var d1 = p1.f[fr] / rate / OVER, d2 = p2.f[fr] / rate / OVER, d3 = tri.f[fr] / rate / OVER, d4 = noise.f[fr] / rate / OVER;
        for (var o = 0; o < OVER; o++) {
            p1.phase += d1;
            if (p1.phase >= 1) p1.phase--;
            p2.phase += d2;
            if (p2.phase >= 1) p2.phase--;
            if (tri.v[fr]) {
                tri.phase += d3;
                if (tri.phase >= 1) tri.phase--;
                stair = Math.floor(tri.phase * 32);
                stair = stair < 16 ? 15 - stair : stair - 16;
            }
            noise.phase += d4;
            while (noise.phase >= 1) {
                noise.phase--;
                bit = (shift ^ shift >> 1) & 1;
                shift = shift >> 1 | bit << 14;
            }
            /* The mixer of the chip, that is not a simple sum */
            var pulses = (p1.phase < p1.duty ? p1.v[fr] : 0) + (p2.phase < p2.duty ? p2.v[fr] : 0);
            var rest = stair / 8227 + (shift & 1 ? 0 : noise.v[fr]) / 12241;
            sum += (pulses ? 95.88 / (8128 / pulses + 100) : 0) + (rest ? 159.79 / (1 / rest + 100) : 0);
        }
        sum /= OVER;
        /* Without the constant part */
        low = 0.996 * (low + sum - last);
        last = sum;
        var end = (n - i) / rate;
        out[i] = Math.max(-1, Math.min(1, 1.5 * low * (tune.loop ? 1 : Math.min(1, end / 0.35))));
    }
    /* The beginning of a loop follows its end, and not a silence: no clicks */
    if (tune.loop) for (i = 0, low = 1.5 * (low - last); i < 4000 && i < n; i++) {
        low *= 0.996;
        out[i] = Math.max(-1, Math.min(1, out[i] + low));
    }
    return out;
}

/*** To play them ***/

var music = {context: null, source: null, menu: false, made: {}};

/* The other Borges has the one of Borges, but in a mirror: from the end to the
 * beginning, and whistled */
TUNES.otro = Object.assign({}, TUNES.borges, {up: 12, duty: 0.5});
['lead', 'chords', 'bass'].forEach(function (part) {
    TUNES.otro[part] = read_part(TUNES.borges[part]).reverse().map(function (n) { return n.join('/'); }).join(' ');
});

function stop_music() {
    if (music.source) try { music.source.stop(); } catch (e) { /* already ended */ }
    music.source = null;
    music.menu = false;
}

/* Who has two takes turns. The first time, any of them */
var turns = {peron: Math.random() < 0.5};

/* It takes a moment: better before it is needed */
function make_music(id) {
    if (turns[id]) id += '_alt';
    if (!TUNES[id]) return null;
    return music.made[id] || (music.made[id] = synthesize(TUNES[id], 44100));
}

function play_music(id) {
    stop_music();
    start_music(make_music(id), false);
    if (id in turns) turns[id] = !turns[id];
}

/* Again and again, until stop_music() */
function play_menu_music() {
    if (music.menu) return;
    stop_music();
    start_music(make_music('menu'), true);
    music.menu = true;
}

function start_music(sound, loop) {
    var Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || !sound) return;
    try {
        var c = music.context || (music.context = new Context());
        if (c.state == 'suspended') c.resume();
        var buffer = c.createBuffer(1, sound.length, 44100);
        buffer.getChannelData(0).set(sound);
        music.source = c.createBufferSource();
        music.source.buffer = buffer;
        music.source.loop = loop;
        var volume = c.createGain();
        volume.gain.value = loop ? 0.6 : 1;
        music.source.connect(volume);
        volume.connect(c.destination);
        music.source.start();
    } catch (e) { /* without music */ }
}

/* The browsers do not let a page sound until a key is pressed */
['keydown', 'pointerdown'].forEach(function (name) {
    window.addEventListener(name, function () { if (music.context && music.context.state == 'suspended') music.context.resume(); });
});
document.addEventListener('visibilitychange', function () {
    if (music.context) music.context[document.hidden ? 'suspend' : 'resume']();
});
