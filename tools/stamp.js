// Writes the fingerprint of all shipped files into sw.js. Run it last before every release:  node tools/stamp.js
// Without a new version, phones would keep the old files; a test compares it.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), root = path.join(__dirname, '..'), SW = path.join(root, 'sw.js');
function version() {
  const files = new Function('return ' + fs.readFileSync(SW, 'utf8').match(/const FILES = (\[[\s\S]*?\]);/)[1])(), sum = crypto.createHash('sha256');
  for (const f of files) if (f !== './') sum.update(fs.readFileSync(path.join(root, f)));
  return 'calorie-jar-' + sum.digest('hex').slice(0, 10);
}
module.exports = { version };
if (require.main === module) { const v = version(); fs.writeFileSync(SW, fs.readFileSync(SW, 'utf8').replace(/VERSION = '[^']*'/, "VERSION = '" + v + "'")); console.log(v); }
