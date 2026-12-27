/* The background music: a loop for each civilization, music/<its id>.ogg.
 * F3 turns it on and off. */
var MUSIC_VOLUME = 0.5;             /* From 0 to 1 */

var Music = {
  on: true,
  tribe: null,                      /* Whose music should sound, or null */
  audio: null,

  init: function () {
    try {
      this.on = window.localStorage.getItem('civjs-music') !== 'off';
    } catch (e) { /* on */ }
  },

  /* The music of a civilization, from its beginning; null for silence */
  play: function (tribe) {
    if (this.audio) this.audio.pause();
    this.audio = null;
    this.tribe = tribe;
    this.resume();
  },

  /* Makes it sound if it should and does not. Browsers allow no sound until a
   * key is pressed, so this is called again with every key. */
  resume: function () {
    if (!this.on || this.tribe === null || typeof Audio === 'undefined') return;
    if (!this.audio) {
      this.audio = new Audio('music/' + this.tribe + '.ogg');
      this.audio.loop = true;
      this.audio.volume = MUSIC_VOLUME;
    }
    /* Without the file, the game goes on in silence */
    if (!this.audio.paused || this.audio.error) return;
    var started = this.audio.play();
    if (started && started.catch) started.catch(function () {});
  },

  toggle: function () {
    this.on = !this.on;
    try {
      window.localStorage.setItem('civjs-music', this.on ? 'on' : 'off');
    } catch (e) { /* not remembered */ }
    if (this.on) this.resume();
    else if (this.audio) this.audio.pause();
  }
};
