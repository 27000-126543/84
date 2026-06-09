import { useState, useEffect } from 'react';
import { Sun, Cloud, CloudRain, Snowflake, Wind, Droplets, Thermometer, CloudLightning, RefreshCw } from 'lucide-react';
import { getWeatherForecast } from '../../services/api';
import type { WeatherForecast as WeatherForecastType } from '../../types';

const weatherIcons: Record<string, typeof Sun> = {
  sunny: Sun,
  cloudy: Cloud,
  rainy: CloudRain,
  snowy: Snowflake,
  stormy: CloudLightning,
};

const weatherColors: Record<string, string> = {
  sunny: 'text-yellow-400',
  cloudy: 'text-gray-400',
  rainy: 'text-blue-400',
  snowy: 'text-blue-200',
  stormy: 'text-purple-400',
};

const weatherBgColors: Record<string, string> = {
  sunny: 'bg-yellow-500/10',
  cloudy: 'bg-gray-500/10',
  rainy: 'bg-blue-500/10',
  snowy: 'bg-blue-300/10',
  stormy: 'bg-purple-500/10',
};

interface WeatherForecastProps {
  className?: string;
}

export default function WeatherForecast({ className = '' }: WeatherForecastProps) {
  const [forecast, setForecast] = useState<WeatherForecastType[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchWeather = async () => {
    setLoading(true);
    try {
      const response = await getWeatherForecast();
      if (response.success && response.data) {
        setForecast(response.data);
      }
    } catch (error) {
      console.error('获取天气预报失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeather();
    const interval = setInterval(fetchWeather, 30 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const today = forecast[0];
  const days = forecast.slice(1, 7);

  if (loading && forecast.length === 0) {
    return (
      <div className={`glass-card p-6 ${className}`}>
        <div className="animate-pulse space-y-4">
          <div className="h-6 w-32 bg-dark-700 rounded"></div>
          <div className="h-24 bg-dark-700 rounded"></div>
          <div className="grid grid-cols-6 gap-2">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-20 bg-dark-700 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const TodayIcon = today ? weatherIcons[today.condition] || Sun : Sun;
  const todayColor = today ? weatherColors[today.condition] || 'text-yellow-400' : 'text-yellow-400';
  const todayBg = today ? weatherBgColors[today.condition] || 'bg-yellow-500/10' : 'bg-yellow-500/10';

  return (
    <div className={`glass-card p-6 ${className}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-dark-100 flex items-center gap-2">
          <Sun className="w-5 h-5 text-primary-400" />
          气象预报
        </h3>
        <button
          onClick={fetchWeather}
          className="p-1.5 rounded-lg hover:bg-dark-700 transition-colors"
          title="刷新"
        >
          <RefreshCw className={`w-4 h-4 text-dark-400 hover:text-primary-400 transition-colors ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {today && (
        <div className={`${todayBg} rounded-xl p-4 mb-4`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-dark-400 mb-1">今日天气</p>
              <div className="flex items-center gap-3">
                <TodayIcon className={`w-12 h-12 ${todayColor}`} />
                <div>
                  <p className="text-3xl font-bold text-dark-100">
                    {today.temp_max}° <span className="text-lg text-dark-400">/ {today.temp_min}°</span>
                  </p>
                  <p className="text-sm text-dark-300 capitalize">{today.condition}</p>
                </div>
              </div>
            </div>
            <div className="space-y-2 text-right">
              <div className="flex items-center gap-2 text-sm text-dark-300">
                <Droplets className="w-4 h-4 text-blue-400" />
                <span>降水概率 {today.precipitation_probability}%</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-dark-300">
                <Wind className="w-4 h-4 text-cyan-400" />
                <span>风速 {today.wind_speed} km/h</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-dark-300">
                <Droplets className="w-4 h-4 text-cyan-400" />
                <span>湿度 {today.humidity}%</span>
              </div>
            </div>
          </div>

          {today.irrigation_suitability !== undefined && (
            <div className="mt-4 pt-4 border-t border-dark-600">
              <div className="flex items-center justify-between">
                <span className="text-sm text-dark-400">灌溉适宜度</span>
                <div className="flex items-center gap-2">
                  <div className="w-24 h-2 bg-dark-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-danger-500 via-warning-500 to-primary-500 rounded-full transition-all"
                      style={{ width: `${today.irrigation_suitability}%` }}
                    ></div>
                  </div>
                  <span className={`text-sm font-medium ${
                    today.irrigation_suitability >= 70 ? 'text-primary-400' :
                    today.irrigation_suitability >= 40 ? 'text-warning-400' : 'text-danger-400'
                  }`}>
                    {today.irrigation_suitability}%
                  </span>
                </div>
              </div>
              {today.irrigation_suggestion && (
                <p className="text-xs text-dark-400 mt-2">{today.irrigation_suggestion}</p>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-6 gap-2">
        {days.map((day, index) => {
          const Icon = weatherIcons[day.condition] || Sun;
          const color = weatherColors[day.condition] || 'text-yellow-400';
          const date = new Date(day.date);
          const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()];
          
          return (
            <div
              key={index}
              className="bg-dark-800/50 rounded-lg p-3 text-center hover:bg-dark-700/50 transition-colors"
            >
              <p className="text-xs text-dark-400 mb-2">{weekday}</p>
              <Icon className={`w-6 h-6 mx-auto mb-2 ${color}`} />
              <p className="text-sm font-medium text-dark-100">
                {day.temp_max}°
              </p>
              <p className="text-xs text-dark-400">{day.temp_min}°</p>
              <div className="flex items-center justify-center gap-1 mt-1">
                <Droplets className="w-3 h-3 text-blue-400" />
                <span className="text-xs text-dark-400">{day.precipitation_probability}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
