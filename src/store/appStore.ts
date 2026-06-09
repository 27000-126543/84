import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { TabItem, Notification, Theme } from '../types'

// 应用状态类型定义
export interface AppState {
  sidebarCollapsed: boolean
  theme: Theme
  currentPageTitle: string
  activeTab: string | null
  openTabs: TabItem[]
  notifications: Notification[]
  websocketConnected: boolean
}

// 应用方法类型定义
export interface AppActions {
  toggleSidebar: () => void
  setTheme: (theme: Theme) => void
  setCurrentPageTitle: (title: string) => void
  addTab: (tab: TabItem) => void
  removeTab: (tabId: string) => void
  setActiveTab: (tabId: string) => void
  addNotification: (notification: Omit<Notification, 'id' | 'timestamp' | 'read'>) => void
  removeNotification: (id: string) => void
  clearNotifications: () => void
  setWebsocketConnected: (connected: boolean) => void
  markNotificationAsRead: (id: string) => void
  markAllNotificationsAsRead: () => void
}

// 应用 Store 类型
export type AppStore = AppState & AppActions

// 初始状态
const initialState: AppState = {
  sidebarCollapsed: false,
  theme: 'light',
  currentPageTitle: '',
  activeTab: null,
  openTabs: [],
  notifications: [],
  websocketConnected: false,
}

/**
 * 应用状态管理 Store
 * 用于管理全局 UI 状态，包括侧边栏、主题、标签页、通知、WebSocket 连接状态等
 * 使用 persist 中间件持久化主题和侧边栏状态
 */
export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      /**
       * 切换侧边栏展开/折叠状态
       */
      toggleSidebar: () => {
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed }))
      },

      /**
       * 设置主题
       * @param theme 主题名称 'dark' | 'light'
       */
      setTheme: (theme: Theme) => {
        set({ theme })
        document.documentElement.classList.remove('light', 'dark')
        document.documentElement.classList.add(theme)
      },

      /**
       * 设置当前页面标题
       * @param title 页面标题
       */
      setCurrentPageTitle: (title: string) => {
        set({ currentPageTitle: title })
      },

      /**
       * 添加标签页
       * 如果标签页已存在则激活该标签页，不存在则添加并激活
       * @param tab 标签页信息 { id, title, path, closable }
       */
      addTab: (tab: TabItem) => {
        const { openTabs } = get()
        const existingTab = openTabs.find((t) => t.id === tab.id)

        if (!existingTab) {
          set({
            openTabs: [...openTabs, tab],
            activeTab: tab.id,
          })
        } else {
          set({ activeTab: tab.id })
        }
      },

      /**
       * 移除标签页
       * 如果移除的是当前激活的标签页，自动激活相邻的标签页
       * @param tabId 标签页ID
       */
      removeTab: (tabId: string) => {
        const { openTabs, activeTab } = get()
        const tabIndex = openTabs.findIndex((t) => t.id === tabId)

        if (tabIndex === -1) return

        const newOpenTabs = openTabs.filter((t) => t.id !== tabId)
        let newActiveTab = activeTab

        // 如果移除的是当前激活的标签页
        if (activeTab === tabId) {
          if (newOpenTabs.length > 0) {
            // 激活前一个标签页，如果没有则激活后一个
            const newIndex = tabIndex > 0 ? tabIndex - 1 : 0
            newActiveTab = newOpenTabs[Math.min(newIndex, newOpenTabs.length - 1)].id
          } else {
            newActiveTab = null
          }
        }

        set({
          openTabs: newOpenTabs,
          activeTab: newActiveTab,
        })
      },

      /**
       * 设置当前激活的标签页
       * @param tabId 标签页ID
       */
      setActiveTab: (tabId: string) => {
        set({ activeTab: tabId })
      },

      /**
       * 添加通知消息
       * 自动生成 ID 和时间戳
       * @param notification 通知信息 { type, title, message }
       */
      addNotification: (notification: Omit<Notification, 'id' | 'timestamp' | 'read'>) => {
        const { notifications } = get()
        const newNotification: Notification = {
          ...notification,
          id: `notification_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          timestamp: Date.now(),
          read: false,
        }
        set({
          notifications: [newNotification, ...notifications],
        })
      },

      /**
       * 移除指定的通知消息
       * @param id 通知ID
       */
      removeNotification: (id: string) => {
        const { notifications } = get()
        set({
          notifications: notifications.filter((n) => n.id !== id),
        })
      },

      /**
       * 清除所有通知消息
       */
      clearNotifications: () => {
        set({ notifications: [] })
      },

      /**
       * 设置 WebSocket 连接状态
       * @param connected 是否已连接
       */
      setWebsocketConnected: (connected: boolean) => {
        set({ websocketConnected: connected })
      },

      /**
       * 标记单个通知为已读
       * @param id 通知ID
       */
      markNotificationAsRead: (id: string) => {
        const { notifications } = get()
        set({
          notifications: notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
        })
      },

      /**
       * 标记所有通知为已读
       */
      markAllNotificationsAsRead: () => {
        const { notifications } = get()
        set({
          notifications: notifications.map((n) => ({ ...n, read: true })),
        })
      },
    }),
    {
      name: 'app-storage',
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        theme: state.theme,
      }),
    }
  )
)
