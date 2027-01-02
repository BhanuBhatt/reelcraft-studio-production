import { TableClient } from '@azure/data-tables'

const DEFAULT_TABLE_NAME = 'DirectorDailyQuota'
const DEFAULT_LIMIT = 20
const MAX_RETRIES = 40

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

export function utcDateKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10)
}

export function secondsUntilNextUtcDay(nowMs = Date.now()) {
  const nextMidnight = Math.floor(nowMs / 86400000) * 86400000 + 86400000
  return Math.max(1, Math.ceil((nextMidnight - nowMs) / 1000))
}

function safeKey(value) {
  if (typeof value !== 'string' || !value || value.length > 128) throw Error('Invalid quota key')
  return encodeURIComponent(value).replace(/%/g, '_')
}

function parseLimit(raw) {
  if (raw === undefined || raw === '') return DEFAULT_LIMIT
  const n = Number(raw)
  return Number.isSafeInteger(n) && n >= 1 && n <= 10000 ? n : DEFAULT_LIMIT
}

export function createTableClientFromEnv(env = process.env) {
  const connectionString = env.QUOTA_STORAGE_CONNECTION_STRING || env.AzureWebJobsStorage
  const tableName = env.QUOTA_TABLE_NAME || DEFAULT_TABLE_NAME
  if (!connectionString || connectionString === 'UseDevelopmentStorage=true') {
    throw Error('Set QUOTA_STORAGE_CONNECTION_STRING (or AzureWebJobsStorage) for Table Storage quota.')
  }
  return TableClient.fromConnectionString(connectionString, tableName)
}

export function createQuotaStore(tableClient, { dailyLimit = DEFAULT_LIMIT, clock = Date.now } = {}) {
  const limit = parseLimit(dailyLimit)
  let tableReady

  async function ensureTable() {
    if (!tableReady) {
      tableReady = tableClient.createTable().catch(err => {
        if (err?.statusCode === 409) return
        tableReady = undefined
        throw err
      })
    }
    return tableReady
  }

  async function getUsage(uid) {
    await ensureTable()
    const partitionKey = safeKey(uid)
    const rowKey = utcDateKey(clock())
    try {
      const entity = await tableClient.getEntity(partitionKey, rowKey)
      const count = Number.isSafeInteger(Number(entity.count)) && Number(entity.count) >= 0 ? Number(entity.count) : 0
      return { used: count, remaining: Math.max(0, limit - count), limit, day: rowKey }
    } catch (err) {
      if (err?.statusCode === 404) return { used: 0, remaining: limit, limit, day: rowKey }
      throw err
    }
  }

  // Reserve atomically via ETag optimistic concurrency before calling Azure OpenAI.
  async function consume(uid) {
    await ensureTable()
    const now = clock()
    const partitionKey = safeKey(uid)
    const rowKey = utcDateKey(now)
    const retryAfter = secondsUntilNextUtcDay(now)

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      let existing
      try {
        existing = await tableClient.getEntity(partitionKey, rowKey)
      } catch (err) {
        if (err?.statusCode !== 404) throw err
      }

      if (!existing) {
        try {
          await tableClient.createEntity({
            partitionKey,
            rowKey,
            count: 1,
            updatedAt: new Date(now).toISOString()
          })
          return { allowed: true, used: 1, remaining: Math.max(0, limit - 1), limit, day: rowKey }
        } catch (err) {
          if (err?.statusCode === 409 || err?.statusCode === 412) {
            await pause(Math.floor(Math.random() * 20) + 5)
            continue
          }
          throw err
        }
      }

      const current = Number.isSafeInteger(Number(existing.count)) && Number(existing.count) >= 0 ? Number(existing.count) : 0
      if (current >= limit) {
        return { allowed: false, used: current, remaining: 0, limit, day: rowKey, retryAfter }
      }

      const nextCount = current + 1
      try {
        await tableClient.updateEntity(
          {
            partitionKey,
            rowKey,
            count: nextCount,
            updatedAt: new Date(now).toISOString()
          },
          'Replace',
          { etag: existing.etag }
        )
        return { allowed: true, used: nextCount, remaining: Math.max(0, limit - nextCount), limit, day: rowKey }
      } catch (err) {
        if (err?.statusCode === 412 || err?.statusCode === 409) {
          await pause(Math.floor(Math.random() * 20) + 5)
          continue
        }
        throw err
      }
    }

    throw Error('Could not reserve quota after retries')
  }

  return { getUsage, consume, limit }
}
