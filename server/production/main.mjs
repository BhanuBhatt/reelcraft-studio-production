import {configuration} from './config.mjs'
import {productionServer} from './http.mjs'

process.umask(0o077)
const config = configuration(process.env)
const {server, store} = productionServer(config)
server.listen(config.port, config.host, () => console.log('ReelCraft listening on port', config.port))
function shutdown() {
  server.close(() => {
    store.close()
  })
  setTimeout(() => server.closeAllConnections(), 125000).unref()
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
