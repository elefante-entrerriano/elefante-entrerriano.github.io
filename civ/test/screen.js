/* The whole game with a fake browser, for the tests: key(k, shift, repeat)
 * presses a key, check() counts failures and sees(re) looks for text on the
 * screen */
var fs = require('fs'), vm = require('vm'), path = require('path');
var handlers = [], storage = {}, timers = [];
global.window = {
  addEventListener: function (t, f) { if (t === 'keydown') handlers.push(f); },
  confirm: function () { return true; }, innerWidth: 1200, innerHeight: 800
};
global.localStorage = {
  getItem: function (k) { return k in storage ? storage[k] : null; },
  setItem: function (k, v) { storage[k] = String(v); },
  removeItem: function (k) { delete storage[k]; }
};
global.setInterval = function () { return 0; };
global.setTimeout = function (f) { timers.push(f); return 0; };
['font', 'tables', 'rules', 'map', 'economy', 'game', 'ai', 'screen', 'music', 'ui',
 'views', 'powergraph', 'help'].forEach(function (f) {
  var file = path.join(__dirname, '..', 'js', f + '.js');
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), {filename: file});
});
global.fakeCanvas = function () {
  var ctx = new Proxy({}, {get: function (t, name) {
    if (name in t) return t[name];
    if (name === 'createImageData')
      return function (w, h) { return {data: new Uint8ClampedArray(w * h * 4)}; };
    return function () {};
  }});
  return {width: 0, height: 0, style: {}, getContext: function () { return ctx; }};
};
global.document = {createElement: fakeCanvas};
UI.lock = function (ms, then) { then(); };

global.key = function (k, shift, repeat) {
  var e = {key: k, code: k, shiftKey: !!shift, repeat: !!repeat,
           preventDefault: function () {}};
  handlers.forEach(function (h) { h(e); });
  for (var n = 0; timers.length > 0 && n < 1e5; n++) timers.shift()();
};
global.failures = 0;
global.check = function(what, ok) {
  console.log((ok ? 'ok   ' : 'FAIL ') + what);
  if (!ok) failures++;
};
/* The text on the screen, recorded as it is drawn */
global.shown = [];
var putText = Screen.putText, putHl = Screen.putHighlighted, clear = Screen.clear;
Screen.clear = function () { shown = []; clear.apply(this, arguments); };
Screen.putText = function (i, j, s) {
  shown.push([i, j, String(s)]);
  putText.apply(this, arguments);
};
Screen.putHighlighted = function (i, j, s) {
  shown.push([i, j, s.replace(/`/g, '')]);
  putHl.apply(this, arguments);
};
global.sees = function (re) { return shown.some(function (t) { return re.test(t[2]); }); };
