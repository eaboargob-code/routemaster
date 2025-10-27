'use client';

import React, { useState, useEffect } from 'react';
// Schools are now loaded via callable summary instead of direct Firestore
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { createSchoolUser, setUserActive, setUserRole, getAdminUsersSummary, getSchoolsSummary } from '@/lib/superadmin/functions';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { 
  Users, 
  Search, 
  Filter, 
  UserPlus, 
  MoreHorizontal,
  Crown,
  Shield,
  Car,
  Eye,
  UserCheck,
} from 'lucide-react';
import { canPerformSuperAdminWrites } from '@/lib/roles';
import { useProfile } from '@/lib/useProfileSimple';
import { PageErrorBoundary } from '@/components/ErrorBoundary';

interface User {
  id: string;
  email: string;
  name?: string;
  role: string;
  schoolId?: string;
  schoolName?: string;
  createdAt?: any;
  lastLogin?: any;
  status: 'active' | 'inactive' | 'suspended';
}

export default function UserManagement(): JSX.Element {
  const { profile } = useProfile();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [schoolFilter, setSchoolFilter] = useState<string>('all');
  const [schools, setSchools] = useState<{ id: string; name: string }[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRole, setNewRole] = useState('admin');
  const [newSchoolId, setNewSchoolId] = useState<string>('');
  const { toast } = useToast();

  const canWrite = canPerformSuperAdminWrites(profile);

  // Load schools list once
  useEffect(() => {
    const fetchSchools = async () => {
      try {
        const res = await getSchoolsSummary();
        if (res.ok && Array.isArray(res.schools)) {
          const schoolsList: { id: string; name: string }[] = res.schools.map((s: any) => ({ id: s.id, name: s.name || s.id }));
          setSchools(schoolsList);
        } else {
          setSchools([]);
        }
      } catch (error) {
        console.error('Error fetching schools:', error);
        setSchools([]);
      }
    };
    fetchSchools();
  }, []);

  // Fetch users via callable summary when school filter changes
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        setLoading(true);
        const res = await getAdminUsersSummary({ schoolId: schoolFilter });
        if (res.ok && res.users) {
          const scopedUsers: User[] = res.users.map((u) => ({
            id: u.id,
            email: u.email || '',
            name: u.name || 'Unknown',
            role: u.role || 'unknown',
            schoolId: u.schoolId,
            schoolName: u.schoolName,
            createdAt: u.createdAt,
            lastLogin: u.lastLogin,
            status: (u.status as any) || 'active',
          }));
          setUsers(scopedUsers);
        } else {
          setUsers([]);
          toast({ title: 'Failed to fetch users', description: res.error || 'Unknown error', variant: 'destructive' });
        }
      } catch (error) {
        console.error('Error fetching users:', error);
        setUsers([]);
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, [schoolFilter]);

  const filteredUsers = users.filter(user => {
    const matchesSearch = 
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.schoolName?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesRole = roleFilter === 'all' || user.role === roleFilter;
    const matchesStatus = statusFilter === 'all' || user.status === statusFilter;
    const matchesSchool =
      schoolFilter === 'all' || (user.schoolId && user.schoolId === schoolFilter);
    // Show global superadmin users only when viewing all schools
    const includeGlobalUser = user.role === 'superadmin' ? schoolFilter === 'all' : true;
    
    return matchesSearch && matchesRole && matchesStatus && matchesSchool && includeGlobalUser;
  });

  const getRoleIcon = (role: string) => {
    switch (role) {
    case 'superadmin': return <Crown className="h-4 w-4 text-yellow-500" />;
    case 'admin': return <Shield className="h-4 w-4 text-blue-500" />;
    case 'supervisor': return <Eye className="h-4 w-4 text-green-500" />;
    case 'driver': return <Car className="h-4 w-4 text-orange-500" />;
    case 'parent': return <UserCheck className="h-4 w-4 text-purple-500" />;
    default: return <Users className="h-4 w-4 text-gray-500" />;
    }
  };

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
    case 'superadmin': return 'destructive';
    case 'admin': return 'default';
    case 'supervisor': return 'secondary';
    case 'driver': return 'outline';
    case 'parent': return 'outline';
    default: return 'outline';
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
    case 'active': return 'default';
    case 'inactive': return 'secondary';
    case 'suspended': return 'destructive';
    default: return 'outline';
    }
  };

  return (
    <>
      <PageErrorBoundary>
        <div className="space-y-8">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
                <Users className="h-8 w-8" />
              User Management
              </h1>
              <p className="text-muted-foreground">
              Manage system users across all schools
              </p>
            </div>
            {canWrite && (
              <Button onClick={() => setCreateOpen(true)}>
                <UserPlus className="mr-2 h-4 w-4" />
              Add User
              </Button>
            )}
          </div>

          {/* Filters */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Filter className="h-5 w-5" />
              Filters
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search users..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-8"
                    />
                  </div>
                </div>
                <Select value={schoolFilter} onValueChange={setSchoolFilter}>
                  <SelectTrigger className="w-[220px]">
                    <SelectValue placeholder="Filter by school" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Schools</SelectItem>
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{String(s.name ?? s.id)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Filter by role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Roles</SelectItem>
                    <SelectItem value="superadmin">SuperAdmin</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="supervisor">Supervisor</SelectItem>
                    <SelectItem value="driver">Driver</SelectItem>
                    <SelectItem value="parent">Parent</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="suspended">Suspended</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Users Table */}
          <Card>
            <CardHeader>
              <CardTitle>Users ({Number.isFinite(filteredUsers.length) ? filteredUsers.length : 0})</CardTitle>
              <CardDescription>
              System users with their roles and status
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="text-center py-10 text-muted-foreground">No users found for the selected filters.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>School</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell>
                          <div>
                            <div className="font-medium">{String(user.name || 'No name')}</div>
                            <div className="text-sm text-muted-foreground">{String(user.email || '')}</div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={getRoleBadgeVariant(user.role)} className="flex items-center gap-1 w-fit">
                            {getRoleIcon(user.role)}
                            {user.role}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {user.schoolName ? (
                            <div className="text-sm">
                              <div>{String(user.schoolName || '')}</div>
                              <div className="text-muted-foreground">{String(user.schoolId || '')}</div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">System-wide</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={getStatusBadgeVariant(user.status)}>
                            {String(user.status || '')}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right flex items-center justify-end gap-2">
                          {canWrite && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={async () => {
                                  const next = user.status !== 'active';
                                  const res = await setUserActive({ uid: user.id, active: next, schoolId: user.schoolId });
                                  if (res.ok) {
                                    toast({ title: next ? 'User activated' : 'User deactivated', description: user.email });
                                    setUsers(prev => prev.map(u => u.id === user.id ? { ...u, status: next ? 'active' : 'inactive' } : u));
                                  } else {
                                    toast({ title: 'Failed to update status', description: res.error || '', variant: 'destructive' });
                                  }
                                }}
                              >
                                {user.status === 'active' ? 'Deactivate' : 'Activate'}
                              </Button>
                              <Select
                                value={user.role}
                                onValueChange={async (val) => {
                                  if (val === user.role) return;
                                  const res = await setUserRole({ uid: user.id, role: val });
                                  // Support legacy { success } return shape
                                  const ok = (res as any).ok ?? (res as any).success;
                                  if (ok) {
                                    toast({ title: 'Role updated', description: `${user.email} → ${val}` });
                                    setUsers(prev => prev.map(u => u.id === user.id ? { ...u, role: val } : u));
                                  } else {
                                    toast({ title: 'Failed to update role', description: (res as any).error || '', variant: 'destructive' });
                                  }
                                }}
                              >
                                <SelectTrigger className="w-[140px]" aria-label="Change role">
                                  <SelectValue placeholder="Change role" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="superadmin">SuperAdmin</SelectItem>
                                  <SelectItem value="admin">Admin</SelectItem>
                                  <SelectItem value="supervisor">Supervisor</SelectItem>
                                  <SelectItem value="driver">Driver</SelectItem>
                                  <SelectItem value="parent">Parent</SelectItem>
                                </SelectContent>
                              </Select>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Summary Stats */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Users</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{Number.isFinite(users.length) ? users.length : 0}</div>
              </CardContent>
            </Card>
          
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active Users</CardTitle>
                <UserCheck className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {(() => { const n = users.filter(u => u.status === 'active').length; return Number.isFinite(n) ? n : 0; })()}
                </div>
              </CardContent>
            </Card>
          
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Admins</CardTitle>
                <Shield className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {(() => { const n = users.filter(u => u.role === 'admin').length; return Number.isFinite(n) ? n : 0; })()}
                </div>
              </CardContent>
            </Card>
          
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Drivers</CardTitle>
                <Car className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {(() => { const n = users.filter(u => u.role === 'driver').length; return Number.isFinite(n) ? n : 0; })()}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </PageErrorBoundary>

    
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create User</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input placeholder="Email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            <Input placeholder="Display Name" value={newDisplayName} onChange={(e) => setNewDisplayName(e.target.value)} />
            <Select value={newRole} onValueChange={setNewRole}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Role" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="supervisor">Supervisor</SelectItem>
                <SelectItem value="driver">Driver</SelectItem>
                <SelectItem value="parent">Parent</SelectItem>
              </SelectContent>
            </Select>
            <Select value={newSchoolId} onValueChange={setNewSchoolId}>
              <SelectTrigger className="w-full"><SelectValue placeholder="School" /></SelectTrigger>
              <SelectContent>
                {schools.map(s => (<SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!newEmail || !newRole || !newSchoolId) {
                  toast({ title: 'Missing fields', description: 'Email, role, and school are required.', variant: 'destructive' });
                  return;
                }
                const res = await createSchoolUser({ email: newEmail, role: newRole, schoolId: newSchoolId, displayName: newDisplayName });
                if (res.ok) {
                  toast({ title: 'User created', description: newEmail });
                  setCreateOpen(false);
                  setNewEmail(''); setNewDisplayName(''); setNewRole('admin'); setNewSchoolId('');
                  // Opportunistic refresh
                  setSchoolFilter(prev => prev);
                } else {
                  toast({ title: 'Failed to create user', description: res.error || '', variant: 'destructive' });
                }
              }}
            >
            Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
