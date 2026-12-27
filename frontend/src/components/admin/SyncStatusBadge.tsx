import React from 'react'

interface SyncStatus {
  missing: string[]
  synced: boolean
}

export default function SyncStatusBadge({ syncStatus }: { syncStatus?: SyncStatus }) {
  const synced = syncStatus?.synced === true
  const missing = syncStatus?.missing || []
  const tooltip = synced
    ? '已同步到所有语言'
    : missing.length
      ? `未同步到：${missing.join(', ')}`
      : '未同步'
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${
        synced ? 'bg-theme-surfaceAlt text-theme-success' : 'bg-theme-surfaceAlt text-theme-warning'
      }`}
      title={tooltip}
    >
      {synced ? '已同步' : '未同步'}
    </span>
  )
}