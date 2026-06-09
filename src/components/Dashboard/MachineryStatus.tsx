import { useState, useEffect } from 'react';
import { Tractor, Activity, Thermometer, Fuel, Gauge, MapPin, Settings } from 'lucide-react';
import { getRealtimeTelemetry } from '../../services/api';
import { useMachineryTelemetryEvent } from '../../services/websocket';
import type { Machinery, MachineryTelemetry } from '../../types';
import StatusBadge from '../StatusBadge';

interface MachineryStatusProps {
  className?: string;
  maxItems?: number;
}

interface MachineryWithTelemetry extends Machinery {
  telemetry?: MachineryTelemetry;
}

export default function MachineryStatus({ className = '', maxItems = 4 }: MachineryStatusProps) {
  const [machineryList, setMachineryList] = useState<MachineryWithTelemetry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const response = await getRealtimeTelemetry();
      if (response.success && response.data) {
        setMachineryList(response.data.slice(0, maxItems));
      }
    } catch (error) {
      console.error('获取农机实时数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [maxItems]);

  useMachineryTelemetryEvent((telemetry) => {
    setMachineryList(prev => prev.map(m => 
      m.id === telemetry.machinery_id 
        ? { ...m, telemetry, updated_at: new Date().toISOString() }
        : m
    ));
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'running': return 'success';
      case 'idle': return 'warning';
      case 'maintenance': return 'danger';
      case 'offline': return 'info';
      default: return 'info';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'running': return '运行中';
      case 'idle': return '待机';
      case 'maintenance': return '维保中';
      case 'offline': return '离线';
      default: return status;
    }
  };

  if (loading && machineryList.length === 0) {
    return (
      <div className={`glass-card p-6 ${className}`}>
        <div className="animate-pulse space-y-4">
          <div className="h-6 w-32 bg-dark-700 rounded"></div>
          {[...Array(maxItems)].map((_, i) => (
            <div key={i} className="h-24 bg-dark-700 rounded"></div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`glass-card p-6 ${className}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-dark-100 flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary-400" />
          农机实时状态
        </h3>
        <button
          onClick={() => window.location.href = '/machinery/monitor'}
          className="p-1.5 rounded-lg hover:bg-dark-700 transition-colors"
          title="查看全部"
        >
          <Settings className="w-4 h-4 text-dark-400 hover:text-primary-400 transition-colors" />
        </button>
      </div>

      <div className="space-y-3">
        {machineryList.map((machinery) => (
          <div
            key={machinery.id}
            className="bg-dark-800/50 rounded-lg p-4 hover:bg-dark-700/50 transition-all cursor-pointer"
            onClick={() => window.location.href = `/machinery/${machinery.id}`}
          >
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${
                  machinery.status === 'running' ? 'bg-primary-500/20' :
                  machinery.status === 'idle' ? 'bg-warning-500/20' :
                  machinery.status === 'maintenance' ? 'bg-danger-500/20' : 'bg-dark-600'
                }`}>
                  <Tractor className={`w-5 h-5 ${
                    machinery.status === 'running' ? 'text-primary-400 animate-pulse' :
                    machinery.status === 'idle' ? 'text-warning-400' :
                    machinery.status === 'maintenance' ? 'text-danger-400' : 'text-dark-400'
                  }`} />
                </div>
                <div>
                  <h4 className="font-medium text-dark-100">{machinery.name}</h4>
                  <p className="text-xs text-dark-400">{machinery.code} · {machinery.type}</p>
                </div>
              </div>
              <StatusBadge type={getStatusColor(machinery.status)} size="sm" text={getStatusText(machinery.status)} />
            </div>

            {machinery.telemetry && (
              <div className="grid grid-cols-4 gap-2 pt-3 border-t border-dark-700">
                <div className="text-center">
                  <Thermometer className="w-4 h-4 text-danger-400 mx-auto mb-1" />
                  <p className="text-sm font-medium text-dark-100">
                    {machinery.telemetry.engine_temp?.toFixed(0) || '--'}°C
                  </p>
                  <p className="text-xs text-dark-500">水温</p>
                </div>
                <div className="text-center">
                  <Fuel className="w-4 h-4 text-warning-400 mx-auto mb-1" />
                  <p className="text-sm font-medium text-dark-100">
                    {machinery.telemetry.fuel_level?.toFixed(0) || '--'}%
                  </p>
                  <p className="text-xs text-dark-500">油量</p>
                </div>
                <div className="text-center">
                  <Gauge className="w-4 h-4 text-cyan-400 mx-auto mb-1" />
                  <p className="text-sm font-medium text-dark-100">
                    {machinery.telemetry.rpm?.toFixed(0) || '--'}
                  </p>
                  <p className="text-xs text-dark-500">转速</p>
                </div>
                <div className="text-center">
                  <Activity className="w-4 h-4 text-primary-400 mx-auto mb-1" />
                  <p className="text-sm font-medium text-dark-100">
                    {machinery.telemetry.speed?.toFixed(1) || '--'}
                  </p>
                  <p className="text-xs text-dark-500">速度</p>
                </div>
              </div>
            )}

            {!machinery.telemetry && (
              <div className="flex items-center gap-2 text-sm text-dark-400 pt-3 border-t border-dark-700">
                <MapPin className="w-4 h-4" />
                <span>位置: {machinery.current_lat?.toFixed(4) || '--'}, {machinery.current_lng?.toFixed(4) || '--'}</span>
              </div>
            )}

            <div className="mt-3 pt-3 border-t border-dark-700 flex items-center justify-between text-xs text-dark-400">
              <span>运行时长: {machinery.running_hours.toFixed(1)} 小时</span>
              <span>下次维保: {machinery.next_maintenance_hours ? `${machinery.next_maintenance_hours.toFixed(0)} 小时` : '--'}</span>
            </div>
          </div>
        ))}
      </div>

      {machineryList.length === 0 && (
        <div className="text-center py-8 text-dark-400">
          <Tractor className="w-12 h-12 mx-auto mb-2 opacity-50" />
          <p>暂无农机数据</p>
        </div>
      )}
    </div>
  );
}
