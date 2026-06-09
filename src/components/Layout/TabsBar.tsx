import React, { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { X, Home } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAppStore } from '../../store'
import type { TabItem } from '../../types'

interface ContextMenuState {
  visible: boolean
  x: number
  y: number
  tabId: string | null
}

const TabsBar: React.FC = () => {
  const navigate = useNavigate()
  const { openTabs, activeTab, setActiveTab, removeTab, addTab } = useAppStore()
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    tabId: null
  })
  const tabsContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = () => {
      if (contextMenu.visible) {
        setContextMenu(prev => ({ ...prev, visible: false, tabId: null }))
      }
    }
    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [contextMenu.visible])

  useEffect(() => {
    if (tabsContainerRef.current && activeTab) {
      const activeTabElement = document.querySelector(`[data-tab-id="${activeTab}"]`)
      if (activeTabElement) {
        activeTabElement.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'nearest'
        })
      }
    }
  }, [activeTab])

  const handleTabClick = (tab: TabItem) => {
    if (tab.id !== activeTab) {
      setActiveTab(tab.id)
      navigate(tab.path)
    }
  }

  const handleTabClose = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation()
    const tab = openTabs.find(t => t.id === tabId)
    if (!tab?.closable) return

    const currentIndex = openTabs.findIndex(t => t.id === tabId)
    removeTab(tabId)

    const newTabs = openTabs.filter(t => t.id !== tabId)
    if (newTabs.length > 0) {
      const newIndex = currentIndex > 0 ? currentIndex - 1 : 0
      const nextTab = newTabs[Math.min(newIndex, newTabs.length - 1)]
      navigate(nextTab.path)
    }
  }

  const handleContextMenu = (e: React.MouseEvent, tabId: string) => {
    e.preventDefault()
    const tab = openTabs.find(t => t.id === tabId)
    if (!tab) return

    setContextMenu({
      visible: true,
      x: e.clientX,
      y: e.clientY,
      tabId
    })
  }

  const handleCloseOthers = () => {
    if (!contextMenu.tabId) return
    const tabsToRemove = openTabs.filter(
      t => t.id !== contextMenu.tabId && t.closable
    )
    tabsToRemove.forEach(t => removeTab(t.id))
    setContextMenu(prev => ({ ...prev, visible: false, tabId: null }))
  }

  const handleCloseAll = () => {
    const tabsToRemove = openTabs.filter(t => t.closable)
    tabsToRemove.forEach(t => removeTab(t.id))
    const homeTab = openTabs.find(t => !t.closable)
    if (homeTab) {
      setActiveTab(homeTab.id)
      navigate(homeTab.path)
    }
    setContextMenu(prev => ({ ...prev, visible: false, tabId: null }))
  }

  const handleCloseRight = () => {
    if (!contextMenu.tabId) return
    const currentIndex = openTabs.findIndex(t => t.id === contextMenu.tabId)
    const tabsToRemove = openTabs.filter(
      (t, i) => i > currentIndex && t.closable
    )
    tabsToRemove.forEach(t => removeTab(t.id))
    setContextMenu(prev => ({ ...prev, visible: false, tabId: null }))
  }

  const handleGoHome = () => {
    const homeTab = openTabs.find(t => t.id === '/')
    if (homeTab) {
      setActiveTab(homeTab.id)
      navigate(homeTab.path)
    } else {
      addTab({
        id: '/',
        title: '首页',
        path: '/',
        closable: false
      })
      navigate('/')
    }
  }

  return (
    <div className="relative h-10 border-b border-dark-700 bg-dark-800/50">
      <div className="absolute left-0 top-0 bottom-0 w-10 flex items-center justify-center border-r border-dark-700 bg-dark-800/80 z-10">
        <button
          onClick={handleGoHome}
          className="p-1.5 rounded text-dark-400 hover:text-primary-400 hover:bg-dark-700 transition-colors"
          title="首页"
        >
          <Home className="w-4 h-4" />
        </button>
      </div>

      <div
        ref={tabsContainerRef}
        className="flex items-center h-full overflow-x-auto scrollbar-thin pl-10 pr-2"
        style={{ scrollbarWidth: 'thin' }}
      >
        {openTabs.map(tab => (
          <div
            key={tab.id}
            data-tab-id={tab.id}
            onContextMenu={e => handleContextMenu(e, tab.id)}
            onClick={() => handleTabClick(tab)}
            className={cn(
              'tab-item flex items-center gap-2 h-full px-4 border-b-2 select-none min-w-max',
              activeTab === tab.id && 'active',
              'group'
            )}
          >
            <span className="text-sm">{tab.title}</span>
            {tab.closable && (
              <button
                onClick={e => handleTabClose(e, tab.id)}
                className={cn(
                  'p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity',
                  'text-dark-400 hover:text-danger-400 hover:bg-danger-500/20'
                )}
                title="关闭"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      {contextMenu.visible && (
        <div
          className="fixed glass-card border border-dark-700 rounded-lg shadow-xl py-1 z-50 min-w-[120px]"
          style={{
            left: contextMenu.x,
            top: contextMenu.y
          }}
          onClick={e => e.stopPropagation()}
        >
          {openTabs.find(t => t.id === contextMenu.tabId)?.closable && (
            <>
              <button
                onClick={handleCloseOthers}
                className="w-full px-4 py-2 text-left text-sm text-dark-200 hover:bg-dark-700 transition-colors"
              >
                关闭其他
              </button>
              <button
                onClick={handleCloseRight}
                className="w-full px-4 py-2 text-left text-sm text-dark-200 hover:bg-dark-700 transition-colors"
              >
                关闭右侧
              </button>
            </>
          )}
          <button
            onClick={handleCloseAll}
            className="w-full px-4 py-2 text-left text-sm text-danger-400 hover:bg-danger-500/20 transition-colors"
          >
            关闭所有
          </button>
        </div>
      )}
    </div>
  )
}

export default TabsBar
