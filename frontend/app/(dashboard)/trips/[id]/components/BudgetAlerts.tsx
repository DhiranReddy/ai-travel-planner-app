"use client"

import React, { useCallback, useEffect, useState } from 'react'
import { AlertCircle, AlertTriangle, Info, TrendingUp, DollarSign } from 'lucide-react'
import { tripService } from '@/lib/trip-service'
import { formatCurrency } from '@/lib/currency'

interface BudgetAlert {
  level: 'critical' | 'warning' | 'info'
  title: string
  message: string
  utilization: number | null
}

interface BudgetAlertsData {
  trip_id: string
  trip_name: string
  has_budget: boolean
  budget?: number
  total_expenses?: number
  remaining?: number
  utilization_percent?: number
  alerts: BudgetAlert[]
  expense_count?: number
  currency?: string
  message?: string
}

interface BudgetAlertsProps {
  tripId: string
}

export default function BudgetAlerts({ tripId }: BudgetAlertsProps) {
  const [alertsData, setAlertsData] = useState<BudgetAlertsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchAlerts = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await tripService.getBudgetAlerts(tripId)
      setAlertsData(response)
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to load budget alerts')
    } finally {
      setLoading(false)
    }
  }, [tripId])

  useEffect(() => {
    void fetchAlerts()
  }, [fetchAlerts])

  const getAlertIcon = (level: string) => {
    switch (level) {
      case 'critical':
        return <AlertCircle className="h-5 w-5 text-red-600" />
      case 'warning':
        return <AlertTriangle className="h-5 w-5 text-orange-600" />
      case 'info':
        return <Info className="h-5 w-5 text-blue-600" />
      default:
        return <Info className="h-5 w-5" />
    }
  }

  const getAlertVariant = (level: string): 'default' | 'destructive' => {
    return level === 'critical' ? 'destructive' : 'default'
  }

  const getBudgetColor = (utilizationPercent: number) => {
    if (utilizationPercent >= 100) return 'text-red-600'
    if (utilizationPercent >= 90) return 'text-orange-600'
    if (utilizationPercent >= 75) return 'text-yellow-600'
    return 'text-green-600'
  }

  const currencyCode = alertsData?.currency || 'USD'

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-4">
          <DollarSign className="h-5 w-5 text-neutral-500" />
          <h3 className="text-lg font-semibold text-neutral-900">Budget Alerts</h3>
        </div>
        <div className="animate-pulse space-y-3">
          <div className="h-4 bg-white rounded w-3/4"></div>
          <div className="h-4 bg-white rounded w-1/2"></div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-red-950/30 border border-red-800/50 rounded-2xl p-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold text-red-400 mb-1">Error</h4>
            <p className="text-sm text-red-300">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  if (!alertsData?.has_budget) {
    return (
      <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-4">
          <DollarSign className="h-5 w-5 text-neutral-500" />
          <h3 className="text-lg font-semibold text-neutral-900">Budget Alerts</h3>
        </div>
        <p className="text-sm text-neutral-500">
          {alertsData?.message || "No budget set for this trip. Set a budget to track spending."}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Budget Summary Card */}
      <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-4">
          <DollarSign className="h-5 w-5 text-neutral-500" />
          <h3 className="text-lg font-semibold text-neutral-900">Budget Status</h3>
        </div>
        <div className="space-y-4">
          {/* Budget Progress */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">Budget Utilization</span>
              <span className={`text-2xl font-bold ${getBudgetColor(alertsData.utilization_percent || 0)}`}>
                {alertsData.utilization_percent?.toFixed(1)}%
              </span>
            </div>
            
            {/* Progress Bar */}
            <div className="w-full bg-neutral-200 dark:bg-white rounded-full h-3">
              <div
                className={`h-3 rounded-full transition-all ${
                  (alertsData.utilization_percent || 0) >= 100
                    ? 'bg-red-600'
                    : (alertsData.utilization_percent || 0) >= 90
                    ? 'bg-orange-600'
                    : (alertsData.utilization_percent || 0) >= 75
                    ? 'bg-yellow-600'
                    : 'bg-green-600'
                }`}
                style={{ width: `${Math.min(alertsData.utilization_percent || 0, 100)}%` }}
              ></div>
            </div>

            {/* Budget Details */}
            <div className="grid grid-cols-3 gap-4 pt-2 text-sm">
              <div>
                <p className="text-neutral-600 dark:text-neutral-500">Budget</p>
                <p className="font-semibold">{formatCurrency(alertsData.budget || 0, currencyCode)}</p>
              </div>
              <div>
                <p className="text-neutral-600 dark:text-neutral-500">Spent</p>
                <p className="font-semibold">{formatCurrency(alertsData.total_expenses || 0, currencyCode)}</p>
              </div>
              <div>
                <p className="text-neutral-600 dark:text-neutral-500">Remaining</p>
                <p className={`font-semibold ${
                  (alertsData.remaining || 0) < 0 ? 'text-red-600' : 'text-green-600'
                }`}>
                  {formatCurrency(Math.abs(alertsData.remaining || 0), currencyCode)}
                  {(alertsData.remaining || 0) < 0 && ' over'}
                </p>
              </div>
            </div>

            {/* Expense Count Badge */}
            <div className="pt-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white text-neutral-600 border border-neutral-200">
                <TrendingUp className="h-3 w-3" />
                {alertsData.expense_count} expense{alertsData.expense_count !== 1 ? 's' : ''} recorded
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Alerts */}
      {alertsData.alerts && alertsData.alerts.length > 0 && (
        <div className="space-y-3">
          {alertsData.alerts.map((alert, index) => (
            <div
              key={index}
              className={`rounded-2xl border p-4 ${
                alert.level === 'critical'
                  ? 'bg-red-950/30 border-red-800/50'
                  : alert.level === 'warning'
                  ? 'bg-amber-950/30 border-amber-800/50'
                  : 'bg-blue-950/30 border-blue-800/50'
              }`}
            >
              <div className="flex items-start gap-3">
                {getAlertIcon(alert.level)}
                <div className="flex-1">
                  <h4 className={`text-sm font-semibold mb-1 ${
                    alert.level === 'critical'
                      ? 'text-red-400'
                      : alert.level === 'warning'
                      ? 'text-amber-400'
                      : 'text-blue-400'
                  }`}>{alert.title}</h4>
                  <p className={`text-sm ${
                    alert.level === 'critical'
                      ? 'text-red-300'
                      : alert.level === 'warning'
                      ? 'text-amber-300'
                      : 'text-blue-300'
                  }`}>{alert.message}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
