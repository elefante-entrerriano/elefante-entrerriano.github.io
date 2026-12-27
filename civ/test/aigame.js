/* Headless AI-vs-AI game: node test/aigame.js [turns] [players] [w] [h] */
require('./load.js')();
var turns = +(process.argv[2] || 300), n = +(process.argv[3] || 5);
var w = +(process.argv[4] || 96), h = +(process.argv[5] || 48);
var tribes = shuffle(TRIBES.slice()).slice(0, n);
var g = new Game(n, w, h, tribes.map(function (t) {
  return {tribe: t.id, leader: t.leader};
}));
var ais = g.civs.map(function (c) { return new AIPlayer(g, c.id); });
var t0 = Date.now(), slowest = 0;
while (g.turn < turns) {
  var p = g.nextPlayer();
  if (p === null) break;
  var s = Date.now();
  ais[p].playTurn();
  slowest = Math.max(slowest, Date.now() - s);
  if (g.current === n - 1 && g.turn % 50 === 0) {
    console.log('turn ' + g.turn + ' (' + year(g.turn) + ') ' +
      g.civs.map(function (c) {
        return TRIBE[c.tribe].name.slice(0, 6) + ':' + g.ownCities(c.id).length +
          'c/' + g.ownUnits(c.id).length + 'u/' + c.techs.length + 't';
      }).join(' '));
  }
}
console.log('winner', g.winner, g.victory, 'turn', g.turn,
            'battles', g.battles, 'captures', g.captures);
console.log('time', Date.now() - t0, 'ms; slowest AI turn', slowest, 'ms');
g.civs.forEach(function (c) {
  console.log(TRIBE[c.tribe].name, 'ship', JSON.stringify(c.spaceship),
              'wonders', g.worldWonders.filter(function (x) {
                return x.owner === c.id; }).length);
});
