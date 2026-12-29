import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}
const client = () => true
const server = () => false

// 首份 HTML 使用原生链接和可阅读的正文。React 接管后再显示需要事件处理的控件。
export function useHydrated() {
  return useSyncExternalStore(subscribe, client, server)
}
