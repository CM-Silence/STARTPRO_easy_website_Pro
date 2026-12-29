import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, Search } from 'lucide-react'
import { useLocale } from '@/i18n/LocaleProvider'
import { useTranslation } from 'react-i18next'
import type { DocNode } from '@/types'
import { useHydrated } from '@/hooks/useHydrated'

interface DocsSidebarProps {
  nodes: DocNode[]
  activeSlug: string
  expanded: Set<string>
  onToggle: (slug: string) => void
}

export const DocsSidebar: React.FC<DocsSidebarProps> = ({ nodes, activeSlug, expanded, onToggle }) => {
  const { localize } = useLocale()
  const interactive = useHydrated()
  const { t } = useTranslation('common')
  const [search, setSearch] = useState('')

  const emitNavigate = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('docs-sidebar-navigate'))
    }
  }

  const filteredNodes = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    if (!keyword) return nodes

    const matchText = (text?: string | null) => (text || '').toLowerCase().includes(keyword)

    return nodes
      .map((node) => {
        const children = (node.children || []).filter((c) => c.type !== 'folder')
        const matchedChildren = children.filter((child) => matchText(child.title) || matchText(child.slug))
        const matchesSelf = matchText(node.title) || matchText(node.slug)
        if (matchesSelf || matchedChildren.length) {
          return {
            ...node,
            children: matchedChildren
          }
        }
        return null
      })
      .filter(Boolean) as DocNode[]
  }, [nodes, search])

  const renderTree = (items: DocNode[]) => (
    <ul className="doc-tree">
      {items.map(node => {
        const children = (node.children || []).filter(child => !interactive || child.type !== 'folder')
        const isFolder = node.type === 'folder'
        const isOpen = isFolder && (!interactive || Boolean(search.trim()) || expanded.has(node.slug))
        const firstDoc = children.find(child => child.slug.endsWith('/index')) || children[0]
        const target = isFolder ? (interactive ? firstDoc : undefined) : node

        return (
          <li key={node.id}>
            <div className={`doc-tree__row ${isOpen ? 'is-open' : ''}`}>
              {target ? (
                <Link
                  href={localize(`/docs/${target.slug}`)}
                  className="doc-tree__item"
                  aria-current={node.slug === activeSlug ? 'page' : undefined}
                  onClick={emitNavigate}
                  title={node.title}
                >
                  {node.title}
                </Link>
              ) : <span className="doc-tree__item">{node.title}</span>}
              {interactive && isFolder && children.length > 0 && (
                <button
                  type="button"
                  aria-label={t('nav.expandSubmenu', { label: node.title })}
                  aria-expanded={isOpen}
                  onClick={() => onToggle(node.slug)}
                  disabled={Boolean(search.trim())}
                >
                  <ChevronDown size={16} aria-hidden />
                </button>
              )}
            </div>
            {isOpen && children.length > 0 && renderTree(children)}
          </li>
        )
      })}
    </ul>
  )

  return (
    <div className="doc-sidebar">
      {interactive && <form
        className="doc-sidebar-search"
        onSubmit={(e) => {
          e.preventDefault()
        }}
      >
        <div className="doc-sidebar-search__wrap">
          <Search className="doc-sidebar-search__icon" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t('docs.search')}
            placeholder={t('docs.search')}
            className="doc-sidebar-search__input"
          />
        </div>
      </form>}
      <div className="doc-sidebar__results">
        {filteredNodes.length ? renderTree(filteredNodes) : (
          <div role="status" className="text-sm text-theme-textSecondary px-2">{t('docs.noResults')}</div>
        )}
      </div>
    </div>
  )
}
