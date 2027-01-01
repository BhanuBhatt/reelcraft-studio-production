import {configuration} from './config.mjs'
import {openStore} from './store.mjs'

process.umask(0o077)
const [action, name] = process.argv.slice(2)
const store = openStore(configuration(process.env).database)
try {
  const key = store.manage(action, name)
  if (key) {
    console.error('Private sign-in key. Save it now in a password manager. It cannot be retrieved later.')
    console.log(key)
  } else console.log('Account disabled and sessions revoked.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  store.close()
}
