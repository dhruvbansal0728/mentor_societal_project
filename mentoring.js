const {createHash} = require('node:crypto')
const {topics} = require('./mentors.js')

function schema(primaryKey) {
  return `
  CREATE TABLE IF NOT EXISTS mentors (
    id ${primaryKey}, owner TEXT UNIQUE, name TEXT, topic INTEGER, skill TEXT,
    intro TEXT, available INTEGER DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS requests (
    id ${primaryKey}, student TEXT, mentor INTEGER REFERENCES mentors(id),
    name TEXT, skill TEXT, note TEXT, status TEXT DEFAULT 'pending'
  );
  CREATE UNIQUE INDEX IF NOT EXISTS active_request ON requests(student)
    WHERE status IN ('pending','accepted');
  CREATE TABLE IF NOT EXISTS messages (
    id ${primaryKey}, request INTEGER REFERENCES requests(id), sender TEXT,
    body TEXT, sent BIGINT, nonce TEXT, UNIQUE(request, sender, nonce)
  );
  CREATE INDEX IF NOT EXISTS thread_messages ON messages(request, id);
`
}

function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), {status})
}

function field(value, limit) {
  check(typeof value === 'string' && value.trim() && value.length <= limit, 'Check the required fields and try again.')
  return value.trim()
}

function checkSkill(topic, skill) {
  check(Number.isInteger(topic) && topics[topic]?.slice(1).includes(skill), 'Choose a skill for this topic.')
}

const profile = 'SELECT id, name, topic, skill, intro, available FROM mentors'
const requestInfo = `SELECT r.id, r.name AS student, r.skill, r.note, r.status, m.name AS mentor,
  m.id AS "mentorId", m.topic FROM requests r JOIN mentors m ON m.id = r.mentor`

async function api(query, path, owner, data) {
  const all = (sql, ...params) => query(sql, params)
  const one = async (sql, ...params) => (await all(sql, ...params))[0]
  if (path === 'mentors') return all(profile + ' WHERE available = 1 ORDER BY id DESC')
  const mentor = await one(profile + ' WHERE owner = ?', owner)
  if (path === 'edit') {
    check(mentor, 'Profile unavailable.', 403)
    checkSkill(data.topic, data.skill)
    const active = await one("SELECT 1 FROM requests WHERE mentor = ? AND status IN ('pending','accepted')", mentor.id)
    check(!active, 'Finish your open requests and conversations before changing your profile.', 409)
    await all('UPDATE mentors SET name = ?, topic = ?, skill = ?, intro = ? WHERE id = ?', field(data.name, 40), data.topic, data.skill, field(data.intro, 160), mentor.id)
    return {}
  }
  if (path === 'register') {
    if (mentor) return mentor
    checkSkill(data.topic, data.skill)
    return one(`INSERT INTO mentors(owner,name,topic,skill,intro) VALUES(?,?,?,?,?)
      RETURNING id, name, topic, skill, intro, available`, owner, field(data.name, 40), data.topic, data.skill, field(data.intro, 160))
  }
  if (path === 'availability') {
    check(mentor && typeof data.available === 'boolean', 'Profile unavailable.', 403)
    await all('UPDATE mentors SET available = ? WHERE owner = ?', Number(data.available), owner)
    return {}
  }
  if (path === 'inbox') {
    if (!mentor) return {}
    const requests = await all(`SELECT inbox.*, latest.body, latest.sender FROM (` + requestInfo + `
      WHERE m.owner = ? AND r.status IN ('pending','accepted')) inbox
      LEFT JOIN messages latest ON latest.id = (SELECT max(id) FROM messages WHERE request = inbox.id)
      ORDER BY inbox.id DESC`, owner)
    return {mentor, requests}
  }
  if (path === 'request') {
    checkSkill(data.topic, data.skill)
    check(Number.isInteger(data.mentorId), 'Select a mentor.')
    const active = await one(requestInfo + " WHERE r.student = ? AND r.status IN ('pending','accepted')", owner)
    if (active) {
      check(active.mentorId === data.mentorId && active.skill === data.skill,
        'You already have an active request. Open it before switching mentors.', 409)
      return active
    }
    const target = await one(profile + ' WHERE id = ? AND available = 1', data.mentorId)
    check(target && target.topic === data.topic, 'This mentor is unavailable. Choose another mentor.', 409)
    const result = await one('INSERT INTO requests(student,mentor,name,skill,note) VALUES(?,?,?,?,?) RETURNING id', owner, target.id, field(data.name, 40), data.skill, field(data.note, 400))
    return one(requestInfo + ' WHERE r.id = ?', result.id)
  }
  if (path === 'current') {
    return await one(requestInfo + " WHERE r.student = ? AND r.status IN ('pending','accepted')", owner) || {}
  }

  check(Number.isInteger(data.id), 'Request unavailable.', 404)
  const thread = await one(requestInfo + ' WHERE r.id = ? AND (m.owner = ? OR r.student = ?)', data.id, owner, owner)
  check(thread, 'Request unavailable in this browser.', 404)
  const isMentor = mentor?.id === thread.mentorId
  if (path === 'status') {
    const next = data.status
    if (thread.status === next) return thread
    const answer = isMentor && thread.status === 'pending' && ['accepted','declined'].includes(next)
    const close = next === 'closed' && (thread.status === 'accepted' || (!isMentor && thread.status === 'pending'))
    check(answer || close, 'This request has already changed. Refresh and try again.', 409)
    await all('UPDATE requests SET status = ? WHERE id = ?', next, data.id)
    return {...thread, status:next}
  }
  if (path === 'message') {
    check(thread.status === 'accepted', 'This conversation is inactive.', 409)
    await all(`INSERT INTO messages(request,sender,body,sent,nonce) VALUES(?,?,?,?,?)
      ON CONFLICT(request,sender,nonce) DO NOTHING`, data.id, isMentor ? 'mentor' : 'student', field(data.body, 1000), Date.now(), field(data.nonce, 64))
    return {}
  }
  check(path === 'thread', 'Unknown action.', 404)
  let messages = []
  if (thread.status === 'accepted') {
    const query = 'SELECT id,sender,body,sent FROM messages WHERE request = ?'
    messages = data.preview
      ? await all(query + ' ORDER BY id DESC LIMIT 1', data.id)
      : await all(query + ' AND id > ? ORDER BY id', data.id, Number(data.after) || 0)
  }
  for (const message of messages) message.sent = Number(message.sent)
  return {...thread, messages}
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') {
    check(Buffer.byteLength(JSON.stringify(req.body)) <= 8192, 'Message too large.', 413)
    return req.body
  }
  let raw = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    raw += chunk
    check(raw.length <= 8192, 'Message too large.', 413)
  }
  try {
    const data = JSON.parse(raw)
    if (data && typeof data === 'object') return data
  } catch {}
  check(false, 'Invalid request.')
}

async function handle(req, res, database) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  const path = req.url.split('?')[0].slice(1) || 'index.html'
  try {
    if (path === 'api/mentors' && req.method === 'GET') {
      const mentors = await database(query => api(query, 'mentors'), false)
      return res.end(JSON.stringify(mentors))
    }
    check(path.startsWith('api/') && req.method === 'POST', 'Not found.', 404)
    const token = req.headers.authorization
    check(/^Bearer [a-f0-9]{64}$/.test(token), 'Browser access key required.', 403)
    const owner = createHash('sha256').update(token).digest('hex')
    const data = await readBody(req)
    const action = path.slice(4)
    const write = !['inbox', 'current', 'thread'].includes(action)
    const result = await database(query => api(query, action, owner, data), write)
    res.end(JSON.stringify(result))
  } catch (error) {
    res.statusCode = error.status || 500
    if (!error.status) console.error(error)
    res.end(JSON.stringify({error:error.status ? error.message : 'Server error. Please try again.'}))
  }
}

module.exports = {schema, handle}
