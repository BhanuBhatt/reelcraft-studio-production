import { app } from '@azure/functions'
import { createTokenVerifier } from '../auth.mjs'
import { createQuotaStore, createTableClientFromEnv } from '../quota.mjs'
import { createDirectorHandler } from '../handler.mjs'

let cachedHandler

function getHandler() {
  if (!cachedHandler) {
    const tableClient = createTableClientFromEnv(process.env)
    const dailyLimit = process.env.DAILY_REQUEST_LIMIT ? Number(process.env.DAILY_REQUEST_LIMIT) : 20
    cachedHandler = createDirectorHandler({
      env: process.env,
      verifyBearer: createTokenVerifier(process.env.FIREBASE_PROJECT_ID || 'reelcraft-studio-app'),
      quotaStore: createQuotaStore(tableClient, { dailyLimit })
    })
  }
  return cachedHandler
}

app.http('director', {
  route: 'director',
  methods: ['GET', 'POST', 'OPTIONS'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    try {
      return await getHandler()(request)
    } catch (err) {
      context.error('Director initialization failed', err?.message || err)
      return {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
        body: JSON.stringify({ error: 'Director unavailable' })
      }
    }
  }
})
