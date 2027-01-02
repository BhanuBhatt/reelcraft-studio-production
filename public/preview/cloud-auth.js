// Browser-only Firebase Google Auth loaded from gstatic CDN (no bundling).
// Stays inactive inside server/production/ (data-account) and offline Node tests.
const CDN = 'https://www.gstatic.com/firebasejs/13.5.1'

let initialized = null
let currentUser = null
let sdk = null
let auth = null
const listeners = new Set()

export function isCloudMode() {
  const cfg = globalThis.REELCRAFT_CLOUD
  const hasDoc = typeof document !== 'undefined'
  if (!hasDoc || document.documentElement?.dataset.account) return false
  return !!(cfg?.directorUrl && cfg?.firebaseConfig?.apiKey && cfg?.firebaseConfig?.projectId)
}

export function getCloudDirectorUrl() {
  return isCloudMode() ? globalThis.REELCRAFT_CLOUD.directorUrl : null
}

export function getCloudUser() {
  return currentUser
}

export function onCloudAuthChange(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function notify() {
  for (const fn of listeners) {
    try { fn(currentUser) } catch {}
  }
}

export async function initCloudAuth() {
  if (!isCloudMode()) return null
  if (initialized) return initialized
  initialized = (async () => {
    const [appMod, authMod] = await Promise.all([
      import(`${CDN}/firebase-app.js`),
      import(`${CDN}/firebase-auth.js`)
    ])
    sdk = authMod
    const cfg = globalThis.REELCRAFT_CLOUD.firebaseConfig
    const app = appMod.getApps().find(a => a.name === 'reelcraft-cloud')
      || appMod.initializeApp(cfg, 'reelcraft-cloud')
    auth = authMod.getAuth(app)
    await new Promise(resolve => {
      let settled = false
      authMod.onAuthStateChanged(auth, user => {
        currentUser = user ? {
          uid: user.uid,
          name: user.displayName || user.email || 'Creator',
          email: user.email || '',
          photoURL: user.photoURL || ''
        } : null
        notify()
        if (!settled) { settled = true; resolve() }
      })
    })
    return auth
  })().catch(err => {
    initialized = null
    throw err
  })
  return initialized
}

export async function signInWithGoogle() {
  await initCloudAuth()
  const provider = new sdk.GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const cred = await sdk.signInWithPopup(auth, provider)
  return cred.user
}

export async function signOutCloud() {
  if (!auth || !sdk) return
  await sdk.signOut(auth)
}

export async function getCloudIdToken(forceRefresh = false) {
  await initCloudAuth()
  if (!auth?.currentUser) return null
  return auth.currentUser.getIdToken(forceRefresh)
}
