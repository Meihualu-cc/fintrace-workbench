type ChatRequest = {
  question: string
  context: string
  signal: AbortSignal
  model?: string
}

const prompt = [
  '你是财报研究助手。仅依据下方证据表回答，用简洁的中文纯文本，不输出思考过程。',
  '保留公司、财年、单位和指标口径。每项结论后标注表中已有的证据序号，例如 [1] 或 [1][2]。',
  '不得编造数字、引用、原因或投资建议。材料不足时明确指出缺少哪些数据。',
].join('')

function parseFrame(line: string) {
  let frame
  try {
    frame = JSON.parse(line)
  } catch {
    throw new Error('Ollama 返回了无效的 JSON')
  }
  if (frame?.error) throw new Error('Ollama 生成失败，请检查本地模型')
  const content = frame?.message?.content ?? ''
  if (typeof content !== 'string' || (!frame?.message && frame?.done !== true)) {
    throw new Error('Ollama 响应格式异常')
  }
  return { content, done: frame.done === true }
}

export async function* ollamaStream({
  question,
  context,
  signal,
  model = 'qwen3:4b',
}: ChatRequest): AsyncGenerator<string> {
  signal.throwIfAborted()
  const request = new AbortController()
  const cancel = () => request.abort(signal.reason)
  const timeout = () => request.abort(new DOMException('Ollama 响应超时，请重试', 'TimeoutError'))
  signal.addEventListener('abort', cancel, { once: true })
  // 预留模型冷启动时间，首包之后按空闲时间计时。
  let timer = setTimeout(timeout, 90_000)
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  const stopReading = () => {
    void reader?.cancel().catch(() => {})
  }
  try {
    const res = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: request.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: true,
        think: false,
        messages: [
          { role: 'system', content: `${prompt}\n\n证据表\n${context}` },
          { role: 'user', content: question },
        ],
      }),
    })
    if (!res.ok) throw new Error(`Ollama 请求失败（HTTP ${res.status}），请检查本地模型`)
    if (!res.body) throw new Error('Ollama 未返回响应流')
    reader = res.body.getReader()
    request.signal.addEventListener('abort', stopReading, { once: true })
    const decoder = new TextDecoder()
    let buffer = ''
    let hasAnswer = false
    while (true) {
      request.signal.throwIfAborted()
      const { done, value } = await reader.read()
      clearTimeout(timer)
      timer = setTimeout(timeout, 45_000)
      // NDJSON 的分包边界可能位于多字节字符中间，最后一行也可能没有换行符。
      const lines = (buffer + decoder.decode(value, { stream: !done })).split('\n')
      buffer = done ? '' : lines.pop()!
      if (buffer.length > 1_048_576) throw new Error('Ollama 单条响应过长')
      for (const line of lines) {
        request.signal.throwIfAborted()
        if (!line.trim()) continue
        const frame = parseFrame(line)
        if (frame.content) {
          if (frame.content.trim()) hasAnswer = true
          yield frame.content
          request.signal.throwIfAborted()
        }
        if (frame.done) {
          if (!hasAnswer) throw new Error('Ollama 未生成回答')
          return
        }
      }
      if (done) throw new Error('Ollama 响应中断，未收到完成标记')
    }
  } catch (error) {
    request.signal.throwIfAborted()
    if (error instanceof TypeError) throw new Error('无法连接本机 Ollama，请检查服务和跨域设置')
    throw error
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
    request.abort()
    reader?.releaseLock()
  }
}
