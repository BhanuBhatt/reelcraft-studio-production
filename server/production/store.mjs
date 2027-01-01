import {createHash, randomBytes, randomUUID} from 'node:crypto'
import {mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {DatabaseSync} from 'node:sqlite'

const secret = () => randomBytes(32).toString('base64url')
const digest = value => createHash('sha256').update(value).digest('hex')
const dayStart = now => now - now % 86400000

// One local SQLite store per installation. Only generated random credentials are accepted.
export function openStore(path) {
  mkdirSync(dirname(path), {recursive: true, mode: 0o700})
  const db = new DatabaseSync(path, {timeout: 3000})
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, secret_hash TEXT UNIQUE
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS expiry ON sessions(expires);
    CREATE TABLE IF NOT EXISTS calls (
      id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
      started INTEGER NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL,
      input INTEGER, output INTEGER
    ) STRICT;
    CREATE INDEX IF NOT EXISTS user_time ON calls(user_id, started);
  `)
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  function manage(action, name) {
    if (!['create','rotate','disable'].includes(action) || typeof name !== 'string' ||
        !/^[a-z0-9][a-z0-9_.-]{1,39}$/.test(name))
      throw Error('Use create, rotate or disable and a 2–40 character lowercase username (letters, digits, _, . or -).')
    return transaction(() => {
      const user = db.prepare('SELECT id FROM users WHERE name=?').get(name)
      const key = action === 'disable' ? null : secret()
      if (action === 'create') {
        if (user) throw Error('User already exists')
        db.prepare('INSERT INTO users VALUES(?,?,?)').run(randomUUID(), name, digest(key))
      } else {
        if (!user) throw Error('Unknown user')
        db.prepare('UPDATE users SET secret_hash=? WHERE id=?').run(key && digest(key), user.id)
        db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id)
      }
      return key
    })
  }
  function login(key, ttl, now) {
    if (typeof key !== 'string' || !/^[\w-]{43}$/.test(key)) return null
    return transaction(() => {
      const user = db.prepare('SELECT id FROM users WHERE secret_hash=?').get(digest(key))
      if (!user) return null
      db.prepare('DELETE FROM sessions WHERE expires<=?').run(now)
      // Bound stored sessions even when a valid credential is repeatedly used.
      db.prepare(`DELETE FROM sessions WHERE hash IN (
        SELECT hash FROM sessions WHERE user_id=? ORDER BY expires DESC LIMIT -1 OFFSET 7
      )`).run(user.id)
      const token = secret()
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token), user.id, now + ttl * 1000)
      return token
    })
  }
  function current(token, now) {
    return token && db.prepare(`SELECT id,name FROM users JOIN sessions ON users.id=sessions.user_id
      WHERE hash=? AND expires>? AND secret_hash IS NOT NULL`).get(digest(token), now)
  }
  function logout(token) {
    db.prepare('DELETE FROM sessions WHERE hash=?').run(digest(token))
  }
  // Count before dispatch, including interrupted or failed requests. A timeout may still consume work.
  function reserve(user, kind, limits, now) {
    return transaction(() => {
      const since = dayStart(now)
      const day = db.prepare('SELECT count(*) AS n FROM calls WHERE user_id=? AND started>=?').get(user, since)
      if (day.n >= limits.day) return {retry: Math.ceil((since + 86400000 - now) / 1000)}
      const minute = db.prepare('SELECT count(*) AS n,min(started) AS first FROM calls WHERE user_id=? AND started>?')
        .get(user, now - 60000)
      if (minute.n >= limits.minute) return {retry: Math.ceil((minute.first + 60000 - now) / 1000)}
      const result = db.prepare('INSERT INTO calls(user_id,started,kind,status) VALUES(?,?,?,?)')
        .run(user, now, kind, 'pending')
      return {id: result.lastInsertRowid}
    })
  }
  function finish(id, status, meter) {
    db.prepare('UPDATE calls SET status=?,input=?,output=? WHERE id=?')
      .run(status, meter?.tokensIn ?? null, meter?.tokensOut ?? null, id)
  }
  function usage(user, now) {
    const since = dayStart(now)
    const totals = db.prepare(`SELECT count(*) AS requests, count(*) FILTER(WHERE started>=?) AS today,
      count(*) FILTER(WHERE status='ok') AS succeeded,
      count(*) FILTER(WHERE status='pending') AS pending,
      count(*) FILTER(WHERE status='failed') AS failed,
      coalesce(sum(input),0) AS tokensIn, coalesce(sum(output),0) AS tokensOut,
      count(*) FILTER(WHERE input IS NULL OR output IS NULL) AS unmetered
      FROM calls WHERE user_id=?`).get(since, user)
    const byMode = db.prepare('SELECT kind,count(*) AS requests FROM calls WHERE user_id=? GROUP BY kind').all(user)
    return {...totals, byMode}
  }
  return {manage, login, current, logout, reserve, finish, usage, close: () => db.close()}
}
