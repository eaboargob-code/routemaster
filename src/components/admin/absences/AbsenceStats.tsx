/**
 * AbsenceStats Component
 * 
 * Displays absence statistics and metrics with visual indicators,
 * trends, and quick insights for administrators.
 */

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { 
  TrendingUp, 
  TrendingDown, 
  Users, 
  Clock, 
  CheckCircle, 
  XCircle, 
  AlertCircle,
  Calendar,
  BarChart3,
} from 'lucide-react';
import { type AbsenceStats as AbsenceStatsType } from '@/services/admin/AbsenceService';
import { cn } from '@/lib/utils';

interface AbsenceStatsProps {
  stats: AbsenceStatsType | null;
  loading?: boolean;
  className?: string;
}

export const AbsenceStats: React.FC<AbsenceStatsProps> = ({
  stats,
  loading = false,
  className,
}) => {
  if (loading) {
    return (
      <div className={cn('grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4', className)}>
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="animate-pulse">
            <CardHeader className="pb-2">
              <div className="h-4 bg-gray-200 rounded w-3/4"></div>
            </CardHeader>
            <CardContent>
              <div className="h-8 bg-gray-200 rounded w-1/2 mb-2"></div>
              <div className="h-3 bg-gray-200 rounded w-full"></div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!stats) {
    return (
      <Card className={className}>
        <CardContent className="flex items-center justify-center py-8">
          <div className="text-center text-gray-500">
            <BarChart3 className="h-12 w-12 mx-auto mb-2 opacity-50" />
            <p>No statistics available</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const getTrendIcon = (trend: number) => {
    if (trend > 0) return <TrendingUp className="h-4 w-4 text-red-500" />;
    if (trend < 0) return <TrendingDown className="h-4 w-4 text-green-500" />;
    return null;
  };

  const getTrendColor = (trend: number) => {
    if (trend > 0) return 'text-red-600';
    if (trend < 0) return 'text-green-600';
    return 'text-gray-600';
  };

  const formatTrend = (trend: number) => {
    const abs = Math.abs(trend);
    const sign = trend > 0 ? '+' : '';
    return `${sign}${abs.toFixed(1)}%`;
  };

  const getApprovalRate = () => {
    const total = stats.approved + stats.denied;
    if (total === 0) return 0;
    return (stats.approved / total) * 100;
  };

  const getPendingUrgency = () => {
    if (stats.pending === 0) return 'low';
    if (stats.pending > 20) return 'high';
    if (stats.pending > 10) return 'medium';
    return 'low';
  };

  const urgencyColors = {
    low: 'text-green-600 bg-green-50 border-green-200',
    medium: 'text-yellow-600 bg-yellow-50 border-yellow-200',
    high: 'text-red-600 bg-red-50 border-red-200',
  };

  const approvalRate = getApprovalRate();
  const pendingUrgency = getPendingUrgency();

  return (
    <div className={cn('grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4', className)}>
      {/* Total Absences */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-gray-600">
            Total Absences
          </CardTitle>
          <Users className="h-4 w-4 text-gray-400" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-gray-900">
            {stats.total.toLocaleString()}
          </div>
          {stats.totalTrend !== undefined && (
            <div className={cn(
              'flex items-center text-xs mt-1',
              getTrendColor(stats.totalTrend),
            )}>
              {getTrendIcon(stats.totalTrend)}
              <span className="ml-1">
                {formatTrend(stats.totalTrend)} from last period
              </span>
            </div>
          )}
          <div className="text-xs text-gray-500 mt-1">
            {stats.byType.sick} sick • {stats.byType.personal} personal • {stats.byType.other} other
          </div>
        </CardContent>
      </Card>

      {/* Pending Absences */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-gray-600">
            Pending Review
          </CardTitle>
          <Clock className="h-4 w-4 text-gray-400" />
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div className="text-2xl font-bold text-gray-900">
              {stats.pending}
            </div>
            <Badge className={urgencyColors[pendingUrgency]}>
              {pendingUrgency} priority
            </Badge>
          </div>
          {stats.pendingTrend !== undefined && (
            <div className={cn(
              'flex items-center text-xs mt-1',
              getTrendColor(stats.pendingTrend),
            )}>
              {getTrendIcon(stats.pendingTrend)}
              <span className="ml-1">
                {formatTrend(stats.pendingTrend)} from yesterday
              </span>
            </div>
          )}
          {stats.pending > 0 && (
            <div className="text-xs text-gray-500 mt-1">
              Requires immediate attention
            </div>
          )}
        </CardContent>
      </Card>

      {/* Approved Absences */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-gray-600">
            Approved
          </CardTitle>
          <CheckCircle className="h-4 w-4 text-green-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-green-600">
            {stats.approved}
          </div>
          <div className="mt-2">
            <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
              <span>Approval Rate</span>
              <span>{approvalRate.toFixed(1)}%</span>
            </div>
            <Progress 
              value={approvalRate} 
              className="h-2"
              // className="bg-green-100"
            />
          </div>
          {stats.approvedTrend !== undefined && (
            <div className={cn(
              'flex items-center text-xs mt-1',
              getTrendColor(stats.approvedTrend),
            )}>
              {getTrendIcon(stats.approvedTrend)}
              <span className="ml-1">
                {formatTrend(stats.approvedTrend)} approval rate
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Denied Absences */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-gray-600">
            Denied
          </CardTitle>
          <XCircle className="h-4 w-4 text-red-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-red-600">
            {stats.denied}
          </div>
          <div className="text-xs text-gray-500 mt-1">
            {stats.denied > 0 
              ? `${((stats.denied / (stats.approved + stats.denied)) * 100).toFixed(1)}% denial rate`
              : 'No denials'
            }
          </div>
          {stats.deniedTrend !== undefined && (
            <div className={cn(
              'flex items-center text-xs mt-1',
              getTrendColor(-stats.deniedTrend), // Invert trend for denials
            )}>
              {getTrendIcon(-stats.deniedTrend)}
              <span className="ml-1">
                {formatTrend(stats.deniedTrend)} from last period
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Additional Stats Row */}
      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle className="text-sm font-medium text-gray-600 flex items-center">
            <Calendar className="h-4 w-4 mr-2" />
            Absence Breakdown by Type
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Object.entries(stats.byType).map(([type, count]) => {
              const percentage = stats.total > 0 ? (count / stats.total) * 100 : 0;
              const typeColors = {
                sick: 'bg-blue-500',
                personal: 'bg-purple-500',
                family: 'bg-orange-500',
                medical: 'bg-red-500',
                other: 'bg-gray-500',
              };
              
              return (
                <div key={type} className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className={cn(
                      'w-3 h-3 rounded-full',
                      typeColors[type as keyof typeof typeColors] || 'bg-gray-500',
                    )} />
                    <span className="text-sm font-medium capitalize">
                      {type}
                    </span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm text-gray-600">
                      {count} ({percentage.toFixed(1)}%)
                    </span>
                    <div className="w-16">
                      <Progress value={percentage} className="h-2" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Grade Distribution */}
      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle className="text-sm font-medium text-gray-600 flex items-center">
            <BarChart3 className="h-4 w-4 mr-2" />
            Absence Distribution by Grade
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Object.entries(stats.byGrade || {})
              .sort(([a], [b]) => parseInt(a) - parseInt(b))
              .map(([grade, count]) => {
                const percentage = stats.total > 0 ? (count / stats.total) * 100 : 0;
                
                return (
                  <div key={grade} className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className="text-sm font-medium w-16">
                        Grade {grade}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="text-sm text-gray-600 w-20 text-right">
                        {count} ({percentage.toFixed(1)}%)
                      </span>
                      <div className="w-20">
                        <Progress value={percentage} className="h-2" />
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
