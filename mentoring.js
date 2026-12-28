const {createHash} = require('node:crypto')
const {topics, mentors} = require('./mentors.js')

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
  CREATE TABLE IF NOT EXISTS documents (
    message INTEGER PRIMARY KEY REFERENCES messages(id),
    filename TEXT NOT NULL, bytes INTEGER NOT NULL, content BYTEA NOT NULL
  );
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

const maxDocumentBytes = 3 * 1024 * 1024
const documentTypes = {
  pdf: content => content.subarray(0, 5).toString() === '%PDF-',
  doc: content => content.subarray(0, 8).toString('hex') === 'd0cf11e0a1b11ae1',
  docx: content => content.subarray(0, 4).toString('hex') === '504b0304' && content.includes('word/document.xml'),
  txt: content => !content.includes(0)
}

function readDocument(file) {
  const filename = field(file.name, 180)
  const extension = filename.split('.').pop().toLowerCase()
  check(filename.includes('.') && !/[\\/\x00-\x1f\x7f]/.test(filename) && Object.hasOwn(documentTypes, extension),
    'Choose a PDF, DOC, DOCX or TXT file.')
  check(typeof file.content === 'string', 'Select a document to upload.')
  const content = Buffer.from(file.content, 'base64')
  check(content.length && content.toString('base64') === file.content, 'The document is empty or unreadable.')
  check(content.length <= maxDocumentBytes, 'Choose a document up to 3 MB.', 413)
  check(documentTypes[extension](content), 'The document does not match its file type.')
  return {filename, content}
}

// Classroom inboxes have independent access keys, separate from volunteer profiles.
function classroomOwner(id, key) {
  check(Number.isInteger(id) && mentors[id] && typeof key === 'string' && /^[a-f0-9]{64}$/.test(key),
    'Invalid classroom invitation.')
  return createHash('sha256').update('Classroom ' + id + '.' + key).digest('hex')
}

const profile = 'SELECT id, name, topic, skill, intro, available FROM mentors'
const requestInfo = `SELECT r.id, r.name AS student, r.skill, r.note, r.status, m.name AS mentor,
  m.id AS "mentorId", m.topic, m.available AS availability FROM requests r JOIN mentors m ON m.id = r.mentor`

async function api(query, path, owner, data) {
  const all = (sql, ...params) => query(sql, params)
  const one = async (sql, ...params) => (await all(sql, ...params))[0]
  if (path === 'mentors') return all(profile + ' WHERE available = 1 ORDER BY id DESC')
  const mentor = await one(profile + ' WHERE owner = ?', owner)
  if (path === 'picker') {
    const profiles = await all(profile + ' WHERE available = 1 OR owner = ? ORDER BY name', owner)
    const owners = [owner]
    for (const person of mentors) {
      const key = data.keys?.[person.id]
      owners.push(key ? classroomOwner(person.id, key) : null)
    }
    const counts = await all(`SELECT m.owner, count(*) AS pending FROM requests r
      JOIN mentors m ON m.id = r.mentor WHERE r.status = 'pending'
      AND m.owner IN (${owners.map(() => '?').join(',')}) GROUP BY m.owner`, ...owners)
    const pending = owners.map(key => Number(counts.find(row => row.owner === key)?.pending || 0))
    return {profiles, mine:mentor?.id, pending:pending[0], classroom:pending.slice(1)}
  }
  if (path === 'edit') {
    check(mentor && mentor.available >= 0, 'Profile unavailable.', 403)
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
    check(mentor && mentor.available >= 0 && typeof data.available === 'boolean', 'Profile unavailable.', 403)
    await all('UPDATE mentors SET available = ? WHERE owner = ?', Number(data.available), owner)
    return {}
  }
  if (path === 'inbox') {
    if (!mentor) return {}
    const requests = await all(`SELECT inbox.*, latest.sender,
      COALESCE(NULLIF(latest.body, ''), 'Document · ' || d.filename) AS body FROM (` + requestInfo + `
      WHERE m.owner = ? AND r.status IN ('pending','accepted')) inbox
      LEFT JOIN messages latest ON latest.id = (SELECT max(id) FROM messages WHERE request = inbox.id)
      LEFT JOIN documents d ON d.message = latest.id
      ORDER BY inbox.id DESC`, owner)
    return {mentor, requests}
  }
  if (path === 'request') {
    checkSkill(data.topic, data.skill)
    const name = field(data.name, 40)
    const note = field(data.note, 400)
    let target
    let classroom
    if (data.classroom) {
      const {id, key} = data.classroom
      classroom = classroomOwner(id, key)
      check(mentors[id].areas.includes(data.topic), 'Choose a mentor for this topic.')
      target = await one(profile + ' WHERE owner = ?', classroom)
    } else {
      check(Number.isInteger(data.mentorId), 'Select a mentor.')
      target = await one(profile + ' WHERE id = ? AND available = 1', data.mentorId)
    }
    const active = await one(requestInfo + " WHERE r.student = ? AND r.status IN ('pending','accepted')", owner)
    if (active) {
      check(active.mentorId === target?.id && active.skill === data.skill && active.topic === data.topic,
        'You already have an active request. Open it before switching mentors.', 409)
      return active
    }
    if (classroom) {
      const person = mentors[data.classroom.id]
      // A negative availability keeps classroom roles out of the public directory.
      if (!target) {
        target = await one(`INSERT INTO mentors(owner,name,topic,skill,intro,available)
          VALUES(?,?,?,?,?,-1) RETURNING id, topic`, classroom, person.name, data.topic, data.skill, person.intro)
      } else if (target.topic !== data.topic) {
        const busy = await one("SELECT 1 FROM requests WHERE mentor = ? AND status IN ('pending','accepted')", target.id)
        check(!busy, 'Finish the current classroom session first.', 409)
        target = await one('UPDATE mentors SET topic = ?, skill = ? WHERE id = ? RETURNING id, topic',
          data.topic, data.skill, target.id)
      }
    }
    check(target && target.topic === data.topic, 'This mentor is unavailable. Choose another mentor.', 409)
    const result = await one('INSERT INTO requests(student,mentor,name,skill,note) VALUES(?,?,?,?,?) RETURNING id',
      owner, target.id, name, data.skill, note)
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
    check(!data.attachment || isMentor, 'Only the mentor can attach documents.', 403)
    const file = data.attachment ? readDocument(data.attachment) : null
    const text = file && !data.body ? '' : field(data.body, 1000)
    const message = await one(`INSERT INTO messages(request,sender,body,sent,nonce) VALUES(?,?,?,?,?)
      ON CONFLICT(request,sender,nonce) DO NOTHING RETURNING id`,
      data.id, isMentor ? 'mentor' : 'student', text, Date.now(), field(data.nonce, 64))
    if (message && file) {
      await all('INSERT INTO documents(message,filename,bytes,content) VALUES(?,?,?,?)',
        message.id, file.filename, file.content.length, file.content)
    }
    return {}
  }
  if (path === 'download') {
    check(thread.status === 'accepted' && Number.isInteger(data.message), 'Document unavailable.', 404)
    const file = await one(`SELECT d.content FROM documents d JOIN messages m ON m.id = d.message
      WHERE m.request = ? AND m.id = ?`, thread.id, data.message)
    check(file, 'Document unavailable.', 404)
    return file.content
  }
  check(path === 'thread', 'Unknown action.', 404)
  let messages = []
  if (thread.status === 'accepted') {
    const query = `SELECT m.id,m.sender,m.body,m.sent,d.filename,d.bytes FROM messages m
      LEFT JOIN documents d ON d.message = m.id WHERE m.request = ?`
    messages = data.preview
      ? await all(query + ' ORDER BY m.id DESC LIMIT 1', data.id)
      : await all(query + ' AND m.id > ? ORDER BY m.id', data.id, Number(data.after) || 0)
  }
  for (const message of messages) message.sent = Number(message.sent)
  return {...thread, messages}
}

async function readBody(req, action) {
  // Base64 takes four characters per three bytes. Keep the usual cap for other requests.
  const limit = action === 'message' ? 8192 + maxDocumentBytes * 4 / 3 : 8192
  if (req.body && typeof req.body === 'object') {
    check(Buffer.byteLength(JSON.stringify(req.body)) <= limit, 'Message too large.', 413)
    return req.body
  }
  let raw = ''
  let size = 0
  req.setEncoding('utf8')
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk)
    check(size <= limit, 'Message too large.', 413)
    raw += chunk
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
    const action = path.slice(4)
    const data = await readBody(req, action)
    const classroom = /^Classroom (\d+)\.([a-f0-9]{64})$/.exec(token)
    let owner
    if (classroom) {
      check(['inbox', 'thread', 'status', 'message', 'download'].includes(action), 'Choose a mentor profile.', 403)
      owner = classroomOwner(Number(classroom[1]), classroom[2])
    } else {
      check(/^Bearer [a-f0-9]{64}$/.test(token), 'Browser access key required.', 403)
      owner = createHash('sha256').update(token).digest('hex')
    }
    const write = !['inbox', 'current', 'thread', 'picker', 'download'].includes(action)
    const result = await database(query => api(query, action, owner, data), write)
    if (action === 'download') {
      res.setHeader('Content-Type', 'application/octet-stream')
      res.setHeader('Content-Disposition', 'attachment')
      return res.end(result)
    }
    res.end(JSON.stringify(result))
  } catch (error) {
    res.statusCode = error.status || 500
    if (!error.status) console.error(error)
    res.end(JSON.stringify({error:error.status ? error.message : 'Server error. Please try again.'}))
  }
}

module.exports = {schema, handle}
