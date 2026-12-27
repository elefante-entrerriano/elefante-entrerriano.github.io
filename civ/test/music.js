/* The background music: node test/music.js */
require('./screen.js');
var fs = require('fs'), path = require('path'), made = [], blocked = true;
global.Audio = function (src) {
  this.src = src; this.paused = true; this.error = null; made.push(this);
};
Audio.prototype.play = function () {
  if (blocked) return Promise.reject(new Error('NotAllowedError'));
  this.paused = false;
  return Promise.resolve();
};
Audio.prototype.pause = function () { this.paused = true; };
function sounding() {
  return made.filter(function (a) { return !a.paused; })
             .map(function (a) { return a.src; }).join();
}
check('there is a file for each civilization', TRIBES.every(function (t) {
  return fs.existsSync(path.join(__dirname, '..', 'music', t.id + '.ogg')); }));
UI.init(fakeCanvas());
check('silence while choosing', made.length === 0 && sees(/F3 turns it off \(it is now on\)/));
UI.setup.tribe = 'Greeks';
key('Enter');
UI.alerts = []; UI.menu = null; UI.situation = 'ViewingMap';
check('the game goes on if the browser allows no sound', UI.game !== null && sounding() === '');
blocked = false;
key('j');
check('it sounds with the next key', sounding() === 'music/Greeks.ogg');
check('as a loop', made[0].loop && made[0].volume === MUSIC_VOLUME);
key('k'); key('Tab');
check('the same all the time', made.length === 1);
key('F3');
check('F3 turns it off', sounding() === '');
key('j');
check('and it stays off', sounding() === '');
Music.init();
check('also the next time', Music.on === false);
key('F3', false, true);
check('F3 held down does nothing', !Music.on);
key('F3');
check('F3 turns it on where it was', sounding() === 'music/Greeks.ogg' && made.length === 1);
UI.save();
UI.restore(UI.loadSave());
check('a saved game has it too', sounding() === 'music/Greeks.ogg');
UI.openSetup();
check('silence after leaving', sounding() === '');
key('F3');
check('F3 works there', sees(/it is now off/));
delete global.Audio;
key('F3');
UI.setup.tribe = 'Romans';
key('Enter');
check('without sound the game works', UI.game !== null);
console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
