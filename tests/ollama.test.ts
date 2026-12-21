import { afterEach, expect, it, vi } from 'vitest'
import { ollamaStream } from '../src/ollama'

const input = { question: '哪一年的收入更高？', context: '[1] NFLX 2025\n[2] NFLX 2024' }
const frame = (content: string, done = false) => JSON.stringify({ message: { content }, done })
const encode = (text: string) => new TextEncoder().encode(text)

function mockResponse(response: Response) {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response)
  vi.stubGlobal('fetch', fetch)
  return fetch
}

async function collect(model?: string) {
  const parts = []
  for await (const part of ollamaStream({ ...input, model, signal: new AbortController().signal })) {
    parts.push(part)
  }
  return parts
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('按 UTF-8 解码拆包，合并同包多行，忽略空行与思考字段，处理无换行的末条消息', async () => {
  const hidden = JSON.stringify({ message: { thinking: 'hidden' }, done: false })
  const bytes = encode(`${hidden}\r\n\n${frame('更高')}\n${frame('[1]')}\n${frame('[2]', true)}`)
  const split = bytes.findIndex((byte) => byte >= 0x80) + 1
  const fetch = mockResponse(
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(bytes.slice(0, split))
          controller.enqueue(bytes.slice(split))
          controller.close()
        },
      }),
    ),
  )
  await expect(collect()).resolves.toEqual(['更高', '[1]', '[2]'])
  const [url, init] = fetch.mock.calls[0]
  expect(url).toBe('http://127.0.0.1:11434/api/chat')
  expect(init).toMatchObject({ method: 'POST', redirect: 'error', credentials: 'omit' })
  expect(JSON.parse(String(init?.body))).toMatchObject({
    model: 'qwen3:4b',
    stream: true,
    think: false,
    messages: [
      { role: 'system', content: expect.stringContaining(input.context) },
      { role: 'user', content: input.question },
    ],
  })
})

it('支持自选模型，收到 done 后立即收尾，无需等待网络断开', async () => {
  const cancel = vi.fn()
  const fetch = mockResponse(
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(encode(`${frame('完成', true)}\n`))
        },
        cancel,
      }),
    ),
  )
  await expect(collect('local:latest')).resolves.toEqual(['完成'])
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body)).model).toBe('local:latest')
  expect(cancel).toHaveBeenCalledOnce()
})

it.each([
  [new Response('private', { status: 404 }), 'HTTP 404'],
  [new Response(null), '未返回响应流'],
  [new Response(frame('部分回答')), '未收到完成标记'],
  [new Response(`${frame('部分回答')}\n{"error":"private"}\n`), '生成失败'],
  [new Response('{"message":'), '无效的 JSON'],
  [new Response('{"message":{"content":42}}'), '响应格式异常'],
  [new Response(frame('', true)), '未生成回答'],
] as const)('响应异常时抛出可展示的错误 %s → %s', async (response, message) => {
  mockResponse(response)
  await expect(collect()).rejects.toThrow(message)
})

it('开始前已取消时不请求模型', async () => {
  const fetch = mockResponse(new Response())
  const chat = ollamaStream({ ...input, signal: AbortSignal.abort() })
  await expect(chat.next()).rejects.toMatchObject({ name: 'AbortError' })
  expect(fetch).not.toHaveBeenCalled()
})

it('用户停止后丢弃同一个数据包中尚未展示的文字，并清理超时定时器', async () => {
  vi.useFakeTimers()
  const controller = new AbortController()
  const fetch = mockResponse(new Response(`${frame('已经显示')}\n${frame('待显示', true)}\n`))
  const chat = ollamaStream({ ...input, signal: controller.signal })
  await expect(chat.next()).resolves.toMatchObject({ value: '已经显示' })
  controller.abort()
  await expect(chat.next()).rejects.toMatchObject({ name: 'AbortError' })
  expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
})

it('冷启动超时后主动取消连接，区分用户停止与服务超时', async () => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }),
    ),
  )
  const pending = expect(collect()).rejects.toMatchObject({ name: 'TimeoutError' })
  await vi.advanceTimersByTimeAsync(90_000)
  await pending
  expect(vi.getTimerCount()).toBe(0)
})

it('接收首条消息后若流停滞则中断读取，并释放锁', async () => {
  vi.useFakeTimers()
  const cancel = vi.fn()
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encode(`${frame('第一句')}\n`))
    },
    cancel,
  })
  mockResponse(new Response(body))
  const chat = ollamaStream({ ...input, signal: new AbortController().signal })
  await expect(chat.next()).resolves.toMatchObject({ value: '第一句' })
  const pending = expect(chat.next()).rejects.toMatchObject({ name: 'TimeoutError' })
  await vi.advanceTimersByTimeAsync(45_000)
  await pending
  expect(cancel).toHaveBeenCalledOnce()
  expect(body.locked).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
})
