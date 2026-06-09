import { io, Socket } from 'socket.io-client'
import { useEffect, useRef, useCallback } from 'react'
import type {
  MachineryTelemetry,
  Machinery,
  Field,
  MaintenanceOrder,
  InventoryAlert,
  WebSocketMessage,
  Notification,
} from '../types'
import { useAppStore } from '../store'

export type WebSocketEvent =
  | 'machinery:telemetry'
  | 'machinery:status'
  | 'field:update'
  | 'notification'
  | 'maintenance:new'
  | 'order:overdue'
  | 'inventory:alert'
  | 'report:generated'
  | 'connect'
  | 'disconnect'
  | 'connect_error'
  | 'reconnect'
  | 'reconnect_attempt'
  | 'reconnect_error'
  | 'reconnect_failed'

type EventCallback<T = unknown> = (data: T) => void

interface EventListeners {
  [event: string]: Set<EventCallback>
}

interface SubscriptionState {
  machinery: Set<string>
  subscribeAllMachinery: boolean
  fields: Set<string>
}

class WebSocketService {
  private socket: Socket | null = null
  private listeners: EventListeners = {}
  private subscriptions: SubscriptionState = {
    machinery: new Set(),
    subscribeAllMachinery: false,
    fields: new Set(),
  }

  private heartbeatInterval: number | null = null
  private reconnectAttempts = 0
  private maxReconnectDelay = 30000
  private baseReconnectDelay = 1000
  private heartbeatTimeout = 30000
  private heartbeatIntervalTime = 25000

  private logger = {
    info: (...args: unknown[]) => {
      console.log('[WebSocket]', ...args)
    },
    error: (...args: unknown[]) => {
      console.error('[WebSocket]', ...args)
    },
    warn: (...args: unknown[]) => {
      console.warn('[WebSocket]', ...args)
    },
  }

  get isConnected(): boolean {
    return this.socket?.connected ?? false
  }

  connect(): void {
    if (this.socket?.connected) {
      this.logger.info('Already connected')
      return
    }

    const url = import.meta.env.VITE_WS_URL || 'ws://localhost:3001'

    this.logger.info(`Connecting to ${url}...`)

    this.socket = io(url, {
      transports: ['websocket', 'polling'],
      reconnection: false,
      timeout: 10000,
    })

    this.socket.on('connect', () => {
      this.logger.info('Connected successfully')
      this.reconnectAttempts = 0
      this.updateConnectionState(true)
      this.startHeartbeat()
      this.restoreSubscriptions()
    })

    this.socket.on('disconnect', (reason: string) => {
      this.logger.warn(`Disconnected: ${reason}`)
      this.updateConnectionState(false)
      this.stopHeartbeat()

      if (reason !== 'io client disconnect') {
        this.scheduleReconnect()
      }
    })

    this.socket.on('connect_error', (error: Error) => {
      this.logger.error('Connection error:', error.message)
      this.updateConnectionState(false)
      this.scheduleReconnect()
    })

    this.socket.on('machinery:telemetry', (data: WebSocketMessage<MachineryTelemetry>) => {
      this.emit('machinery:telemetry', data.data)
    })

    this.socket.on('machinery:status', (data: WebSocketMessage<Machinery>) => {
      this.emit('machinery:status', data.data)
    })

    this.socket.on('field:update', (data: WebSocketMessage<Field>) => {
      this.emit('field:update', data.data)
    })

    this.socket.on('notification', (data: WebSocketMessage<Omit<Notification, 'id' | 'timestamp' | 'read'>>) => {
      this.emit('notification', data.data)
      useAppStore.getState().addNotification(data.data)
    })

    this.socket.on('maintenance:new', (data: WebSocketMessage<MaintenanceOrder>) => {
      this.emit('maintenance:new', data.data)
      useAppStore.getState().addNotification({
        type: 'info',
        title: '新维保工单',
        message: `农机 ${data.data.machinery_name} 有新的维保工单`,
      })
    })

    this.socket.on('order:overdue', (data: WebSocketMessage<{ orderId: string; orderNo: string }>) => {
      this.emit('order:overdue', data.data)
      useAppStore.getState().addNotification({
        type: 'warning',
        title: '订单超时',
        message: `订单 ${data.data.orderNo} 已超时，请及时处理`,
      })
    })

    this.socket.on('inventory:alert', (data: WebSocketMessage<InventoryAlert>) => {
      this.emit('inventory:alert', data.data)
      useAppStore.getState().addNotification({
        type: data.data.level === 'critical' ? 'error' : 'warning',
        title: '库存预警',
        message: data.data.message || `物料 ${data.data.item_name} 库存不足`,
      })
    })

    this.socket.on('report:generated', (data: WebSocketMessage<{ reportId: string; reportName: string }>) => {
      this.emit('report:generated', data.data)
      useAppStore.getState().addNotification({
        type: 'success',
        title: '报告生成完成',
        message: `${data.data.reportName} 已生成`,
      })
    })

    this.socket.on('pong', () => {
      this.logger.info('Received pong')
    })
  }

  disconnect(): void {
    this.stopHeartbeat()

    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
    }

    this.updateConnectionState(false)
    this.logger.info('Disconnected manually')
  }

  reconnect(): void {
    this.logger.info('Manual reconnect initiated')
    this.reconnectAttempts = 0
    this.disconnect()
    this.connect()
  }

  on<T = unknown>(event: WebSocketEvent, callback: EventCallback<T>): () => void {
    if (!this.listeners[event]) {
      this.listeners[event] = new Set()
    }

    this.listeners[event].add(callback as EventCallback)

    return () => {
      this.off(event, callback)
    }
  }

  off<T = unknown>(event: WebSocketEvent, callback: EventCallback<T>): void {
    if (this.listeners[event]) {
      this.listeners[event].delete(callback as EventCallback)

      if (this.listeners[event].size === 0) {
        delete this.listeners[event]
      }
    }
  }

  once<T = unknown>(event: WebSocketEvent, callback: EventCallback<T>): void {
    const wrappedCallback = (data: T) => {
      callback(data)
      this.off(event, wrappedCallback)
    }

    this.on(event, wrappedCallback)
  }

  send(event: string, data: unknown): void {
    if (!this.socket?.connected) {
      this.logger.warn('Cannot send message: not connected')
      return
    }

    try {
      this.socket.emit(event, data)
      this.logger.info(`Sent message: ${event}`, data)
    } catch (error) {
      this.logger.error('Failed to send message:', error)
    }
  }

  subscribeMachinery(machineryId: string): void {
    if (this.subscriptions.machinery.has(machineryId)) {
      this.logger.info(`Already subscribed to machinery: ${machineryId}`)
      return
    }

    this.subscriptions.machinery.add(machineryId)
    this.send('machinery:subscribe', { machineryId })
    this.logger.info(`Subscribed to machinery: ${machineryId}`)
  }

  unsubscribeMachinery(machineryId: string): void {
    if (!this.subscriptions.machinery.has(machineryId)) {
      return
    }

    this.subscriptions.machinery.delete(machineryId)
    this.send('machinery:unsubscribe', { machineryId })
    this.logger.info(`Unsubscribed from machinery: ${machineryId}`)
  }

  subscribeAllMachinery(): void {
    this.subscriptions.subscribeAllMachinery = true
    this.send('machinery:subscribeAll', {})
    this.logger.info('Subscribed to all machinery')
  }

  unsubscribeAllMachinery(): void {
    this.subscriptions.subscribeAllMachinery = false
    this.subscriptions.machinery.clear()
    this.send('machinery:unsubscribeAll', {})
    this.logger.info('Unsubscribed from all machinery')
  }

  onMachineryTelemetry(callback: EventCallback<MachineryTelemetry>): () => void {
    return this.on('machinery:telemetry', callback)
  }

  onMachineryStatus(callback: EventCallback<Machinery>): () => void {
    return this.on('machinery:status', callback)
  }

  subscribeField(fieldId: string): void {
    if (this.subscriptions.fields.has(fieldId)) {
      this.logger.info(`Already subscribed to field: ${fieldId}`)
      return
    }

    this.subscriptions.fields.add(fieldId)
    this.send('field:subscribe', { fieldId })
    this.logger.info(`Subscribed to field: ${fieldId}`)
  }

  unsubscribeField(fieldId: string): void {
    if (!this.subscriptions.fields.has(fieldId)) {
      return
    }

    this.subscriptions.fields.delete(fieldId)
    this.send('field:unsubscribe', { fieldId })
    this.logger.info(`Unsubscribed from field: ${fieldId}`)
  }

  onNotification(callback: EventCallback<Omit<Notification, 'id' | 'timestamp' | 'read'>>): () => void {
    return this.on('notification', callback)
  }

  onNewMaintenanceOrder(callback: EventCallback<MaintenanceOrder>): () => void {
    return this.on('maintenance:new', callback)
  }

  onOrderOverdue(callback: EventCallback<{ orderId: string; orderNo: string }>): () => void {
    return this.on('order:overdue', callback)
  }

  onInventoryAlert(callback: EventCallback<InventoryAlert>): () => void {
    return this.on('inventory:alert', callback)
  }

  private emit(event: string, data: unknown): void {
    if (this.listeners[event]) {
      this.listeners[event].forEach((callback) => {
        try {
          callback(data)
        } catch (error) {
          this.logger.error(`Error in event listener for ${event}:`, error)
        }
      })
    }
  }

  private updateConnectionState(connected: boolean): void {
    useAppStore.getState().setWebsocketConnected(connected)
    this.emit(connected ? 'connect' : 'disconnect', connected)
  }

  private startHeartbeat(): void {
    this.stopHeartbeat()

    this.heartbeatInterval = window.setInterval(() => {
      if (this.socket?.connected) {
        this.socket.emit('ping', { timestamp: Date.now() })
        this.logger.info('Sent ping')

        const timeout = setTimeout(() => {
          if (this.socket?.connected) {
            this.logger.warn('Heartbeat timeout, disconnecting')
            this.socket.disconnect()
          }
        }, this.heartbeatTimeout)

        this.socket.once('pong', () => {
          clearTimeout(timeout)
        })
      }
    }, this.heartbeatIntervalTime)
  }

  private stopHeartbeat(): void {
    if (this.heartbeatInterval !== null) {
      clearInterval(this.heartbeatInterval)
      this.heartbeatInterval = null
    }
  }

  private scheduleReconnect(): void {
    if (this.socket?.connected) {
      return
    }

    const delay = this.calculateReconnectDelay()
    this.reconnectAttempts++

    this.logger.info(
      `Scheduling reconnect attempt ${this.reconnectAttempts} in ${delay}ms`
    )

    setTimeout(() => {
      if (!this.socket?.connected) {
        this.connect()
      }
    }, delay)
  }

  private calculateReconnectDelay(): number {
    const delay =
      this.baseReconnectDelay * Math.pow(2, this.reconnectAttempts)

    return Math.min(delay, this.maxReconnectDelay)
  }

  private restoreSubscriptions(): void {
    this.logger.info('Restoring subscriptions...')

    if (this.subscriptions.subscribeAllMachinery) {
      this.send('machinery:subscribeAll', {})
    }

    this.subscriptions.machinery.forEach((machineryId) => {
      this.send('machinery:subscribe', { machineryId })
    })

    this.subscriptions.fields.forEach((fieldId) => {
      this.send('field:subscribe', { fieldId })
    })

    this.logger.info('Subscriptions restored')
  }
}

export const websocketService = new WebSocketService()

export function useWebSocket() {
  const isConnected = useAppStore((state) => state.websocketConnected)

  const onRef = useRef<typeof websocketService.on>(websocketService.on.bind(websocketService))
  const offRef = useRef<typeof websocketService.off>(websocketService.off.bind(websocketService))
  const onceRef = useRef<typeof websocketService.once>(websocketService.once.bind(websocketService))

  const connect = useCallback(() => websocketService.connect(), [])
  const disconnect = useCallback(() => websocketService.disconnect(), [])
  const reconnect = useCallback(() => websocketService.reconnect(), [])
  const send = useCallback((event: string, data: unknown) => websocketService.send(event, data), [])

  const subscribeMachinery = useCallback(
    (machineryId: string) => websocketService.subscribeMachinery(machineryId),
    []
  )
  const unsubscribeMachinery = useCallback(
    (machineryId: string) => websocketService.unsubscribeMachinery(machineryId),
    []
  )
  const subscribeAllMachinery = useCallback(
    () => websocketService.subscribeAllMachinery(),
    []
  )
  const unsubscribeAllMachinery = useCallback(
    () => websocketService.unsubscribeAllMachinery(),
    []
  )

  const subscribeField = useCallback(
    (fieldId: string) => websocketService.subscribeField(fieldId),
    []
  )
  const unsubscribeField = useCallback(
    (fieldId: string) => websocketService.unsubscribeField(fieldId),
    []
  )

  const onMachineryTelemetry = useCallback(
    (callback: (data: MachineryTelemetry) => void) => {
      const cleanup = websocketService.onMachineryTelemetry(callback)
      return cleanup
    },
    []
  )

  const onMachineryStatus = useCallback(
    (callback: (data: Machinery) => void) => {
      const cleanup = websocketService.onMachineryStatus(callback)
      return cleanup
    },
    []
  )

  const onNotification = useCallback(
    (callback: (data: Omit<Notification, 'id' | 'timestamp' | 'read'>) => void) => {
      const cleanup = websocketService.onNotification(callback)
      return cleanup
    },
    []
  )

  const onNewMaintenanceOrder = useCallback(
    (callback: (data: MaintenanceOrder) => void) => {
      const cleanup = websocketService.onNewMaintenanceOrder(callback)
      return cleanup
    },
    []
  )

  const onOrderOverdue = useCallback(
    (callback: (data: { orderId: string; orderNo: string }) => void) => {
      const cleanup = websocketService.onOrderOverdue(callback)
      return cleanup
    },
    []
  )

  const onInventoryAlert = useCallback(
    (callback: (data: InventoryAlert) => void) => {
      const cleanup = websocketService.onInventoryAlert(callback)
      return cleanup
    },
    []
  )

  return {
    isConnected,
    connect,
    disconnect,
    reconnect,
    send,
    on: onRef.current,
    off: offRef.current,
    once: onceRef.current,
    subscribeMachinery,
    unsubscribeMachinery,
    subscribeAllMachinery,
    unsubscribeAllMachinery,
    subscribeField,
    unsubscribeField,
    onMachineryTelemetry,
    onMachineryStatus,
    onNotification,
    onNewMaintenanceOrder,
    onOrderOverdue,
    onInventoryAlert,
  }
}

export function useWebSocketEvent<T = unknown>(
  event: WebSocketEvent,
  callback: EventCallback<T>
): void {
  useEffect(() => {
    const cleanup = websocketService.on<T>(event, callback)
    return cleanup
  }, [event, callback])
}

export function useMachineryTelemetryEvent(
  callback: EventCallback<MachineryTelemetry>
): void {
  useEffect(() => {
    const cleanup = websocketService.onMachineryTelemetry(callback)
    return cleanup
  }, [callback])
}

export function useMachineryStatusEvent(
  callback: EventCallback<Machinery>
): void {
  useEffect(() => {
    const cleanup = websocketService.onMachineryStatus(callback)
    return cleanup
  }, [callback])
}

export function useFieldUpdateEvent(
  callback: EventCallback<Field>
): void {
  useEffect(() => {
    const cleanup = websocketService.on<Field>('field:update', callback)
    return cleanup
  }, [callback])
}
