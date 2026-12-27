/* Loads the game scripts into Node's global scope, as the browser does */
var fs = require('fs'), vm = require('vm'), path = require('path');
var FILES = ['font.js', 'tables.js', 'rules.js', 'map.js', 'economy.js',
             'game.js', 'ai.js'];
module.exports = function () {
  FILES.forEach(function (f) {
    var file = path.join(__dirname, '..', 'js', f);
    if (fs.existsSync(file))
      vm.runInThisContext(fs.readFileSync(file, 'utf8'), {filename: file});
  });
};
