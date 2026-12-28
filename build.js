const {copyFileSync, mkdirSync} = require('node:fs')
const {join} = require('node:path')

const files = new Map([
  ['index.html', 'text/html'], ['mentor.html', 'text/html'], ['style.css', 'text/css'],
  ['art.svg', 'image/svg+xml'], ['mentoring.webp', 'image/webp'],
  ...['mentors.js', 'storage.js', 'app.js', 'connect.js', 'portal.js', 'student.js'].map(file => [file, 'text/javascript'])
])

module.exports = files

if (require.main === module) {
  const output = join(__dirname, 'public')
  mkdirSync(output, {recursive:true})
  for (const file of files.keys()) copyFileSync(join(__dirname, file), join(output, file))
}
