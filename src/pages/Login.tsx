import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { User, Lock, LogIn, AlertCircle, Leaf, Sprout, Tractor } from 'lucide-react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store'
import Loading from '../components/Loading'
import { cn } from '../lib/utils'

const loginSchema = z.object({
  username: z.string().min(1, '请输入用户名'),
  password: z.string().min(1, '请输入密码'),
  remember: z.boolean().optional(),
})

type LoginFormData = z.infer<typeof loginSchema>

export default function Login() {
  const { login, isAuthenticated, isLoading, error, clearError } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const [shakeError, setShakeError] = useState(false)
  const [isVisible, setIsVisible] = useState(false)

  const from = (location.state as { from?: Location })?.from?.pathname || '/'

  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), 100)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (error) {
      setShakeError(true)
      const timer = setTimeout(() => setShakeError(false), 500)
      return () => clearTimeout(timer)
    }
  }, [error])

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: '',
      password: '',
      remember: false,
    },
  })

  const onSubmit = async (data: LoginFormData) => {
    clearError()
    const success = await login(data.username, data.password)
    if (success) {
      navigate(from, { replace: true })
    }
  }

  if (isAuthenticated) {
    return <Navigate to={from} replace />
  }

  if (isLoading) {
    return <Loading fullscreen text="登录中..." />
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-dark-950 via-dark-900 to-primary-950 relative overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-30" />
      
      <div className="absolute top-20 left-10 w-32 h-32 text-primary-500/10 animate-float">
        <Leaf className="w-full h-full" />
      </div>
      <div className="absolute bottom-20 left-20 w-24 h-24 text-primary-400/10 animate-float" style={{ animationDelay: '2s' }}>
        <Sprout className="w-full h-full" />
      </div>
      <div className="absolute top-40 right-20 w-28 h-28 text-primary-600/10 animate-float" style={{ animationDelay: '4s' }}>
        <Tractor className="w-full h-full" />
      </div>
      <div className="absolute bottom-40 right-10 w-20 h-20 text-primary-500/10 animate-float" style={{ animationDelay: '1s' }}>
        <Leaf className="w-full h-full" />
      </div>

      <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-primary-500/5 rounded-full blur-3xl" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-primary-600/5 rounded-full blur-3xl" />

      <div className={cn(
        "min-h-screen w-full flex flex-col lg:flex-row transition-opacity duration-700",
        isVisible ? "opacity-100" : "opacity-0"
      )}>
        <div className="hidden lg:flex lg:w-1/2 flex-col justify-center items-center p-12 relative">
          <div className="max-w-lg text-center space-y-8">
            <div className="flex justify-center mb-8">
              <div className="w-24 h-24 bg-gradient-to-br from-primary-400 to-primary-600 rounded-2xl flex items-center justify-center shadow-glow-green animate-pulse-slow">
                <Sprout className="w-14 h-14 text-white" />
              </div>
            </div>
            
            <h1 className="text-5xl font-bold font-display bg-gradient-to-r from-primary-400 via-primary-300 to-primary-500 bg-clip-text text-transparent text-glow">
              智慧农业管理系统
            </h1>
            
            <p className="text-xl text-dark-300 leading-relaxed">
              全产业链数字化管理平台，助力农业生产智能化、精细化、高效化
            </p>
            
            <div className="grid grid-cols-3 gap-6 mt-12">
              <div className="glass-card p-4 text-center">
                <Leaf className="w-8 h-8 text-primary-400 mx-auto mb-2" />
                <p className="text-sm text-dark-300">精准种植</p>
              </div>
              <div className="glass-card p-4 text-center">
                <Tractor className="w-8 h-8 text-primary-400 mx-auto mb-2" />
                <p className="text-sm text-dark-300">智能农机</p>
              </div>
              <div className="glass-card p-4 text-center">
                <Sprout className="w-8 h-8 text-primary-400 mx-auto mb-2" />
                <p className="text-sm text-dark-300">科学管理</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-8 lg:p-12">
          <div className="lg:hidden flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-gradient-to-br from-primary-400 to-primary-600 rounded-xl flex items-center justify-center shadow-glow-green mb-4">
              <Sprout className="w-10 h-10 text-white" />
            </div>
            <h1 className="text-2xl font-bold font-display text-primary-400">智慧农业管理系统</h1>
          </div>

          <div className={cn(
            "w-full max-w-md glass-card p-8 space-y-6 transition-all duration-500",
            shakeError && "animate-[shake_0.5s_ease-in-out]",
            isVisible ? "translate-y-0" : "translate-y-8"
          )}>
            <div className="text-center space-y-2">
              <h2 className="text-3xl font-bold font-display text-dark-100">欢迎回来</h2>
              <p className="text-dark-400">请登录您的账户</p>
            </div>

            {error && (
              <div className="status-danger p-3 rounded-lg flex items-center gap-2 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <User className="w-4 h-4 text-primary-400" />
                  用户名
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="请输入用户名"
                    className={cn(
                      "input-field pl-10",
                      errors.username && "border-danger-500 focus:ring-danger-500/50 focus:border-danger-500"
                    )}
                    {...register('username')}
                  />
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.username && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-primary-400" />
                  密码
                </label>
                <div className="relative">
                  <input
                    type="password"
                    placeholder="请输入密码"
                    className={cn(
                      "input-field pl-10",
                      errors.password && "border-danger-500 focus:ring-danger-500/50 focus:border-danger-500"
                    )}
                    {...register('password')}
                  />
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" />
                </div>
                {errors.password && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded border-dark-600 bg-dark-800 text-primary-500 focus:ring-primary-500/50"
                    {...register('remember')}
                  />
                  <span className="text-sm text-dark-400">记住我</span>
                </label>
                <button
                  type="button"
                  onClick={() => navigate('/forgot-password')}
                  className="text-sm text-primary-400 hover:text-primary-300 transition-colors"
                >
                  忘记密码?
                </button>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="btn-primary w-full flex items-center justify-center gap-2 py-3 text-base"
              >
                {isLoading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    登录中...
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5" />
                    登录
                  </>
                )}
              </button>
            </form>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-dark-700" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-dark-800/80 text-dark-500">演示账号</span>
              </div>
            </div>

            <div className="bg-dark-700/50 rounded-lg p-3 text-center">
              <p className="text-sm text-dark-400">
                默认账号：<span className="text-primary-400 font-mono">admin</span> / <span className="text-primary-400 font-mono">admin123</span>
              </p>
            </div>
          </div>

          <div className="mt-8 text-center text-sm text-dark-500">
            <p>© 2024 智慧农业管理系统. All rights reserved.</p>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          10%, 30%, 50%, 70%, 90% { transform: translateX(-5px); }
          20%, 40%, 60%, 80% { transform: translateX(5px); }
        }
      `}</style>
    </div>
  )
}
