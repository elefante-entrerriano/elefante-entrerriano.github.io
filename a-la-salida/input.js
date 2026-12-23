/* The keyboard: which keys are held, and a queue with the ones that were
 * pressed. Letters are in upper case, and the others are 'left', 'right',
 * 'up', 'down', 'enter', 'space', 'escape' and 'shift'. */
function Input() {
    var that = this;
    var NAMES = {ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
                 Enter: 'enter', ' ': 'space', Escape: 'escape', Shift: 'shift'};
    var queue = [], held = {};

    function name_of(event) { return NAMES[event.key] || (event.key.length == 1 ? event.key.toUpperCase() : null); }

    window.addEventListener('keydown', function (event) {
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        var key = name_of(event);
        if (!key) return;
        event.preventDefault();
        if (event.repeat) return;
        held[key] = true;
        if (queue.length < 32) queue.push(key);
    });
    window.addEventListener('keyup', function (event) { delete held[name_of(event)]; });
    window.addEventListener('blur', function () { held = {}; });

    that.clear = function () { queue = []; };
    that.read = function () { return queue.length ? queue.shift() : null; };
    that.held = function (key) { return !!held[key]; };
}
