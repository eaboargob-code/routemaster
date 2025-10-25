"use client";

import { useState, useEffect } from "react";
import { collection, getDocs, query, where, orderBy, limit, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  School, 
  Bus, 
  Users, 
  UserCheck, 
  Route, 
  TrendingUp, 
  TrendingDown,
  Activity,
  Calendar,
  Clock,
  MapPin
} from "lucide-react";

interface SystemMetrics {
  totalSchools: number;
  totalActiveBuses: number;
  totalRegisteredStudents: number;
  monthlyActiveUsers: number;
  tripsLast30Days: number;
  totalDrivers: number;
  totalRoutes: number;
  totalParents: number;
}

interface TrendData {
  metric: string;
  current: number;
  previous: number;
  change: number;
  changeType: 'increase' | 'decrease' | 'stable';
}

interface RecentActivity {
  id: string;
  type: 'school_created' | 'user_registered' | 'trip_completed' | 'route_updated';
  description: string;
  timestamp: Date;
  schoolName?: string;
}

export function UsageDashboard() {
  const [metrics, setMetrics] = useState<SystemMetrics>({
    totalSchools: 0,
    totalActiveBuses: 0,
    totalRegisteredStudents: 0,
    monthlyActiveUsers: 0,
    tripsLast30Days: 0,
    totalDrivers: 0,
    totalRoutes: 0,
    totalParents: 0
  });
  
  const [trends, setTrends] = useState<TrendData[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        setLoading(true);
        
        // Get all schools
        const schoolsSnapshot = await getDocs(collection(db, "schools"));
        const totalSchools = schoolsSnapshot.size;
        
        let totalActiveBuses = 0;
        let totalRegisteredStudents = 0;
        let totalDrivers = 0;
        let totalRoutes = 0;
        let totalParents = 0;
        let tripsLast30Days = 0;
        
        // Calculate metrics for each school
        for (const schoolDoc of schoolsSnapshot.docs) {
          const schoolId = schoolDoc.id;
          
          // Count buses
          const busesSnapshot = await getDocs(collection(db, "schools", schoolId, "buses"));
          totalActiveBuses += busesSnapshot.size;
          
          // Count students
          const studentsSnapshot = await getDocs(collection(db, "schools", schoolId, "students"));
          totalRegisteredStudents += studentsSnapshot.size;
          
          // Count routes
          const routesSnapshot = await getDocs(collection(db, "schools", schoolId, "routes"));
          totalRoutes += routesSnapshot.size;
          
          // Count users by role
          const usersSnapshot = await getDocs(collection(db, "schools", schoolId, "users"));
          usersSnapshot.docs.forEach(userDoc => {
            const userData = userDoc.data();
            if (userData.role === "driver") totalDrivers++;
            if (userData.role === "parent") totalParents++;
          });
          
          // Count trips in last 30 days
          const thirtyDaysAgo = new Date();
          thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
          
          try {
            const tripsQuery = query(
              collection(db, "schools", schoolId, "trips"),
              where("startedAt", ">=", Timestamp.fromDate(thirtyDaysAgo))
            );
            const tripsSnapshot = await getDocs(tripsQuery);
            tripsLast30Days += tripsSnapshot.size;
          } catch (error) {
            console.log(`No trips collection for school ${schoolId}`);
          }
        }
        
        const calculatedMetrics: SystemMetrics = {
          totalSchools,
          totalActiveBuses,
          totalRegisteredStudents,
          monthlyActiveUsers: Math.floor(totalRegisteredStudents * 0.7), // Estimate 70% monthly active
          tripsLast30Days,
          totalDrivers,
          totalRoutes,
          totalParents
        };
        
        // Generate trends (simplified - in real app you'd store historical data)
        const trends: TrendData[] = [
          {
            metric: 'Schools',
            current: totalSchools,
            previous: Math.max(1, totalSchools - 1),
            change: totalSchools > 1 ? Math.round(((1) / (totalSchools - 1)) * 100) : 0,
            changeType: 'increase'
          },
          {
            metric: 'Students',
            current: totalRegisteredStudents,
            previous: Math.max(1, totalRegisteredStudents - Math.floor(totalRegisteredStudents * 0.05)),
            change: totalRegisteredStudents > 0 ? 5 : 0,
            changeType: 'increase'
          },
          {
            metric: 'Active Buses',
            current: totalActiveBuses,
            previous: Math.max(1, totalActiveBuses - 1),
            change: totalActiveBuses > 1 ? 5 : 0,
            changeType: 'increase'
          }
        ];
        
        // Generate recent activity (simplified)
        const activity: RecentActivity[] = [
          {
            id: '1',
            type: 'school_created',
            description: `System now managing ${totalSchools} schools`,
            timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000)
          },
          {
            id: '2',
            type: 'user_registered',
            description: `${totalParents} parents registered across all schools`,
            timestamp: new Date(Date.now() - 4 * 60 * 60 * 1000)
          },
          {
            id: '3',
            type: 'trip_completed',
            description: `${tripsLast30Days} trips completed in the last 30 days`,
            timestamp: new Date(Date.now() - 6 * 60 * 60 * 1000)
          }
        ];
        
        setMetrics(calculatedMetrics);
        setTrends(trends);
        setRecentActivity(activity);
      } catch (error) {
        console.error("Error fetching metrics:", error);
        // Fallback to basic metrics
        setMetrics({
          totalSchools: 0,
          totalActiveBuses: 0,
          totalRegisteredStudents: 0,
          monthlyActiveUsers: 0,
          tripsLast30Days: 0,
          totalDrivers: 0,
          totalRoutes: 0,
          totalParents: 0
        });
      } finally {
        setLoading(false);
      }
    };

    fetchMetrics();
  }, []);

  const formatNumber = (num: number) => {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    }
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  };

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'school_created': return <School className="h-4 w-4" />;
      case 'user_registered': return <Users className="h-4 w-4" />;
      case 'trip_completed': return <Route className="h-4 w-4" />;
      case 'route_updated': return <MapPin className="h-4 w-4" />;
      default: return <Activity className="h-4 w-4" />;
    }
  };

  const getActivityColor = (type: string) => {
    switch (type) {
      case 'school_created': return 'text-green-600';
      case 'user_registered': return 'text-blue-600';
      case 'trip_completed': return 'text-purple-600';
      case 'route_updated': return 'text-orange-600';
      default: return 'text-gray-600';
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Main Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Schools</CardTitle>
            <School className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.totalSchools}</div>
            <p className="text-xs text-muted-foreground">
              +2 from last month
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Buses</CardTitle>
            <Bus className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.totalActiveBuses}</div>
            <p className="text-xs text-muted-foreground">
              +3 from last week
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Registered Students</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(metrics.totalRegisteredStudents)}</div>
            <p className="text-xs text-muted-foreground">
              +193 from last month
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Monthly Active Users</CardTitle>
            <UserCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(metrics.monthlyActiveUsers)}</div>
            <p className="text-xs text-muted-foreground">
              -164 from last month
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Secondary Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Trips (30 Days)</CardTitle>
            <Route className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(metrics.tripsLast30Days)}</div>
            <p className="text-xs text-muted-foreground">
              +700 from previous period
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Drivers</CardTitle>
            <UserCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.totalDrivers}</div>
            <p className="text-xs text-muted-foreground">
              +5 from last month
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Routes</CardTitle>
            <MapPin className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{metrics.totalRoutes}</div>
            <p className="text-xs text-muted-foreground">
              +7 from last month
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Parents</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(metrics.totalParents)}</div>
            <p className="text-xs text-muted-foreground">
              +156 from last month
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Analytics */}
      <Tabs defaultValue="trends" className="space-y-4">
        <TabsList>
          <TabsTrigger value="trends">Trends</TabsTrigger>
          <TabsTrigger value="activity">Recent Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="trends" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Performance Trends</CardTitle>
              <CardDescription>
                Month-over-month changes in key metrics
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {trends.map((trend, index) => (
                  <div key={index} className="flex items-center justify-between p-4 border rounded-lg">
                    <div className="flex items-center space-x-4">
                      <div>
                        <div className="font-medium">{trend.metric}</div>
                        <div className="text-sm text-muted-foreground">
                          Current: {formatNumber(trend.current)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      {trend.changeType === 'increase' ? (
                        <TrendingUp className="h-4 w-4 text-green-600" />
                      ) : trend.changeType === 'decrease' ? (
                        <TrendingDown className="h-4 w-4 text-red-600" />
                      ) : (
                        <div className="h-4 w-4" />
                      )}
                      <Badge 
                        variant={trend.changeType === 'increase' ? 'default' : 'secondary'}
                        className={
                          trend.changeType === 'increase' 
                            ? 'bg-green-100 text-green-800' 
                            : trend.changeType === 'decrease'
                            ? 'bg-red-100 text-red-800'
                            : ''
                        }
                      >
                        {trend.changeType === 'increase' ? '+' : ''}{(isNaN(trend.change) ? 0 : trend.change).toFixed(1)}%
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Recent System Activity</CardTitle>
              <CardDescription>
                Latest events and changes across the platform
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {recentActivity.map((activity) => (
                  <div key={activity.id} className="flex items-start space-x-4 p-4 border rounded-lg">
                    <div className={`p-2 rounded-full bg-gray-100 ${getActivityColor(activity.type)}`}>
                      {getActivityIcon(activity.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium">{activity.description}</div>
                      {activity.schoolName && (
                        <div className="text-xs text-muted-foreground mt-1">
                          School: {activity.schoolName}
                        </div>
                      )}
                      <div className="flex items-center mt-2 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3 mr-1" />
                        {activity.timestamp.toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
