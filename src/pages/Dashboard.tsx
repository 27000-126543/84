import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import MainLayout from '../components/Layout/MainLayout';
import KpiCards from '../components/Dashboard/KpiCards';
import FarmMap from '../components/Dashboard/FarmMap';
import AlertPanel from '../components/Dashboard/AlertPanel';
import WeatherForecast from '../components/Dashboard/WeatherForecast';
import MachineryStatus from '../components/Dashboard/MachineryStatus';
import { useAppStore } from '../store';
import type { Field, Machinery } from '../types';

export default function Dashboard() {
  const navigate = useNavigate();
  const setCurrentPageTitle = useAppStore((state) => state.setCurrentPageTitle);

  useEffect(() => {
    setCurrentPageTitle('驾驶舱');
  }, [setCurrentPageTitle]);

  const handleFieldClick = (field: Field) => {
    navigate(`/fields/${field.id}`);
  };

  const handleMachineryClick = (machinery: Machinery) => {
    navigate(`/machinery/${machinery.id}`);
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        <KpiCards refreshInterval={60} />

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2">
            <FarmMap
              className="h-[500px]"
              showHeatmap={true}
              onFieldClick={handleFieldClick}
              onMachineryClick={handleMachineryClick}
            />
          </div>
          <div className="space-y-6">
            <WeatherForecast />
            <MachineryStatus maxItems={3} />
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <AlertPanel maxItems={10} />
          <div className="space-y-6">
            <div className="glass-card p-6">
              <h3 className="text-lg font-semibold text-dark-100 mb-4">快捷操作</h3>
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => navigate('/irrigation/plans')}
                  className="flex flex-col items-center gap-3 p-4 bg-dark-800/50 rounded-xl hover:bg-dark-700/50 transition-all group"
                >
                  <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center group-hover:bg-primary-500/30 transition-colors">
                    <svg className="w-6 h-6 text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                    </svg>
                  </div>
                  <span className="text-sm font-medium text-dark-200">生成灌溉方案</span>
                </button>
                <button
                  onClick={() => navigate('/picking/plans')}
                  className="flex flex-col items-center gap-3 p-4 bg-dark-800/50 rounded-xl hover:bg-dark-700/50 transition-all group"
                >
                  <div className="w-12 h-12 rounded-xl bg-cyan-500/20 flex items-center justify-center group-hover:bg-cyan-500/30 transition-colors">
                    <svg className="w-6 h-6 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                    </svg>
                  </div>
                  <span className="text-sm font-medium text-dark-200">生成采摘计划</span>
                </button>
                <button
                  onClick={() => navigate('/production/schedules')}
                  className="flex flex-col items-center gap-3 p-4 bg-dark-800/50 rounded-xl hover:bg-dark-700/50 transition-all group"
                >
                  <div className="w-12 h-12 rounded-xl bg-purple-500/20 flex items-center justify-center group-hover:bg-purple-500/30 transition-colors">
                    <svg className="w-6 h-6 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                    </svg>
                  </div>
                  <span className="text-sm font-medium text-dark-200">加工排产</span>
                </button>
                <button
                  onClick={() => navigate('/statistics/reports')}
                  className="flex flex-col items-center gap-3 p-4 bg-dark-800/50 rounded-xl hover:bg-dark-700/50 transition-all group"
                >
                  <div className="w-12 h-12 rounded-xl bg-warning-500/20 flex items-center justify-center group-hover:bg-warning-500/30 transition-colors">
                    <svg className="w-6 h-6 text-warning-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <span className="text-sm font-medium text-dark-200">生成月度报告</span>
                </button>
              </div>
            </div>

            <div className="glass-card p-6">
              <h3 className="text-lg font-semibold text-dark-100 mb-4">今日待办</h3>
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 bg-warning-500/10 border border-warning-500/30 rounded-lg">
                  <div className="w-2 h-2 rounded-full bg-warning-500 animate-pulse"></div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-dark-200">待审批灌溉方案</p>
                    <p className="text-xs text-dark-400">有 2 个灌溉施肥方案等待审批</p>
                  </div>
                  <button
                    onClick={() => navigate('/irrigation/plans')}
                    className="px-3 py-1 text-xs bg-warning-500/20 text-warning-400 rounded-lg hover:bg-warning-500/30 transition-colors"
                  >
                    处理
                  </button>
                </div>
                <div className="flex items-center gap-3 p-3 bg-primary-500/10 border border-primary-500/30 rounded-lg">
                  <div className="w-2 h-2 rounded-full bg-primary-500"></div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-dark-200">维保工单待处理</p>
                    <p className="text-xs text-dark-400">有 1 台农机需要维保</p>
                  </div>
                  <button
                    onClick={() => navigate('/machinery/maintenance')}
                    className="px-3 py-1 text-xs bg-primary-500/20 text-primary-400 rounded-lg hover:bg-primary-500/30 transition-colors"
                  >
                    查看
                  </button>
                </div>
                <div className="flex items-center gap-3 p-3 bg-danger-500/10 border border-danger-500/30 rounded-lg">
                  <div className="w-2 h-2 rounded-full bg-danger-500"></div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-dark-200">库存预警</p>
                    <p className="text-xs text-dark-400">有 2 种物料低于安全库存</p>
                  </div>
                  <button
                    onClick={() => navigate('/inventory/alerts')}
                    className="px-3 py-1 text-xs bg-danger-500/20 text-danger-400 rounded-lg hover:bg-danger-500/30 transition-colors"
                  >
                    处理
                  </button>
                </div>
                <div className="flex items-center gap-3 p-3 bg-dark-800/50 rounded-lg">
                  <div className="w-2 h-2 rounded-full bg-dark-500"></div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-dark-200">质检任务</p>
                    <p className="text-xs text-dark-400">有 3 个批次待质检</p>
                  </div>
                  <button
                    onClick={() => navigate('/quality/inspections')}
                    className="px-3 py-1 text-xs bg-dark-700 text-dark-300 rounded-lg hover:bg-dark-600 transition-colors"
                  >
                    查看
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
