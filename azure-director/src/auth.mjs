import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

export function createTokenVerifier(projectId = 'reelcraft-studio-app') {
  let auth
  function ensureAuth() {
    if (!auth) {
      const app = getApps().find(a => a.name === 'reelcraft-director')
        || initializeApp({ projectId }, 'reelcraft-director')
      auth = getAuth(app)
    }
    return auth
  }

  return async function verifyBearer(authHeader) {
    if (typeof authHeader !== 'string') return null
    const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim())
    if (!match) return null
    try {
      const decoded = await ensureAuth().verifyIdToken(match[1], false)
      return decoded?.uid ? { uid: decoded.uid, email: decoded.email || null } : null
    } catch {
      return null
    }
  }
}
