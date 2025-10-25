"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { getSchools, getSchoolSubscription, getSchoolUsage, setSchoolSubscription, setSchoolUsage } from "@/lib/superadmin/firestore";
import { 
  CreditCard, 
  Calendar, 
  DollarSign, 
  MoreHorizontal, 
  Plus, 
  AlertTriangle,
  CheckCircle,
  Clock,
  Search,
  Filter,
  Wallet,
  TrendingUp
} from "lucide-react";

interface Subscription {
  id: string;
  schoolId: string;
  schoolName: string;
  plan: 'free' | 'basic' | 'premium' | 'enterprise';
  status: 'active' | 'expired' | 'cancelled' | 'trial';
  startDate: Date;
  expirationDate: Date;
  remainingBalance?: number;
  monthlyPrice: number;
  maxBuses: number;
  maxStudents: number;
  features: string[];
  paymentMethod?: string;
  lastPayment?: Date;
  nextBilling?: Date;
}

interface ExtendSubscriptionData {
  subscriptionId: string;
  months: number;
  amount: number;
  paymentMethod: 'manual' | 'stripe' | 'bank_transfer';
}

export function SubscriptionStatus() {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [planFilter, setPlanFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isExtendModalOpen, setIsExtendModalOpen] = useState(false);
  const [extendData, setExtendData] = useState<ExtendSubscriptionData>({
    subscriptionId: '',
    months: 1,
    amount: 0,
    paymentMethod: 'manual'
  });
  const { toast } = useToast();

  const loadSubscriptions = async () => {
    setLoading(true);
    try {
      const schools = await getSchools();
      const data = await Promise.all(
        schools.map(async (school) => {
          const [sub, usage] = await Promise.all([
            getSchoolSubscription(school.id),
            getSchoolUsage(school.id),
          ]);
          const plan = (sub?.plan as any) || "free";
          const status = (sub?.status as any) || "trial";
          const monthlyPrice = sub?.pricePerSeat ?? 0;
          const maxStudents = sub?.seats ?? 0;
          const expirationDate = sub?.renewalDate ? new Date(sub.renewalDate) : new Date();
          return {
            id: `sub-${school.id}`,
            schoolId: school.id,
            schoolName: school.name || school.id,
            plan,
            status,
            startDate: new Date(),
            expirationDate,
            remainingBalance: undefined,
            monthlyPrice,
            maxBuses: 0,
            maxStudents,
            features: [],
            paymentMethod: undefined,
            lastPayment: undefined,
            nextBilling: undefined,
          } as Subscription;
        })
      );
      setSubscriptions(data);
    } catch (err: any) {
      console.error("Failed to load subscriptions", err);
      toast({ title: "Failed to load subscriptions", description: err?.message || "Unexpected error", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      await loadSubscriptions();
    })();
    return;
    // Mock data for demonstration
    const mockSubscriptions: Subscription[] = [
      {
        id: "sub1",
        schoolId: "school1",
        schoolName: "Lincoln Elementary School",
        plan: "premium",
        status: "active",
        startDate: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
        expirationDate: new Date(Date.now() + 275 * 24 * 60 * 60 * 1000),
        remainingBalance: 450.00,
        monthlyPrice: 150.00,
        maxBuses: 10,
        maxStudents: 500,
        features: ["Real-time tracking", "Parent app", "Route optimization", "Analytics"],
        paymentMethod: "Credit Card",
        lastPayment: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        nextBilling: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      },
      {
        id: "sub2",
        schoolId: "school2",
        schoolName: "Washington High School",
        plan: "enterprise",
        status: "active",
        startDate: new Date(Date.now() - 180 * 24 * 60 * 60 * 1000),
        expirationDate: new Date(Date.now() + 185 * 24 * 60 * 60 * 1000),
        remainingBalance: 1200.00,
        monthlyPrice: 300.00,
        maxBuses: 25,
        maxStudents: 1500,
        features: ["All Premium features", "Custom branding", "API access", "Priority support"],
        paymentMethod: "Bank Transfer",
        lastPayment: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        nextBilling: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000)
      },
      {
        id: "sub3",
        schoolId: "school3",
        schoolName: "Roosevelt Middle School",
        plan: "basic",
        status: "expired",
        startDate: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000),
        expirationDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        remainingBalance: 0,
        monthlyPrice: 75.00,
        maxBuses: 5,
        maxStudents: 200,
        features: ["Basic tracking", "Parent notifications"],
        paymentMethod: "Credit Card",
        lastPayment: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000)
      },
      {
        id: "sub4",
        schoolId: "school4",
        schoolName: "Jefferson Elementary",
        plan: "free",
        status: "trial",
        startDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
        expirationDate: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
        monthlyPrice: 0,
        maxBuses: 2,
        maxStudents: 50,
        features: ["Basic tracking (limited)"]
      }
    ];

    setSubscriptions(mockSubscriptions);
    setLoading(false);
  }, []);

  const filteredSubscriptions = subscriptions.filter(sub => {
    const matchesSearch = 
      sub.schoolName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      sub.schoolId.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesPlan = planFilter === "all" || sub.plan === planFilter;
    const matchesStatus = statusFilter === "all" || sub.status === statusFilter;
    
    return matchesSearch && matchesPlan && matchesStatus;
  });

  const handleExtendSubscription = async () => {
    // In a real implementation, this would process payment and update Firestore
    console.log('Extending subscription:', extendData);
    
    const subscription = subscriptions.find(s => s.id === extendData.subscriptionId);
    if (subscription) {
      const newExpirationDate = new Date(subscription.expirationDate);
      newExpirationDate.setMonth(newExpirationDate.getMonth() + extendData.months);
      try {
        await setSchoolSubscription(subscription.schoolId, { renewalDate: newExpirationDate.toISOString(), status: 'active' });
        toast({ title: 'Subscription extended', description: `${subscription.schoolName} extended by ${extendData.months} month(s)` });
      } catch (err: any) {
        console.error('Failed to extend subscription', err);
        toast({ title: 'Failed to extend subscription', description: err?.message || 'Unexpected error', variant: 'destructive' });
      }
      
      setSubscriptions(subscriptions.map(s => 
        s.id === extendData.subscriptionId 
          ? { 
              ...s, 
              expirationDate: newExpirationDate,
              status: 'active' as const,
              remainingBalance: (s.remainingBalance || 0) + extendData.amount
            }
          : s
      ));
    }
    
    setIsExtendModalOpen(false);
    setExtendData({
      subscriptionId: '',
      months: 1,
      amount: 0,
      paymentMethod: 'manual'
    });
  };

  const handleCancelSubscription = async (subscriptionId: string) => {
    setSubscriptions(subscriptions.map(s => 
      s.id === subscriptionId 
        ? { ...s, status: 'cancelled' as const }
        : s
    ));
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "active": return "default";
      case "expired": return "destructive";
      case "cancelled": return "secondary";
      case "trial": return "outline";
      default: return "outline";
    }
  };

  const getPlanBadgeVariant = (plan: string) => {
    switch (plan) {
      case "free": return "secondary";
      case "basic": return "outline";
      case "premium": return "default";
      case "enterprise": return "destructive";
      default: return "outline";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "active": return <CheckCircle className="h-4 w-4 text-green-600" />;
      case "expired": return <AlertTriangle className="h-4 w-4 text-red-600" />;
      case "cancelled": return <AlertTriangle className="h-4 w-4 text-gray-600" />;
      case "trial": return <Clock className="h-4 w-4 text-blue-600" />;
      default: return <Clock className="h-4 w-4" />;
    }
  };

  const getDaysUntilExpiration = (expirationDate: Date) => {
    const today = new Date();
    const diffTime = expirationDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const totalRevenue = subscriptions
    .filter(s => s.status === 'active')
    .reduce((sum, s) => sum + s.monthlyPrice, 0);

  const activeSubscriptions = subscriptions.filter(s => s.status === 'active').length;
  const expiringSoon = subscriptions.filter(s => {
    const days = getDaysUntilExpiration(s.expirationDate);
    return days <= 30 && days > 0;
  }).length;

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Monthly Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${totalRevenue.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              From {activeSubscriptions} active subscriptions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Subscriptions</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeSubscriptions}</div>
            <p className="text-xs text-muted-foreground">
              Out of {subscriptions.length} total
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Expiring Soon</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{expiringSoon}</div>
            <p className="text-xs text-muted-foreground">
              Within 30 days
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Balance</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${subscriptions.reduce((sum, s) => sum + (s.remainingBalance || 0), 0).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              Prepaid balances
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters and Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Subscription Management
          </CardTitle>
          <CardDescription>
            Manage school subscriptions, billing, and renewals
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search schools..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>
            <Select value={planFilter} onValueChange={setPlanFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Filter by plan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Plans</SelectItem>
                <SelectItem value="free">Free</SelectItem>
                <SelectItem value="basic">Basic</SelectItem>
                <SelectItem value="premium">Premium</SelectItem>
                <SelectItem value="enterprise">Enterprise</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="trial">Trial</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Subscriptions Table */}
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>School</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Expiration</TableHead>
                  <TableHead>Balance</TableHead>
                  <TableHead>Monthly Price</TableHead>
                  <TableHead>Limits</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSubscriptions.map((subscription) => {
                  const daysUntilExpiration = getDaysUntilExpiration(subscription.expirationDate);
                  const isExpiringSoon = daysUntilExpiration <= 30 && daysUntilExpiration > 0;
                  
                  return (
                    <TableRow key={subscription.id}>
                      <TableCell>
                        <div>
                          <div className="font-medium">{subscription.schoolName}</div>
                          <div className="text-sm text-muted-foreground">{subscription.schoolId}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getPlanBadgeVariant(subscription.plan)}>
                          {subscription.plan}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {getStatusIcon(subscription.status)}
                          <Badge variant={getStatusBadgeVariant(subscription.status)}>
                            {subscription.status}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <div className={isExpiringSoon ? 'text-orange-600 font-medium' : ''}>
                            {subscription.expirationDate.toLocaleDateString()}
                          </div>
                          <div className="text-muted-foreground">
                            {daysUntilExpiration > 0 
                              ? `${daysUntilExpiration} days left`
                              : `${Math.abs(daysUntilExpiration)} days ago`
                            }
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          {subscription.remainingBalance 
                            ? `$${subscription.remainingBalance.toFixed(2)}`
                            : '-'
                          }
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          ${subscription.monthlyPrice.toFixed(2)}/month
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <div>{subscription.maxBuses} buses</div>
                          <div className="text-muted-foreground">{subscription.maxStudents} students</div>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem 
                              onClick={() => {
                                setExtendData({
                                  ...extendData,
                                  subscriptionId: subscription.id,
                                  amount: subscription.monthlyPrice
                                });
                                setIsExtendModalOpen(true);
                              }}
                            >
                              <Plus className="mr-2 h-4 w-4" />
                              Extend/Renew
                            </DropdownMenuItem>
                            <DropdownMenuItem>
                              <TrendingUp className="mr-2 h-4 w-4" />
                              Upgrade Plan
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                              onClick={() => handleCancelSubscription(subscription.id)}
                              className="text-red-600"
                            >
                              <AlertTriangle className="mr-2 h-4 w-4" />
                              Cancel
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          {filteredSubscriptions.length === 0 && !loading && (
            <div className="text-center py-8 text-muted-foreground">
              No subscriptions found matching your criteria.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Extend Subscription Modal */}
      <Dialog open={isExtendModalOpen} onOpenChange={setIsExtendModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Extend/Renew Subscription</DialogTitle>
            <DialogDescription>
              Manually extend or renew a school's subscription
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="months">Extension Period</Label>
              <Select 
                value={extendData.months.toString()} 
                onValueChange={(value) => setExtendData({...extendData, months: parseInt(value)})}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 Month</SelectItem>
                  <SelectItem value="3">3 Months</SelectItem>
                  <SelectItem value="6">6 Months</SelectItem>
                  <SelectItem value="12">12 Months</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="amount">Amount</Label>
              <Input
                id="amount"
                type="number"
                value={extendData.amount}
                onChange={(e) => setExtendData({...extendData, amount: parseFloat(e.target.value)})}
                placeholder="0.00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="paymentMethod">Payment Method</Label>
              <Select 
                value={extendData.paymentMethod} 
                onValueChange={(value) => setExtendData({...extendData, paymentMethod: value as any})}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Manual Entry</SelectItem>
                  <SelectItem value="stripe">Stripe Payment</SelectItem>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsExtendModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleExtendSubscription}>
              Extend Subscription
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
