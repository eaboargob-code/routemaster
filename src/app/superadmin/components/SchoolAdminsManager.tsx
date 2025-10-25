"use client";

import { useState, useEffect } from "react";
import { collection, getDocs, query, where, orderBy } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { 
  Users, 
  Plus, 
  MoreHorizontal, 
  Shield, 
  ShieldCheck, 
  ShieldX, 
  Key, 
  Mail,
  UserPlus,
  Search,
  Filter
} from "lucide-react";

interface SchoolAdmin {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'supervisor';
  schoolId: string;
  schoolName: string;
  status: 'active' | 'inactive' | 'pending';
  lastLogin?: Date;
  createdAt: Date;
  permissions?: string[];
}

interface School {
  id: string;
  name: string;
  city: string;
  state: string;
}

interface SchoolAdminsManagerProps {
  schools: School[];
}

export function SchoolAdminsManager({ schools }: SchoolAdminsManagerProps) {
  const [admins, setAdmins] = useState<SchoolAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [schoolFilter, setSchoolFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newAdmin, setNewAdmin] = useState({
    email: '',
    displayName: '',
    role: 'admin' as 'admin' | 'supervisor',
    schoolId: '',
    password: ''
  });

  useEffect(() => {
    const fetchAdmins = async () => {
      try {
        setLoading(true);
        const allAdmins: SchoolAdmin[] = [];
        
        // Fetch admins and supervisors from all schools
        for (const school of schools) {
          const usersQuery = query(
            collection(db, "schools", school.id, "users"),
            where("role", "in", ["admin", "supervisor"]),
            orderBy("createdAt", "desc")
          );
          
          const usersSnapshot = await getDocs(usersQuery);
          
          usersSnapshot.docs.forEach(userDoc => {
            const userData = userDoc.data();
            const admin: SchoolAdmin = {
              id: userDoc.id,
              email: userData.email || "",
              displayName: userData.name || userData.displayName || "Unknown",
              role: userData.role as 'admin' | 'supervisor',
              schoolId: school.id,
              schoolName: school.name,
              status: userData.status || "active",
              lastLogin: userData.lastLogin?.toDate(),
              createdAt: userData.createdAt?.toDate() || new Date(),
              permissions: userData.permissions || []
            };
            allAdmins.push(admin);
          });
        }
        
        setAdmins(allAdmins);
      } catch (error) {
        console.error("Error fetching admins:", error);
        setAdmins([]);
      } finally {
        setLoading(false);
      }
    };

    if (schools.length > 0) {
      fetchAdmins();
    }
  }, [schools]);

  const filteredAdmins = admins.filter(admin => {
    const matchesSearch = 
      admin.displayName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      admin.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      admin.schoolName.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesSchool = schoolFilter === "all" || admin.schoolId === schoolFilter;
    const matchesStatus = statusFilter === "all" || admin.status === statusFilter;
    
    return matchesSearch && matchesSchool && matchesStatus;
  });

  const handleCreateAdmin = async () => {
    // In a real implementation, this would create the user in Firebase Auth and Firestore
    console.log('Creating admin:', newAdmin);
    
    const newAdminRecord: SchoolAdmin = {
      id: `admin${Date.now()}`,
      email: newAdmin.email,
      displayName: newAdmin.displayName,
      role: newAdmin.role,
      schoolId: newAdmin.schoolId,
      schoolName: schools.find(s => s.id === newAdmin.schoolId)?.name || '',
      status: 'pending',
      createdAt: new Date(),
      permissions: newAdmin.role === 'admin' 
        ? ["manage_buses", "manage_routes", "manage_students"]
        : ["view_routes", "manage_students"]
    };

    setAdmins([...admins, newAdminRecord]);
    setIsCreateModalOpen(false);
    setNewAdmin({
      email: '',
      displayName: '',
      role: 'admin',
      schoolId: '',
      password: ''
    });
  };

  const handleResetPassword = async (adminId: string) => {
    // In a real implementation, this would send a password reset email
    console.log('Resetting password for admin:', adminId);
    alert('Password reset email sent!');
  };

  const handleToggleStatus = async (adminId: string) => {
    setAdmins(admins.map(admin => 
      admin.id === adminId 
        ? { ...admin, status: admin.status === 'active' ? 'inactive' : 'active' }
        : admin
    ));
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "active": return "default";
      case "inactive": return "secondary";
      case "pending": return "outline";
      default: return "outline";
    }
  };

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case "admin": return "default";
      case "supervisor": return "secondary";
      default: return "outline";
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          School Admins Manager
        </CardTitle>
        <CardDescription>
          Manage school administrators and their permissions across all schools
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search admins..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>
          <Select value={schoolFilter} onValueChange={setSchoolFilter}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Filter by school" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Schools</SelectItem>
              {schools.map(school => (
                <SelectItem key={school.id} value={school.id}>
                  {school.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
            </SelectContent>
          </Select>
          <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
            <DialogTrigger asChild>
              <Button>
                <UserPlus className="mr-2 h-4 w-4" />
                Add Admin
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New School Admin</DialogTitle>
                <DialogDescription>
                  Add a new administrator to manage a school
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="school">School *</Label>
                  <Select value={newAdmin.schoolId} onValueChange={(value) => setNewAdmin({...newAdmin, schoolId: value})}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select school" />
                    </SelectTrigger>
                    <SelectContent>
                      {schools.map(school => (
                        <SelectItem key={school.id} value={school.id}>
                          {school.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="displayName">Full Name *</Label>
                    <Input
                      id="displayName"
                      value={newAdmin.displayName}
                      onChange={(e) => setNewAdmin({...newAdmin, displayName: e.target.value})}
                      placeholder="John Smith"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="role">Role *</Label>
                    <Select value={newAdmin.role} onValueChange={(value) => setNewAdmin({...newAdmin, role: value as any})}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="supervisor">Supervisor</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email *</Label>
                  <Input
                    id="email"
                    type="email"
                    value={newAdmin.email}
                    onChange={(e) => setNewAdmin({...newAdmin, email: e.target.value})}
                    placeholder="admin@school.edu"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Temporary Password *</Label>
                  <Input
                    id="password"
                    type="password"
                    value={newAdmin.password}
                    onChange={(e) => setNewAdmin({...newAdmin, password: e.target.value})}
                    placeholder="Temporary password"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsCreateModalOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleCreateAdmin}>
                  Create Admin
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Admins Table */}
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Admin</TableHead>
                <TableHead>School</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last Login</TableHead>
                <TableHead>Permissions</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAdmins.map((admin) => (
                <TableRow key={admin.id}>
                  <TableCell>
                    <div>
                      <div className="font-medium">{admin.displayName}</div>
                      <div className="text-sm text-muted-foreground">{admin.email}</div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">
                      <div>{admin.schoolName}</div>
                      <div className="text-muted-foreground">{admin.schoolId}</div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={getRoleBadgeVariant(admin.role)}>
                      {admin.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={getStatusBadgeVariant(admin.status)}>
                      {admin.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">
                      {admin.lastLogin 
                        ? admin.lastLogin.toLocaleDateString()
                        : 'Never'
                      }
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">
                      {admin.permissions?.length || 0} permissions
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
                        <DropdownMenuItem onClick={() => handleResetPassword(admin.id)}>
                          <Key className="mr-2 h-4 w-4" />
                          Reset Password
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleToggleStatus(admin.id)}>
                          {admin.status === 'active' ? (
                            <>
                              <ShieldX className="mr-2 h-4 w-4" />
                              Disable User
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="mr-2 h-4 w-4" />
                              Enable User
                            </>
                          )}
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <Mail className="mr-2 h-4 w-4" />
                          Send Email
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <Shield className="mr-2 h-4 w-4" />
                          Edit Permissions
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {filteredAdmins.length === 0 && !loading && (
          <div className="text-center py-8 text-muted-foreground">
            No administrators found matching your criteria.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
