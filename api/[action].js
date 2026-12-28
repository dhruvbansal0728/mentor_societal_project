const {Pool} = require('pg')
const {schema, handle} = require('../mentoring.js')

const pool = new Pool({connectionString:process.env.DATABASE_URL, max:4, idleTimeoutMillis:5000})
const namespace = process.env.VERCEL_ENV === 'production' ? 'mentorlink' : 'mentorlink_preview'
let initialized = false

async function runPostgres(operation, write) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    // Serialize changes across instances, including simultaneous first requests.
    const initialize = !initialized
    if (write || initialize) await client.query('SELECT pg_advisory_xact_lock(735814)')
    if (initialize) await client.query('CREATE SCHEMA IF NOT EXISTS ' + namespace)
    await client.query('SET LOCAL search_path TO ' + namespace)
    if (initialize) await client.query(schema('SERIAL PRIMARY KEY'))
    const result = await operation(async (sql, params) => {
      let index = 0
      const statement = sql.replaceAll('?', () => '$' + (++index))
      const {rows} = await client.query(statement, params)
      return rows
    })
    await client.query('COMMIT')
    initialized = true
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

module.exports = (req, res) => handle(req, res, runPostgres)
