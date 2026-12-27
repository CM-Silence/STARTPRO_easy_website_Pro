import React, { useEffect, useState } from 'react'
import { languagesApi, aiApi } from '@/utils/api'
import { X, Loader } from 'lucide-react'
import toast from 'react-hot-toast'

interface AiSyncModalProps {
  open: boolean
  onClose: () => void
  type: 'page' | 'doc' | 'news' | 'nav' | 'settings'
  ids?: (string | number)[]
  onDone?: () => void
  /** 系统设置模式：调用 /api/ai/sync-settings，忽略 ids */
  settingsMode?: boolean
}

/** AI 同步目标语言选择弹窗：列出已启用的非中文语言，确认后调用 /api/ai/sync（或 /api/ai/sync-settings）。 */
export default function AiSyncModal({ open, onClose, type, ids = [], onDone, settingsMode = false }: AiSyncModalProps) {
  const [langs, setLangs] = useState<{ code: string; display_name: string }[]>([])
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  const [failures, setFailures] = useState<{ id: string | number; reason: string }[]>([])

  useEffect(() => {
    if (!open) return
    setFailures([])
    setSelected('')
    languagesApi.getAll().then((res) => {
      const enabled = ((res.data || []) as any[])
        .filter((l) => l.is_enabled && l.code !== 'zh')
        .map((l) => ({ code: l.code, display_name: l.display_name }))
      setLangs(enabled)
      setSelected(enabled[0]?.code || '')
    }).catch(() => {})
  }, [open])

  if (!open) return null

  const confirm = async () => {
    if (!selected) return toast.error('请选择目标语言')
    const pending = failures.length ? failures.map(item => item.id) : settingsMode ? ['设置'] : ids
    if (!pending.length) return toast.error('未选择要同步的记录')
    const failed: typeof failures = []
    setBusy(true)
    setProgress({ done: 0, total: pending.length })
    try {
      for (let index = 0; index < pending.length; index++) {
        const id = pending[index]
        try {
          const response = settingsMode
            ? await aiApi.syncSettings({ targetLangs: [selected] })
            : await aiApi.sync({ type, ids: [id], targetLangs: [selected] })
          if (!response.success) throw new Error(response.message || '同步失败')
        } catch (error: any) {
          failed.push({ id, reason: error?.response?.data?.message || error?.message || '请求失败' })
        }
        setProgress({ done: index + 1, total: pending.length })
      }
      setFailures(failed)
      if (failed.length) return
      toast.success(settingsMode ? '设置 AI 转换完成' : 'AI 同步完成')
      onClose()
      onDone?.()
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const close = () => {
    if (busy) return
    onClose()
    if (failures.length) onDone?.()
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-theme-shadow/40 p-4" onClick={close}>
      <div className="bg-theme-surface w-full max-w-sm rounded-xl shadow-2xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-theme-text">AI 同步到语言</h3>
          <button onClick={close} className="text-theme-textMuted hover:text-theme-text"><X className="w-5 h-5" /></button>
        </div>
        <p className="text-sm text-theme-textSecondary">
          {settingsMode
            ? '将当前站点设置（站点名/描述/关键词/版权/页脚/快捷链接等）翻译并另存为该语言版本。'
            : `将所选 ${ids.length} 条记录翻译到以下语言（AI 生成的为独立内容，可之后手动修改）。`}
        </p>
        <div className="space-y-2">
          {langs.length === 0 ? (
            <p className="text-sm text-theme-textMuted">暂无启用的其他语言，请先在「语言管理」添加。</p>
          ) : (
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              disabled={busy || failures.length > 0}
              className="theme-input w-full"
            >
              {langs.map((l) => (
                <option key={l.code} value={l.code}>{l.display_name}</option>
              ))}
            </select>
          )}
        </div>
        {failures.length > 0 && (
          <div role="alert" className="max-h-40 overflow-auto text-sm text-theme-error">
            <p>{failures.length} 项同步失败</p>
            <ul>{failures.map(item => <li key={item.id}>{item.id} · {item.reason}</li>)}</ul>
          </div>
        )}
        {progress && (
          <div className="space-y-1">
            <div className="h-2 w-full rounded-full bg-theme-surfaceAlt overflow-hidden">
              <div className="h-full rounded-full bg-theme-accent transition-all" style={{ width: `${Math.round((progress.done / Math.max(progress.total, 1)) * 100)}%` }} />
            </div>
            <p className="text-xs text-theme-textSecondary">AI 同步中：{progress.done}/{progress.total}</p>
          </div>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <button onClick={close} className="px-4 py-2 rounded-lg border border-theme-divider text-theme-textSecondary hover:bg-theme-surfaceAlt transition">取消</button>
          <button onClick={confirm} disabled={busy} className="inline-flex items-center px-4 py-2 rounded-lg bg-semantic-cta-primary text-semantic-cta-text hover:shadow-md transition disabled:cursor-not-allowed disabled:bg-theme-surfaceAlt disabled:text-theme-textMuted">
            {busy ? <Loader className="w-4 h-4 mr-1 animate-spin" /> : null}
            {busy ? 'AI 同步中…' : failures.length ? '重试失败项' : '开始同步'}
          </button>
        </div>
      </div>
    </div>
  )
}