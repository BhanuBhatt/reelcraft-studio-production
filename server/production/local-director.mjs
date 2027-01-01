import {compileFunction} from 'node:vm'
import {cleanResult, rulesFor} from '../../public/preview/creative.js'

const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null

// Optional self-hosted inference on this machine. The browser cannot choose the target or model.
export function localDirector(model, request = fetch) {
  if (!model) return null
  if (!/^[a-zA-Z0-9_.:/-]{1,120}$/.test(model) || /cloud/i.test(model))
    throw Error('LOCAL_MODEL must be an installed local model')
  return async (input, signal) => {
    const response = await request('http://127.0.0.1:11434/api/chat', {
      method: 'POST', redirect: 'error', signal,
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        model, stream: false, format: 'json',
        messages: [{role: 'system', content: rulesFor(input)}, {role: 'user', content: JSON.stringify(input)}],
        options: {num_predict: input.mode === 'chat' ? 2200 : input.mode === 'animate'
          ? Math.min(10000, 3400 * input.shots.length) : Math.max(4000, 800 + input.shots.length * 420)}
      })
    })
    if (!response.ok) throw Error('Local inference unavailable')
    const result = await response.json()
    const meter = {kind: input.mode, tokensIn: count(result.prompt_eval_count),
      tokensOut: count(result.eval_count), usd: null}
    try {
      const answer = cleanResult(JSON.parse(result.message.content), input)
      // Syntax check only. The isolated player handles actual execution.
      for (const clip of answer.clips || []) {
        if (clip.js) compileFunction(clip.js, ['root','tl','gsap','D','accent'])
      }
      return {answer, meter}
    } catch {
      return {error: 'invalid_response', meter}
    }
  }
}
