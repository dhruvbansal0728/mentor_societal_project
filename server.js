// Local mode uses the built-in Node 24 SQLite driver.
const http = require('node:http')
const {readFileSync, mkdirSync} = require('node:fs')
const {join} = require('node:path')
const {DatabaseSync} = require('node:sqlite')
const {networkInterfaces} = require('node:os')
const files = require('./build.js')
const {schema, handle} = require('./mentoring.js')

const directory = process.env.MENTORLINK_DATA || join(__dirname, '.mentorlink')
mkdirSync(directory, {recursive:true})
const db = new DatabaseSync(join(directory, 'mentorlink.sqlite'))
db.exec(schema('INTEGER PRIMARY KEY'))

// Keep dependent reads and writes together on the single local connection.
let queue = Promise.resolve()
function runLocal(operation, write) {
  const result = queue.then(async () => {
    if (write) db.exec('BEGIN IMMEDIATE')
    try {
      const response = await operation((sql, params) => db.prepare(sql).all(...params))
      if (write) db.exec('COMMIT')
      return response
    } catch (error) {
      if (write) db.exec('ROLLBACK')
      throw error
    }
  })
  queue = result.catch(() => {})
  return result
}

const server = http.createServer((req, res) => {
  const path = req.url.split('?')[0].slice(1) || 'index.html'
  if (req.method === 'GET' && files.has(path)) {
    res.setHeader('Content-Type', files.get(path))
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Frame-Options', 'DENY')
    return res.end(readFileSync(join(__dirname, path)))
  }
  return handle(req, res, runLocal)
})

const lan = process.argv.includes('--lan')
const port = Number(process.env.PORT || 3000)
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('MentorLink  http://127.0.0.1:' + port)
  if (lan) {
    for (const address of Object.values(networkInterfaces()).flat()) {
      if (!address.internal && address.family === 'IPv4') console.log('Network  http://' + address.address + ':' + port)
    }
  }
})
