"use client"

import React, { useEffect, useState } from 'react'
import { AlertCircle, AlertTriangle, Info, TrendingUp, DollarSign } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { tripService } from '@/lib/trip-service'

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
  message?: string
}

interface BudgetAlertsProps {
  tripId: string
}

export default function BudgetAlerts({ tripId }: BudgetAlertsProps) {
  const [alertsData, setAlertsData] = useState<BudgetAlertsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchAlerts()
  }, [tripId])

  const fetchAlerts = async () => {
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
  }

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

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            Budget Alerts
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse space-y-3">
            <div className="h-4 bg-neutral-200 dark:bg-neutral-800 rounded w-3/4"></div>
            <div className="h-4 bg-neutral-200 dark:bg-neutral-800 rounded w-1/2"></div>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Error</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )
  }

  if (!alertsData?.has_budget) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            Budget Alerts
          </CardTitle>
          <CardDescription>Track your spending against your budget</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {alertsData?.message || "No budget set for this trip. Set a budget to track spending."}
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {/* Budget Summary Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            Budget Status
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Budget Progress */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">Budget Utilization</span>
              <span className={`text-2xl font-bold ${getBudgetColor(alertsData.utilization_percent || 0)}`}>
                {alertsData.utilization_percent?.toFixed(1)}%
              </span>
            </div>
            
            {/* Progress Bar */}
            <div className="w-full bg-neutral-200 dark:bg-neutral-800 rounded-full h-3">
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
                <p className="text-neutral-600 dark:text-neutral-400">Budget</p>
                <p className="font-semibold">${alertsData.budget?.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-neutral-600 dark:text-neutral-400">Spent</p>
                <p className="font-semibold">${alertsData.total_expenses?.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-neutral-600 dark:text-neutral-400">Remaining</p>
                <p className={`font-semibold ${
                  (alertsData.remaining || 0) < 0 ? 'text-red-600' : 'text-green-600'
                }`}>
                  ${Math.abs(alertsData.remaining || 0).toFixed(2)}
                  {(alertsData.remaining || 0) < 0 && ' over'}
                </p>
              </div>
            </div>

            {/* Expense Count Badge */}
            <div className="pt-2">
              <Badge variant="outline" className="text-xs">
                <TrendingUp className="mr-1 h-3 w-3" />
                {alertsData.expense_count} expense{alertsData.expense_count !== 1 ? 's' : ''} recorded
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Alerts */}
      {alertsData.alerts && alertsData.alerts.length > 0 && (
        <div className="space-y-3">
          {alertsData.alerts.map((alert, index) => (
            <Alert key={index} variant={getAlertVariant(alert.level)}>
              {getAlertIcon(alert.level)}
              <AlertTitle>{alert.title}</AlertTitle>
              <AlertDescription>{alert.message}</AlertDescription>
            </Alert>
          ))}
        </div>
      )}
    </div>
  )
}
