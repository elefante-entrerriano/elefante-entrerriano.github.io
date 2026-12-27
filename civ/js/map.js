/* The world map: a cylinder that wraps around horizontally. Tiles are
 * addressed by index (y * width + x). */

function GameMap(width, height) {
  this.width = width;
  this.height = height;
  this.tiles = [];
  for (var k = 0; k < width * height; k++)
    this.tiles.push(newTerrain('Ocean'));
}

GameMap.prototype.idx = function (x, y) { return y * this.width + x; };
GameMap.prototype.xOf = function (i) { return i % this.width; };
GameMap.prototype.yOf = function (i) { return Math.floor(i / this.width); };
GameMap.prototype.at = function (i) { return this.tiles[i]; };

/* Index of the tile at (dx, dy) from i, or -1 beyond the poles */
GameMap.prototype.wrap = function (i, dx, dy) {
  var x = this.xOf(i), y = this.yOf(i) + dy;
  if (y < 0 || y >= this.height) return -1;
  x = ((x + dx) % this.width + this.width) % this.width;
  return y * this.width + x;
};

/* Distance in moves (diagonals count 1), wrapping horizontally */
GameMap.prototype.distance = function (a, b) {
  var dx = Math.abs(this.xOf(a) - this.xOf(b));
  dx = Math.min(dx, this.width - dx);
  return Math.max(dx, Math.abs(this.yOf(a) - this.yOf(b)));
};

/* The 3x3 block around i, i included */
GameMap.prototype.neighborhood = function (i) {
  var v = [];
  for (var dy = -1; dy <= 1; dy++)
    for (var dx = -1; dx <= 1; dx++) {
      var j = this.wrap(i, dx, dy);
      if (j >= 0) v.push(j);
    }
  return v;
};

/* Step (dx, dy) from a tile to a neighbouring one, across the seam */
GameMap.prototype.delta = function (from, to) {
  var w = this.width, dx = this.xOf(to) - this.xOf(from);
  if (dx > w / 2) dx -= w;
  if (dx < -w / 2) dx += w;
  return [dx, this.yOf(to) - this.yOf(from)];
};

GameMap.prototype.neighbors = function (i) {
  return this.neighborhood(i).filter(function (j) { return j !== i; });
};

GameMap.prototype.isRiver = function (i, dx, dy) {
  var j = this.wrap(i, dx, dy);
  if (j < 0) return false;
  var t = this.tiles[j];
  return t.type !== 'Ocean' && t.river;
};

/*** Generator ***/

(function () {

  function discreteLog(n) {
    var p = 0, k = 1;
    while (k < n) { p++; k *= 2; }
    return p;
  }

  function zeros(w, h) { return new Int32Array(w * h); }

  function sorted(m) {
    return Array.prototype.slice.call(m).sort(function (a, b) {
      return a - b;
    });
  }

  function percentile(v, p) { return v[Math.floor(p * v.length)]; }

  /* Matrices are indexed [x * h + y] */
  function perlinNoise(w, h) {
    var m = zeros(w, h);
    var lg = Math.max(discreteLog(w), discreteLog(h));
    for (var t = 0; t < lg; t++) {
      var block = 1 << (lg - t - 1);
      for (var i = 0; i < w; i += block)
        for (var j = 0; j < h; j += block)
          for (var di = 0; di < block && i + di < w; di++)
            for (var dj = 0; dj < block && j + dj < h; dj++)
              m[(i + di) * h + j + dj] += randInt(-block, block);
    }
    return m;
  }

  function blurAt(w, h, v, i, j, block) {
    var sum = 0, n = 0;
    for (var di = 0; di < block; di++)
      for (var dj = 0; dj < block; dj++) {
        if (j + dj >= h) continue;
        sum += v[((i + di) % w) * h + j + dj];
        n++;
      }
    return Math.trunc(sum / n);
  }

  function basicBlur(w, h, block, v) {
    var v2 = zeros(w, h);
    for (var i = 0; i < w; i++)
      for (var j = 0; j < h; j++)
        v2[i * h + j] = blurAt(w, h, v, i, j, block);
    return v2;
  }

  function metaBlur(w, h, v) {
    var v2 = zeros(w, h);
    var bm = basicBlur(w, h, 5, perlinNoise(w, h));
    var bv = sorted(bm);
    var t1 = percentile(bv, 0.1), t2 = percentile(bv, 0.9);
    var b1 = 2 * randInt(0, 3) + 1;
    var b2 = 2 * randInt(4, 7) + 1;
    var b3 = 2 * randInt(8, 11) + 1;
    for (var i = 0; i < w; i++)
      for (var j = 0; j < h; j++) {
        var x = bm[i * h + j];
        var block = x < t1 ? b1 : x < t2 ? b2 : b3;
        v2[i * h + j] = blurAt(w, h, v, i, j, block);
      }
    return v2;
  }

  function temperatures(w, h, alt, alts) {
    var m = zeros(w, h);
    var minA = alts[0], maxA = alts[alts.length - 1];
    var half = Math.floor(h / 2);
    for (var i = 0; i < w; i++)
      for (var j = 0; j < h; j++) {
        var d = Math.abs(j - half + 0.5) / half;
        var a = (alt[i * h + j] - minA) / (maxA - minA);
        var c = Math.cos(d * Math.PI / 2);
        m[i * h + j] = Math.trunc(w * h * c * c * a);
      }
    return m;
  }

  GameMap.generate = function (w, h) {
    var map = new GameMap(w, h);
    var alt = metaBlur(w, h, perlinNoise(w, h));
    var alts = sorted(alt);
    var aLand = percentile(alts, 0.6), aHill = percentile(alts, 0.95),
        aMount = percentile(alts, 0.98);
    var temp = basicBlur(w, h, 3, temperatures(w, h, alt, alts));
    var temps = sorted(temp);
    var tPolar = percentile(temps, 0.07), tBoreal = percentile(temps, 0.6),
        tTropical = percentile(temps, 0.99);
    var moist = metaBlur(w, h, perlinNoise(w, h));
    var ms = sorted(moist);
    var mWet = percentile(ms, 0.05), mHumid = percentile(ms, 0.99);

    for (var i = 0; i < w; i++)
      for (var j = 0; j < h; j++) {
        var a = alt[i * h + j], t = temp[i * h + j], m = moist[i * h + j];
        var type;
        if (a <= aLand) {
          type = (t <= tPolar && m > mHumid) ? 'Glacier' : 'Ocean';
        } else if (a <= aHill) {
          if (t <= tPolar) type = 'Tundra';
          else if (t <= tBoreal)
            type = m <= mWet ? 'Forest' : m <= mHumid ? 'Grassland' : 'Plains';
          else if (t <= tTropical)
            type = m <= mWet ? 'Jungle' : m <= mHumid ? 'Plains' : 'Desert';
          else type = m <= mWet ? 'Swamp' : 'Desert';
        } else if (a <= aMount) {
          if (t <= tPolar) type = 'Glacier';
          else if (t <= tBoreal) type = m <= mWet ? 'Forest' : 'Hills';
          else if (t <= tTropical) type = m <= mWet ? 'Jungle' : 'Hills';
          else type = m <= mWet ? 'Swamp' : 'Desert';
        } else {
          type = 'Mountains';
        }
        map.tiles[map.idx(i, j)] = newTerrain(type);
      }

    map.removeLonelyLands();
    map.addRivers();
    map.addSpecials();
    return map;
  };

  GameMap.prototype.removeLonelyLands = function () {
    for (var k = 0; k < this.tiles.length; k++) {
      var self = this;
      var land = this.neighborhood(k).filter(function (j) {
        return self.tiles[j].type !== 'Ocean';
      }).length;
      if (land === 1 && this.tiles[k].type !== 'Ocean')
        this.tiles[k] = newTerrain('Ocean');
    }
  };

  GameMap.prototype.addRivers = function () {
    var w = this.width, h = this.height;
    var land = [];
    for (var k = 0; k < this.tiles.length; k++)
      if (this.tiles[k].type !== 'Ocean') land.push(k);
    if (land.length === 0) return;
    var n = randInt(Math.floor((w + h) / 2), 2 * (w + h));
    for (var r = 0; r < n; r++) {
      var start = land[randInt(0, land.length)];
      var x = this.xOf(start), y = this.yOf(start), dx = 0, dy = 0;
      this.tiles[start].river = true;
      var d0 = randInt(0, 4);
      if (d0 === 0) dx = 1; else if (d0 === 1) dx = -1;
      else if (d0 === 2) dy = 1; else dy = -1;
      var turnRate = 4;
      var length = randInt(4, 20);
      river: for (var s = 0; s < length; s++) {
        var dir = randInt(0, turnRate), tmp;
        if (dir === 0) { tmp = dx; dx = -dy; dy = tmp; turnRate++; }
        else if (dir === 1) { tmp = dx; dx = dy; dy = -tmp; turnRate++; }
        var rep = dx === 0 ? 1 : 2;
        for (var q = 0; q < rep; q++) {
          var xx = (x + dx + w) % w, yy = y + dy;
          if (yy < 0 || yy >= h) break river;
          x = xx; y = yy;
          var tile = this.tiles[this.idx(x, y)];
          if (tile.type === 'Ocean' || tile.river) break river;
          tile.river = true;
        }
      }
    }
  };

  /* About a third of the grassland is rich, in a regular pattern */
  GameMap.prototype.addSpecials = function () {
    for (var k = 0; k < this.tiles.length; k++) {
      var x = this.xOf(k), y = this.yOf(k);
      if (this.tiles[k].type === 'Grassland' && (x + 2 * y) % 3 === 0)
        this.tiles[k].special = true;
    }
  };

})();
