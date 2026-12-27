import type { IncomingMessage } from 'node:http'
import { isIP } from 'node:net'

/** Forward only the request metadata used for public page-view statistics. */
export function visitorHeaders(req: IncomingMessage): Record<string, string> {
  const headers: Record<string, string> = {}
  const agent = req.headers['user-agent']
  if (agent) headers['User-Agent'] = agent

  const peer = req.socket.remoteAddress?.replace(/^::ffff:/i, '')
  if (!peer || !isIP(peer)) return headers
  let visitor = peer
  if (peer === '::1' || (isIP(peer) === 4 && peer.startsWith('127.'))) {
    // Local Nginx appends the address it observed to the right of any incoming chain.
    const chain = req.headers['x-forwarded-for']
    const last = (Array.isArray(chain) ? chain.join(',') : chain)?.split(',').pop()?.trim()
    if (last && isIP(last)) visitor = last
  }
  headers['X-Forwarded-For'] = visitor
  return headers
}
