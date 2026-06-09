import React, { useState, useRef, useCallback } from 'react'
import {
  Calendar,
  Download,
  FileText,
  TrendingUp,
  TrendingDown,
  MapPin,
  Package,
  DollarSign,
  Leaf,
  Cpu,
  CheckCircle2,
  ShoppingCart,
  AlertCircle,
  Lightbulb,
  ChevronDown,
} from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts'
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Loading from '../../components/Loading'
import { cn } from '../../lib/utils'
import type { Column } from '../../components/DataTable'
import {
  getMonthlyReport,
  getFieldStats,
  getCropStats,
  getBatchStats,
  getEquipmentStats,
  getQualityStatsData,
  getSalesStatsData,
  type StatsQueryParams,
} from '../../services/api'

interface MonthlyReportData {
  report_period: string
  summary: {
    total_fields: number
    total_area: number
    total_production: number
    total_output: number
    total_sales: number
    total_cost: number
    total_profit: number
    yield_per_acre: number
    equipment_utilization: number
    quality_pass_rate: number
    order_fulfillment_rate: number
  }
  field_summary: Array<{ field_name: string; crop_name: string; area: number; yield: number; cost: number; revenue: number; profit: number }>
  crop_summary: Array<{ crop_name: string; area: number; yield: number; revenue: number; profit: number }>
  production_summary: Array<{ product_name: string; batch_count: number; input_quantity: number; output_quantity: number; pass_rate: number }>
  equipment_summary: Array<{ equipment_name: string; running_hours: number; utilization_rate: number; maintenance_count: number }>
  quality_summary: {
    total_inspections: number
    pass_rate: number
    defects_by_type: Array<{ type: string; count: number }>
  }
  sales_summary: {
    total_orders: number
    total_sales: number
    by_product: Array<{ product_name: string; quantity: number; amount: number }>
    by_customer: Array<{ customer_name: string; orders: number; amount: number }>
  }
  monthly_trend: Array<{
    date: string
    production: number
    output: number
    sales: number
    cost: number
    profit: number
  }>
  key_metrics_comparison: {
    current_month: { production: number; output: number; sales: number; profit: number }
    previous_month: { production: number; output: number; sales: number; profit: number }
    change_percentage: { production: number; output: number; sales: number; profit: number }
  }
  issues_and_recommendations: Array<{ type: string; issue: string; recommendation: string }>
}

interface FieldStat extends Record<string, unknown> {
  field_id: string
  field_name: string
  area: number
  soil_fertility: string
  crop_name: string
  planting_date: string
  expected_yield: number
  actual_yield: number
  cost: number
  revenue: number
  profit: number
  yield_per_acre: number
  irrigation_count: number
  fertilizer_count: number
  growth_stage: string
}

interface CropStat extends Record<string, unknown> {
  crop_id: string
  crop_name: string
  total_area: number
  total_fields: number
  expected_yield: number
  actual_yield: number
  total_cost: number
  total_revenue: number
  total_profit: number
  avg_yield_per_acre: number
}

interface BatchStat extends Record<string, unknown> {
  batch_no: string
  product_name: string
  field_name: string
  planting_date: string
  harvest_date: string
  expected_quantity: number
  actual_quantity: number
  processing_quantity: number
  finished_quantity: number
  total_cost: number
  unit_cost: number
  total_revenue: number
  profit: number
  quality_pass_rate: number
  production_cycle: number
  equipment_utilization: number
}

interface EquipmentStat extends Record<string, unknown> {
  equipment_id: string
  equipment_name: string
  equipment_type: string
  total_running_hours: number
  total_maintenance_count: number
  total_failure_count: number
  utilization_rate: number
  availability_rate: number
  mean_time_between_failures: number
  maintenance_cost: number
}

interface QualityStat {
  total_inspections: number
  pass_rate: number
  total_defects: number
  defect_rate: number
  pending_defects: number
  by_type: Array<{ defect_type: string; count: number; percentage: number }>
  by_severity: Array<{ severity: string; count: number; percentage: number }>
  by_product: Array<{ product_name: string; inspections: number; pass_rate: number; defects: number }>
  trend: Array<{ date: string; inspections: number; defects: number; pass_rate: number }>
}

interface SalesStat {
  total_orders: number
  total_sales: number
  avg_order_amount: number
  pending_orders: number
  shipped_orders: number
  delivered_orders: number
  overdue_orders: number
  by_product: Array<{ product_name: string; quantity: number; amount: number; orders: number }>
  by_customer: Array<{ customer_name: string; orders: number; amount: number }>
  by_status: Array<{ status: string; count: number; amount: number }>
  trend: Array<{ date: string; orders: number; sales: number }>
}

const CHART_COLORS = [
  '#22c55e',
  '#0ea5e9',
  '#f97316',
  '#ef4444',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#f59e0b',
]

const TAB_KEYS = [
  'field',
  'crop',
  'production',
  'equipment',
  'quality',
  'sales',
  'trend',
] as const

type TabKey = typeof TAB_KEYS[number]

export default function MonthlyReports() {
  const currentDate = new Date()
  const [year, setYear] = useState(currentDate.getFullYear())
  const [month, setMonth] = useState(currentDate.getMonth() + 1)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [reportData, setReportData] = useState<MonthlyReportData | null>(null)
  const [activeTab, setActiveTab] = useState<TabKey>('field')
  const [fieldStats, setFieldStats] = useState<FieldStat[]>([])
  const [cropStats, setCropStats] = useState<CropStat[]>([])
  const [batchStats, setBatchStats] = useState<BatchStat[]>([])
  const [equipmentStats, setEquipmentStats] = useState<EquipmentStat[]>([])
  const [qualityStats, setQualityStats] = useState<QualityStat | null>(null)
  const [salesStats, setSalesStats] = useState<SalesStat | null>(null)

  const reportRef = useRef<HTMLDivElement>(null)
  const trendChartRef = useRef<HTMLDivElement>(null)
  const qualityChartRef = useRef<HTMLDivElement>(null)
  const salesChartRef = useRef<HTMLDivElement>(null)

  const years = Array.from({ length: 5 }, (_, i) => currentDate.getFullYear() - 2 + i)
  const months = Array.from({ length: 12 }, (_, i) => i + 1)

  const generateReport = useCallback(async () => {
    setLoading(true)
    try {
      const params: StatsQueryParams = {
        start_date: `${year}-${String(month).padStart(2, '0')}-01`,
        end_date: `${year}-${String(month).padStart(2, '0')}-${new Date(year, month, 0).getDate()}`,
      }

      const [
        reportRes,
        fieldRes,
        cropRes,
        batchRes,
        equipmentRes,
        qualityRes,
        salesRes,
      ] = await Promise.all([
        getMonthlyReport(year, month),
        getFieldStats(params),
        getCropStats(params),
        getBatchStats(params),
        getEquipmentStats(params),
        getQualityStatsData(params),
        getSalesStatsData(params),
      ])

      if (reportRes.success && reportRes.data) {
        setReportData(reportRes.data)
      }
      if (fieldRes.success && fieldRes.data) {
        setFieldStats(fieldRes.data)
      }
      if (cropRes.success && cropRes.data) {
        setCropStats(cropRes.data)
      }
      if (batchRes.success && batchRes.data) {
        setBatchStats(batchRes.data)
      }
      if (equipmentRes.success && equipmentRes.data) {
        setEquipmentStats(equipmentRes.data)
      }
      if (qualityRes.success && qualityRes.data) {
        setQualityStats(qualityRes.data)
      }
      if (salesRes.success && salesRes.data) {
        setSalesStats(salesRes.data)
      }
    } catch (error) {
      console.error('生成报告失败:', error)
    } finally {
      setLoading(false)
    }
  }, [year, month])

  const exportToPDF = useCallback(async () => {
    if (!reportData || !reportRef.current) return

    setExporting(true)
    try {
      const pdf = new jsPDF('p', 'mm', 'a4')
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 15
      const contentWidth = pageWidth - margin * 2

      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(18)
      pdf.setTextColor(22, 163, 74)
      pdf.text('智慧农业全产业链管理系统', margin, 20)

      pdf.setFontSize(14)
      pdf.setTextColor(100, 116, 139)
      pdf.text(`月度经营报告 - ${reportData.report_period}`, margin, 30)

      pdf.setFontSize(10)
      pdf.setTextColor(148, 163, 184)
      pdf.text(`生成时间: ${new Date().toLocaleString('zh-CN')}`, margin, 38)

      pdf.setLineWidth(0.5)
      pdf.setDrawColor(51, 65, 85)
      pdf.line(margin, 42, pageWidth - margin, 42)

      let yPos = 55

      pdf.setFontSize(12)
      pdf.setTextColor(226, 232, 240)
      pdf.setFont('helvetica', 'bold')
      pdf.text('一、核心KPI指标', margin, yPos)
      yPos += 8

      const kpiItems = [
        { label: '总种植面积', value: `${reportData.summary.total_area.toFixed(2)} 亩` },
        { label: '总产量', value: `${reportData.summary.total_production.toFixed(2)} 吨` },
        { label: '总产值', value: `${reportData.summary.total_output.toFixed(2)} 万元` },
        { label: '总成本', value: `${reportData.summary.total_cost.toFixed(2)} 万元` },
        { label: '总利润', value: `${reportData.summary.total_profit.toFixed(2)} 万元` },
        { label: '亩均产量', value: `${reportData.summary.yield_per_acre.toFixed(2)} 公斤` },
        { label: '设备利用率', value: `${reportData.summary.equipment_utilization.toFixed(1)}%` },
        { label: '质检合格率', value: `${reportData.summary.quality_pass_rate.toFixed(1)}%` },
        { label: '订单履约率', value: `${reportData.summary.order_fulfillment_rate.toFixed(1)}%` },
      ]

      pdf.setFontSize(10)
      kpiItems.forEach((item, index) => {
        const col = index % 3
        const row = Math.floor(index / 3)
        const x = margin + col * (contentWidth / 3)
        const y = yPos + row * 12

        pdf.setFont('helvetica', 'normal')
        pdf.setTextColor(148, 163, 184)
        pdf.text(`${item.label}:`, x, y)

        pdf.setFont('helvetica', 'bold')
        pdf.setTextColor(226, 232, 240)
        pdf.text(item.value, x + 30, y)
      })

      yPos += Math.ceil(kpiItems.length / 3) * 12 + 10

      if (yPos > pageHeight - 60) {
        pdf.addPage()
        addFooter(pdf, pageWidth, pageHeight)
        yPos = 30
      }

      pdf.setFontSize(12)
      pdf.setTextColor(226, 232, 240)
      pdf.setFont('helvetica', 'bold')
      pdf.text('二、环比对比分析', margin, yPos)
      yPos += 10

      const comparisonHeaders = ['指标', '本月', '上月', '变化率']
      const colWidths = [45, 40, 40, 40]
      let tableX = margin

      pdf.setFillColor(30, 41, 59)
      pdf.rect(margin, yPos - 6, contentWidth, 8, 'F')

      pdf.setFontSize(9)
      pdf.setFont('helvetica', 'bold')
      pdf.setTextColor(148, 163, 184)
      comparisonHeaders.forEach((header, i) => {
        pdf.text(header, tableX + 2, yPos)
        tableX += colWidths[i]
      })

      yPos += 8
      pdf.setFont('helvetica', 'normal')

      const comparisonData = [
        { label: '产量', current: reportData.key_metrics_comparison.current_month.production, prev: reportData.key_metrics_comparison.previous_month.production, change: reportData.key_metrics_comparison.change_percentage.production, unit: '吨' },
        { label: '产值', current: reportData.key_metrics_comparison.current_month.output, prev: reportData.key_metrics_comparison.previous_month.output, change: reportData.key_metrics_comparison.change_percentage.output, unit: '万元' },
        { label: '销量', current: reportData.key_metrics_comparison.current_month.sales, prev: reportData.key_metrics_comparison.previous_month.sales, change: reportData.key_metrics_comparison.change_percentage.sales, unit: '吨' },
        { label: '利润', current: reportData.key_metrics_comparison.current_month.profit, prev: reportData.key_metrics_comparison.previous_month.profit, change: reportData.key_metrics_comparison.change_percentage.profit, unit: '万元' },
      ]

      comparisonData.forEach((row, index) => {
        if (yPos > pageHeight - 60) {
          pdf.addPage()
          addFooter(pdf, pageWidth, pageHeight)
          yPos = 30
        }

        if (index % 2 === 0) {
          pdf.setFillColor(15, 23, 42)
          pdf.rect(margin, yPos - 6, contentWidth, 7, 'F')
        }

        tableX = margin
        pdf.setTextColor(226, 232, 240)
        pdf.text(row.label, tableX + 2, yPos)
        tableX += colWidths[0]
        pdf.text(`${row.current.toFixed(2)} ${row.unit}`, tableX + 2, yPos)
        tableX += colWidths[1]
        pdf.text(`${row.prev.toFixed(2)} ${row.unit}`, tableX + 2, yPos)
        tableX += colWidths[2]

        pdf.setTextColor(row.change >= 0 ? 34 : 239, row.change >= 0 ? 197 : 68, row.change >= 0 ? 94 : 68)
        pdf.text(`${row.change >= 0 ? '+' : ''}${row.change.toFixed(1)}%`, tableX + 2, yPos)

        yPos += 7
      })

      yPos += 8

      if (trendChartRef.current) {
        const chartCanvas = await html2canvas(trendChartRef.current, {
          backgroundColor: '#0f172a',
          scale: 2,
        })
        const chartImgData = chartCanvas.toDataURL('image/png')

        if (yPos + 60 > pageHeight - 30) {
          pdf.addPage()
          addFooter(pdf, pageWidth, pageHeight)
          yPos = 30
        }

        pdf.setFontSize(12)
        pdf.setTextColor(226, 232, 240)
        pdf.setFont('helvetica', 'bold')
        pdf.text('三、月度趋势图', margin, yPos)
        yPos += 8

        const chartWidth = contentWidth
        const chartHeight = 60
        pdf.addImage(chartImgData, 'PNG', margin, yPos, chartWidth, chartHeight)
        yPos += chartHeight + 15
      }

      if (yPos > pageHeight - 60) {
        pdf.addPage()
        addFooter(pdf, pageWidth, pageHeight)
        yPos = 30
      }

      pdf.setFontSize(12)
      pdf.setTextColor(226, 232, 240)
      pdf.setFont('helvetica', 'bold')
      pdf.text('四、地块汇总', margin, yPos)
      yPos += 10

      const fieldHeaders = ['地块名称', '作物', '面积', '产量', '成本', '收入', '利润']
      const fieldColWidths = [35, 25, 20, 20, 20, 20, 20]

      pdf.setFillColor(30, 41, 59)
      pdf.rect(margin, yPos - 6, contentWidth, 8, 'F')

      pdf.setFontSize(8)
      pdf.setFont('helvetica', 'bold')
      pdf.setTextColor(148, 163, 184)
      let fieldX = margin
      fieldHeaders.forEach((header, i) => {
        pdf.text(header, fieldX + 2, yPos)
        fieldX += fieldColWidths[i]
      })

      yPos += 8
      pdf.setFont('helvetica', 'normal')

      reportData.field_summary.forEach((row, index) => {
        if (yPos > pageHeight - 30) {
          pdf.addPage()
          addFooter(pdf, pageWidth, pageHeight)
          yPos = 30
        }

        if (index % 2 === 0) {
          pdf.setFillColor(15, 23, 42)
          pdf.rect(margin, yPos - 5, contentWidth, 6, 'F')
        }

        fieldX = margin
        pdf.setTextColor(226, 232, 240)
        pdf.text(row.field_name, fieldX + 2, yPos)
        fieldX += fieldColWidths[0]
        pdf.text(row.crop_name, fieldX + 2, yPos)
        fieldX += fieldColWidths[1]
        pdf.text(`${row.area.toFixed(1)}`, fieldX + 2, yPos)
        fieldX += fieldColWidths[2]
        pdf.text(`${row.yield.toFixed(1)}`, fieldX + 2, yPos)
        fieldX += fieldColWidths[3]
        pdf.text(`${row.cost.toFixed(1)}`, fieldX + 2, yPos)
        fieldX += fieldColWidths[4]
        pdf.text(`${row.revenue.toFixed(1)}`, fieldX + 2, yPos)
        fieldX += fieldColWidths[5]
        pdf.setTextColor(row.profit >= 0 ? 34 : 239, row.profit >= 0 ? 197 : 68, row.profit >= 0 ? 94 : 68)
        pdf.text(`${row.profit.toFixed(1)}`, fieldX + 2, yPos)

        yPos += 6
      })

      yPos += 10

      if (yPos > pageHeight - 60) {
        pdf.addPage()
        addFooter(pdf, pageWidth, pageHeight)
        yPos = 30
      }

      if (reportData.issues_and_recommendations.length > 0) {
        pdf.setFontSize(12)
        pdf.setTextColor(226, 232, 240)
        pdf.setFont('helvetica', 'bold')
        pdf.text('五、问题与建议', margin, yPos)
        yPos += 10

        pdf.setFontSize(9)
        reportData.issues_and_recommendations.forEach((item, index) => {
          if (yPos > pageHeight - 30) {
            pdf.addPage()
            addFooter(pdf, pageWidth, pageHeight)
            yPos = 30
          }

          pdf.setFont('helvetica', 'bold')
          pdf.setTextColor(239, 68, 68)
          pdf.text(`${index + 1}. 问题:`, margin, yPos)
          yPos += 6

          pdf.setFont('helvetica', 'normal')
          pdf.setTextColor(226, 232, 240)
          const issueLines = pdf.splitTextToSize(item.issue, contentWidth - 10)
          issueLines.forEach((line: string) => {
            pdf.text(line, margin + 8, yPos)
            yPos += 5
          })

          yPos += 2
          pdf.setFont('helvetica', 'bold')
          pdf.setTextColor(34, 197, 94)
          pdf.text('建议:', margin + 8, yPos)
          yPos += 6

          pdf.setFont('helvetica', 'normal')
          pdf.setTextColor(226, 232, 240)
          const recLines = pdf.splitTextToSize(item.recommendation, contentWidth - 10)
          recLines.forEach((line: string) => {
            pdf.text(line, margin + 12, yPos)
            yPos += 5
          })

          yPos += 4
        })
      }

      const pageCount = pdf.internal.pages.length - 1
      for (let i = 1; i <= pageCount; i++) {
        pdf.setPage(i)
        addFooter(pdf, pageWidth, pageHeight, i, pageCount)
      }

      pdf.save(`月度经营报告_${reportData.report_period}.pdf`)
    } catch (error) {
      console.error('导出PDF失败:', error)
    } finally {
      setExporting(false)
    }
  }, [reportData])

  const addFooter = (pdf: jsPDF, pageWidth: number, pageHeight: number, currentPage?: number, totalPages?: number) => {
    pdf.setFontSize(8)
    pdf.setTextColor(100, 116, 139)
    pdf.text('智慧农业全产业链管理系统', 15, pageHeight - 15)
    if (currentPage && totalPages) {
      pdf.text(`第 ${currentPage} 页 / 共 ${totalPages} 页`, pageWidth - 50, pageHeight - 15)
    }
  }

  const getChangeColor = (value: number): string => {
    if (value > 0) return 'text-primary-400'
    if (value < 0) return 'text-danger-400'
    return 'text-dark-400'
  }

  const fieldColumns: Column<FieldStat>[] = [
    { key: 'field_name', title: '地块名称', dataIndex: 'field_name' },
    { key: 'crop_name', title: '作物', dataIndex: 'crop_name' },
    { key: 'area', title: '面积(亩)', dataIndex: 'area', align: 'right', render: (v) => Number(v).toFixed(2) },
    { key: 'actual_yield', title: '实际产量(吨)', dataIndex: 'actual_yield', align: 'right', render: (v) => Number(v).toFixed(2) },
    { key: 'cost', title: '成本(万元)', dataIndex: 'cost', align: 'right', render: (v) => Number(v).toFixed(2) },
    { key: 'revenue', title: '收入(万元)', dataIndex: 'revenue', align: 'right', render: (v) => Number(v).toFixed(2) },
    { key: 'profit', title: '利润(万元)', dataIndex: 'profit', align: 'right', render: (v) => <span className={getChangeColor(Number(v))}>{Number(v).toFixed(2)}</span> },
    { key: 'yield_per_acre', title: '亩均产量(kg)', dataIndex: 'yield_per_acre', align: 'right', render: (v) => Number(v).toFixed(1) },
  ]

  const cropColumns: Column<CropStat>[] = [
    { key: 'crop_name', title: '作物名称', dataIndex: 'crop_name' },
    { key: 'total_area', title: '总面积(亩)', dataIndex: 'total_area', align: 'right', render: (v) => Number(v).toFixed(2) },
    { key: 'total_fields', title: '地块数', dataIndex: 'total_fields', align: 'right' },
    { key: 'actual_yield', title: '总产量(吨)', dataIndex: 'actual_yield', align: 'right', render: (v) => Number(v).toFixed(2) },
    { key: 'total_revenue', title: '总收入(万元)', dataIndex: 'total_revenue', align: 'right', render: (v) => Number(v).toFixed(2) },
    { key: 'total_profit', title: '总利润(万元)', dataIndex: 'total_profit', align: 'right', render: (v) => <span className={getChangeColor(Number(v))}>{Number(v).toFixed(2)}</span> },
    { key: 'avg_yield_per_acre', title: '平均亩产量(kg)', dataIndex: 'avg_yield_per_acre', align: 'right', render: (v) => Number(v).toFixed(1) },
  ]

  const batchColumns: Column<BatchStat>[] = [
    { key: 'batch_no', title: '批次号', dataIndex: 'batch_no' },
    { key: 'product_name', title: '产品名称', dataIndex: 'product_name' },
    { key: 'field_name', title: '来源地块', dataIndex: 'field_name' },
    { key: 'expected_quantity', title: '预计产量', dataIndex: 'expected_quantity', align: 'right', render: (v) => Number(v).toFixed(2) },
    { key: 'actual_quantity', title: '实际产量', dataIndex: 'actual_quantity', align: 'right', render: (v) => Number(v).toFixed(2) },
    { key: 'finished_quantity', title: '成品数量', dataIndex: 'finished_quantity', align: 'right', render: (v) => Number(v).toFixed(2) },
    { key: 'unit_cost', title: '单位成本', dataIndex: 'unit_cost', align: 'right', render: (v) => `¥${Number(v).toFixed(2)}` },
    { key: 'profit', title: '利润(万元)', dataIndex: 'profit', align: 'right', render: (v) => <span className={getChangeColor(Number(v))}>{Number(v).toFixed(2)}</span> },
    { key: 'quality_pass_rate', title: '合格率', dataIndex: 'quality_pass_rate', align: 'right', render: (v) => `${Number(v).toFixed(1)}%` },
  ]

  const equipmentColumns: Column<EquipmentStat>[] = [
    { key: 'equipment_name', title: '设备名称', dataIndex: 'equipment_name' },
    { key: 'equipment_type', title: '设备类型', dataIndex: 'equipment_type' },
    { key: 'total_running_hours', title: '运行工时', dataIndex: 'total_running_hours', align: 'right', render: (v) => `${Number(v).toFixed(1)}h` },
    { key: 'utilization_rate', title: '利用率', dataIndex: 'utilization_rate', align: 'right', render: (v) => `${Number(v).toFixed(1)}%` },
    { key: 'availability_rate', title: '可用率', dataIndex: 'availability_rate', align: 'right', render: (v) => `${Number(v).toFixed(1)}%` },
    { key: 'total_maintenance_count', title: '维护次数', dataIndex: 'total_maintenance_count', align: 'right' },
    { key: 'total_failure_count', title: '故障次数', dataIndex: 'total_failure_count', align: 'right' },
    { key: 'maintenance_cost', title: '维护成本', dataIndex: 'maintenance_cost', align: 'right', render: (v) => `¥${Number(v).toFixed(2)}` },
  ]

  const kpiCards = [
    { key: 'total_area', title: '总种植面积', value: reportData?.summary.total_area ?? 0, unit: '亩', icon: <MapPin className="w-5 h-5" />, gradient: 'from-primary-500 to-primary-700' },
    { key: 'total_production', title: '总产量', value: reportData?.summary.total_production ?? 0, unit: '吨', icon: <Leaf className="w-5 h-5" />, gradient: 'from-soil-500 to-soil-700' },
    { key: 'total_output', title: '总产值', value: reportData?.summary.total_output ?? 0, unit: '万元', icon: <DollarSign className="w-5 h-5" />, gradient: 'from-primary-600 to-primary-800' },
    { key: 'total_cost', title: '总成本', value: reportData?.summary.total_cost ?? 0, unit: '万元', icon: <Package className="w-5 h-5" />, gradient: 'from-warning-500 to-warning-700' },
    { key: 'total_profit', title: '总利润', value: reportData?.summary.total_profit ?? 0, unit: '万元', icon: <TrendingUp className="w-5 h-5" />, gradient: 'from-secondary-500 to-secondary-700' },
    { key: 'yield_per_acre', title: '亩均产量', value: reportData?.summary.yield_per_acre ?? 0, unit: '公斤', icon: <Package className="w-5 h-5" />, gradient: 'from-primary-500 to-secondary-600' },
    { key: 'equipment_utilization', title: '设备利用率', value: reportData?.summary.equipment_utilization ?? 0, unit: '%', icon: <Cpu className="w-5 h-5" />, gradient: 'from-secondary-600 to-secondary-800' },
    { key: 'quality_pass_rate', title: '质检合格率', value: reportData?.summary.quality_pass_rate ?? 0, unit: '%', icon: <CheckCircle2 className="w-5 h-5" />, gradient: 'from-primary-500 to-primary-700' },
    { key: 'order_fulfillment_rate', title: '订单履约率', value: reportData?.summary.order_fulfillment_rate ?? 0, unit: '%', icon: <ShoppingCart className="w-5 h-5" />, gradient: 'from-soil-500 to-soil-700' },
  ]

  const comparisonItems = [
    { key: 'production', label: '产量', unit: '吨' },
    { key: 'output', label: '产值', unit: '万元' },
    { key: 'sales', label: '销量', unit: '吨' },
    { key: 'profit', label: '利润', unit: '万元' },
  ]

  const tabItems = [
    { key: 'field', label: '地块汇总' },
    { key: 'crop', label: '作物汇总' },
    { key: 'production', label: '生产汇总' },
    { key: 'equipment', label: '设备汇总' },
    { key: 'quality', label: '质量汇总' },
    { key: 'sales', label: '销售汇总' },
    { key: 'trend', label: '月度趋势' },
  ]

  const renderTabContent = () => {
    switch (activeTab) {
      case 'field':
        return (
          <DataTable<FieldStat>
            columns={fieldColumns}
            data={fieldStats}
            pagination={false}
            loading={loading}
            emptyText="暂无地块数据"
          />
        )
      case 'crop':
        return (
          <DataTable<CropStat>
            columns={cropColumns}
            data={cropStats}
            pagination={false}
            loading={loading}
            emptyText="暂无作物数据"
          />
        )
      case 'production':
        return (
          <DataTable<BatchStat>
            columns={batchColumns}
            data={batchStats}
            pagination={false}
            loading={loading}
            emptyText="暂无生产数据"
          />
        )
      case 'equipment':
        return (
          <DataTable<EquipmentStat>
            columns={equipmentColumns}
            data={equipmentStats}
            pagination={false}
            loading={loading}
            emptyText="暂无设备数据"
          />
        )
      case 'quality':
        return qualityStats ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400">总质检次数</p>
                <p className="text-2xl font-bold text-primary-400 mt-1">{qualityStats.total_inspections}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400">合格率</p>
                <p className="text-2xl font-bold text-primary-400 mt-1">{qualityStats.pass_rate.toFixed(1)}%</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400">总缺陷数</p>
                <p className="text-2xl font-bold text-danger-400 mt-1">{qualityStats.total_defects}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400">待处理缺陷</p>
                <p className="text-2xl font-bold text-warning-400 mt-1">{qualityStats.pending_defects}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div ref={qualityChartRef} className="glass-card p-4">
                <h3 className="text-lg font-semibold mb-4">缺陷类型分布</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={qualityStats.by_type}
                        dataKey="count"
                        nameKey="defect_type"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        label={({ defect_type, percentage }) => `${defect_type}: ${percentage}%`}
                      >
                        {qualityStats.by_type.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="glass-card p-4">
                <h3 className="text-lg font-semibold mb-4">按产品质量统计</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={qualityStats.by_product}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="product_name" stroke="#94a3b8" fontSize={12} />
                      <YAxis stroke="#94a3b8" fontSize={12} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                        labelStyle={{ color: '#e2e8f0' }}
                      />
                      <Bar dataKey="inspections" name="质检数" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="defects" name="缺陷数" fill="#ef4444" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="glass-card p-4">
              <h3 className="text-lg font-semibold mb-4">质量趋势</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={qualityStats.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
                    <YAxis yAxisId="left" stroke="#94a3b8" fontSize={12} />
                    <YAxis yAxisId="right" orientation="right" stroke="#94a3b8" fontSize={12} domain={[0, 100]} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                      labelStyle={{ color: '#e2e8f0' }}
                    />
                    <Legend />
                    <Line yAxisId="left" type="monotone" dataKey="inspections" name="质检数" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 3 }} />
                    <Line yAxisId="left" type="monotone" dataKey="defects" name="缺陷数" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} />
                    <Line yAxisId="right" type="monotone" dataKey="pass_rate" name="合格率(%)" stroke="#22c55e" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        ) : (
          <Loading text="加载质量数据中..." />
        )

      case 'sales':
        return salesStats ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400">总订单数</p>
                <p className="text-2xl font-bold text-primary-400 mt-1">{salesStats.total_orders}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400">总销售额</p>
                <p className="text-2xl font-bold text-primary-400 mt-1">{salesStats.total_sales.toFixed(2)}万</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400">平均订单金额</p>
                <p className="text-2xl font-bold text-secondary-400 mt-1">¥{salesStats.avg_order_amount.toFixed(0)}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400">逾期订单</p>
                <p className="text-2xl font-bold text-danger-400 mt-1">{salesStats.overdue_orders}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div ref={salesChartRef} className="glass-card p-4">
                <h3 className="text-lg font-semibold mb-4">产品销售排行</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={salesStats.by_product.slice(0, 8)} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis type="number" stroke="#94a3b8" fontSize={12} />
                      <YAxis type="category" dataKey="product_name" stroke="#94a3b8" fontSize={12} width={100} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                        labelStyle={{ color: '#e2e8f0' }}
                      />
                      <Bar dataKey="amount" name="销售额(万)" fill="#22c55e" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="glass-card p-4">
                <h3 className="text-lg font-semibold mb-4">客户销售排行</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={salesStats.by_customer.slice(0, 8)} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis type="number" stroke="#94a3b8" fontSize={12} />
                      <YAxis type="category" dataKey="customer_name" stroke="#94a3b8" fontSize={12} width={100} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                        labelStyle={{ color: '#e2e8f0' }}
                      />
                      <Bar dataKey="amount" name="销售额(万)" fill="#0ea5e9" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="glass-card p-4">
              <h3 className="text-lg font-semibold mb-4">销售趋势</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={salesStats.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
                    <YAxis yAxisId="left" stroke="#94a3b8" fontSize={12} />
                    <YAxis yAxisId="right" orientation="right" stroke="#94a3b8" fontSize={12} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                      labelStyle={{ color: '#e2e8f0' }}
                    />
                    <Legend />
                    <Line yAxisId="right" type="monotone" dataKey="orders" name="订单数" stroke="#f97316" strokeWidth={2} dot={{ r: 3 }} />
                    <Line yAxisId="left" type="monotone" dataKey="sales" name="销售额(万)" stroke="#22c55e" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        ) : (
          <Loading text="加载销售数据中..." />
        )

      case 'trend':
        return reportData ? (
          <div className="space-y-6">
            <div ref={trendChartRef} className="glass-card p-4">
              <h3 className="text-lg font-semibold mb-4">月度经营趋势</h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={reportData.monthly_trend}>
                    <defs>
                      <linearGradient id="colorProduction" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorCost" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={12} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                      labelStyle={{ color: '#e2e8f0' }}
                    />
                    <Legend />
                    <Area type="monotone" dataKey="production" name="产量" stroke="#22c55e" strokeWidth={2} fillOpacity={1} fill="url(#colorProduction)" />
                    <Area type="monotone" dataKey="output" name="产值" stroke="#a855f7" strokeWidth={2} fillOpacity={1} fill="url(#colorProduction)" />
                    <Area type="monotone" dataKey="sales" name="销量" stroke="#0ea5e9" strokeWidth={2} fillOpacity={1} fill="url(#colorSales)" />
                    <Area type="monotone" dataKey="cost" name="成本" stroke="#ef4444" strokeWidth={2} fillOpacity={1} fill="url(#colorCost)" />
                    <Area type="monotone" dataKey="profit" name="利润" stroke="#f97316" strokeWidth={2} fillOpacity={1} fill="url(#colorProfit)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="glass-card p-4">
                <h3 className="text-lg font-semibold mb-4">产量与销量对比</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={reportData.monthly_trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
                      <YAxis stroke="#94a3b8" fontSize={12} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                        labelStyle={{ color: '#e2e8f0' }}
                      />
                      <Legend />
                      <Line type="monotone" dataKey="production" name="产量" stroke="#22c55e" strokeWidth={2} dot={{ r: 4 }} />
                      <Line type="monotone" dataKey="sales" name="销量" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="glass-card p-4">
                <h3 className="text-lg font-semibold mb-4">成本与利润对比</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={reportData.monthly_trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
                      <YAxis stroke="#94a3b8" fontSize={12} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                        labelStyle={{ color: '#e2e8f0' }}
                      />
                      <Legend />
                      <Bar dataKey="cost" name="成本" fill="#ef4444" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="profit" name="利润" fill="#22c55e" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <Loading text="加载趋势数据中..." />
        )

      default:
        return null
    }
  }

  return (
    <div className="h-full overflow-y-auto scrollbar-thin p-6">
      <div ref={reportRef} className="max-w-[1600px] mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">月度经营报告</h1>
            <p className="text-sm text-dark-400 mt-1">查看和导出月度经营数据分析报告</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-dark-400" />
              <div className="relative">
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="select-field pr-8 appearance-none cursor-pointer"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>{y}年</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400 pointer-events-none" />
              </div>
              <div className="relative">
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="select-field pr-8 appearance-none cursor-pointer"
                >
                  {months.map((m) => (
                    <option key={m} value={m}>{m}月</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400 pointer-events-none" />
              </div>
            </div>

            <button
              onClick={generateReport}
              disabled={loading}
              className="btn-primary flex items-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              生成报告
            </button>

            <button
              onClick={exportToPDF}
              disabled={!reportData || exporting}
              className="btn-secondary flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exporting ? (
                <div className="w-4 h-4 border-2 border-dark-400 border-t-transparent rounded-full animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              导出PDF
            </button>
          </div>
        </div>

        {loading && !reportData ? (
          <div className="min-h-[600px]">
            <Loading text="正在生成报告..." size="lg" />
          </div>
        ) : reportData ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {kpiCards.map((card) => (
                <div key={card.key} className="glass-card p-4 animate-fade-in">
                  <div className="flex items-start justify-between">
                    <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center bg-gradient-to-br', card.gradient)}>
                      <div className="text-white">{card.icon}</div>
                    </div>
                    <StatusBadge
                      type="success"
                      dot
                      text={reportData.report_period}
                      size="sm"
                    />
                  </div>
                  <div className="mt-3">
                    <p className="text-sm text-dark-400">{card.title}</p>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className="text-2xl font-bold text-primary-400 font-mono">
                        {card.value.toFixed(card.key.includes('rate') ? 1 : 2)}
                      </span>
                      <span className="text-sm text-dark-500">{card.unit}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="glass-card p-5">
              <h2 className="text-lg font-semibold mb-4">环比对比（本月 vs 上月）</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {comparisonItems.map((item) => {
                  const current = reportData.key_metrics_comparison.current_month[item.key as keyof typeof reportData.key_metrics_comparison.current_month]
                  const previous = reportData.key_metrics_comparison.previous_month[item.key as keyof typeof reportData.key_metrics_comparison.previous_month]
                  const change = reportData.key_metrics_comparison.change_percentage[item.key as keyof typeof reportData.key_metrics_comparison.change_percentage]

                  return (
                    <div key={item.key} className="p-4 bg-dark-800/50 rounded-xl border border-dark-700">
                      <p className="text-sm text-dark-400">{item.label}</p>
                      <div className="mt-2">
                        <p className="text-xl font-bold text-dark-100">
                          {current.toFixed(2)} <span className="text-sm font-normal text-dark-400">{item.unit}</span>
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-sm text-dark-400">上月: {previous.toFixed(2)}</span>
                          <span className={cn('flex items-center gap-0.5 text-sm font-medium', getChangeColor(change))}>
                            {change > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : change < 0 ? <TrendingDown className="w-3.5 h-3.5" /> : null}
                            {change > 0 ? '+' : ''}{change.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="glass-card overflow-hidden">
              <div className="flex items-center gap-1 px-4 border-b border-dark-700 overflow-x-auto scrollbar-thin">
                {tabItems.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key as TabKey)}
                    className={cn(
                      'tab-item whitespace-nowrap',
                      activeTab === tab.key && 'active'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="p-4">
                {renderTabContent()}
              </div>
            </div>

            {reportData.issues_and_recommendations.length > 0 && (
              <div className="glass-card p-5">
                <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <Lightbulb className="w-5 h-5 text-warning-400" />
                  问题与建议
                </h2>
                <div className="space-y-4">
                  {reportData.issues_and_recommendations.map((item, index) => (
                    <div key={index} className="p-4 bg-dark-800/50 rounded-xl border border-dark-700">
                      <div className="flex items-start gap-3">
                        <div className={cn(
                          'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0',
                          item.type === 'warning' ? 'bg-warning-500/20' :
                          item.type === 'danger' ? 'bg-danger-500/20' : 'bg-secondary-500/20'
                        )}>
                          <AlertCircle className={cn(
                            'w-4 h-4',
                            item.type === 'warning' ? 'text-warning-400' :
                            item.type === 'danger' ? 'text-danger-400' : 'text-secondary-400'
                          )} />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <StatusBadge
                              type={item.type === 'danger' ? 'danger' : item.type === 'warning' ? 'warning' : 'info'}
                              text={item.type === 'danger' ? '严重问题' : item.type === 'warning' ? '待改进' : '优化建议'}
                              size="sm"
                            />
                            <span className="text-sm font-medium text-dark-300">问题 {index + 1}</span>
                          </div>
                          <p className="text-dark-200 mb-2">{item.issue}</p>
                          <div className="flex items-start gap-2">
                            <span className="text-primary-400 font-medium text-sm">建议:</span>
                            <p className="text-dark-300 text-sm">{item.recommendation}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="glass-card p-12 text-center">
            <FileText className="w-16 h-16 text-dark-600 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-dark-300 mb-2">暂无报告数据</h3>
            <p className="text-dark-400 mb-4">请选择年份和月份，然后点击"生成报告"按钮</p>
            <button
              onClick={generateReport}
              className="btn-primary inline-flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              生成报告
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
