"use client";

import React, { useState, useEffect } from 'react';
import { getSchoolsSummary } from "@/lib/superadmin/functions";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { 
  Building2, 
  Search, 
  Filter, 
  Plus, 
  MoreHorizontal,
  Users,
  Bus,
  Route,
  MapPin,
  Calendar,
  TrendingUp,
  Eye,
  Pencil,
  Trash2
} from "lucide-react";
import { canPerformSuperAdminWrites } from "@/lib/roles";
import { useProfile } from "@/lib/useProfileSimple";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SchoolDetailsModal } from "../components/SchoolDetailsModal";
import { db } from "@/lib/firebase";
import { collection, doc, getDocs, setDoc, deleteDoc, writeBatch, serverTimestamp } from "firebase/firestore";
import { setSchoolProfile, setSchoolLocation } from "@/lib/superadmin/firestore";

interface School {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  phone?: string;
  email?: string;
  principalName?: string;
  status: 'active' | 'inactive' | 'setup';
  studentCount: number;
  busCount: number;
  routeCount: number;
  createdAt?: any;
  lastActivity?: any;
}

export default function SchoolManagement(): JSX.Element {
  const { profile } = useProfile();
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"view" | "create" | "edit">("view");
  const [selectedSchool, setSelectedSchool] = useState<School | null>(null);

  const canWrite = canPerformSuperAdminWrites(profile);

  useEffect(() => {
    const fetchSchools = async () => {
      try {
        setLoading(true);
        const res = await getSchoolsSummary();
        if (res.ok && res.schools) {
          const schoolsData: School[] = res.schools.map((s) => ({
            id: s.id,
            name: s.name || s.id,
            address: s.address || "",
            city: s.city || "",
            state: s.state || "",
            zipCode: s.zipCode || "",
            phone: s.phone || "",
            email: s.email || "",
            principalName: s.principalName || "Not assigned",
            status: (s.status as any) || "active",
            studentCount: Number(s.studentCount) || 0,
            busCount: Number(s.busCount) || 0,
            routeCount: Number(s.routeCount) || 0,
            createdAt: s.createdAt,
            lastActivity: s.lastActivity,
          }));
          setSchools(schoolsData);
        } else {
          setSchools([]);
          toast({ title: "Failed to fetch schools", description: res.error || "Unknown error", variant: "destructive" });
        }
      } catch (error) {
        console.error("Error fetching schools:", error);
        toast({
          title: "Failed to fetch schools",
          description: String(error),
          variant: "destructive",
        });
        setSchools([]);
      } finally {
        setLoading(false);
      }
    };

    fetchSchools();
  }, []);

  const filteredSchools = schools.filter(school => {
    const matchesSearch = 
      school.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      school.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
      school.principalName?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = statusFilter === "all" || school.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "active": return "default";
      case "inactive": return "secondary";
      case "setup": return "outline";
      default: return "outline";
    }
  };

  const openCreateModal = () => {
    setSelectedSchool(null);
    setModalMode("create");
    setModalOpen(true);
  };

  const openViewModal = (school: School) => {
    setSelectedSchool(school);
    setModalMode("view");
    setModalOpen(true);
  };

  const openEditModal = (school: School) => {
    setSelectedSchool(school);
    setModalMode("edit");
    setModalOpen(true);
  };

  async function refreshSchools() {
    try {
      setLoading(true);
      const res = await getSchoolsSummary();
      if (res.ok && res.schools) {
        const schoolsData: School[] = res.schools.map((s) => ({
          id: s.id,
          name: s.name || s.id,
          address: s.address || "",
          city: s.city || "",
          state: s.state || "",
          zipCode: s.zipCode || "",
          phone: s.phone || "",
          email: s.email || "",
          principalName: s.principalName || "Not assigned",
          status: (s.status as any) || "active",
          studentCount: Number(s.studentCount) || 0,
          busCount: Number(s.busCount) || 0,
          routeCount: Number(s.routeCount) || 0,
          createdAt: s.createdAt,
          lastActivity: s.lastActivity,
        }));
        setSchools(schoolsData);
      } else {
        setSchools([]);
      }
    } catch (e) {
      console.error("refreshSchools failed", e);
      setSchools([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateSchool(data: Partial<School> & { id?: string }) {
    try {
      const schoolId = (data.id || "").trim();
      if (!schoolId) {
        toast({ title: "School ID required", description: "Please enter a School ID (e.g., TRP002).", variant: "destructive" });
        return;
      }
      // Root school document
      const schoolRef = doc(db, "schools", schoolId);
      await setDoc(schoolRef, {
        name: data.name || schoolId,
        address: data.address || "",
        city: data.city || "",
        state: data.state || "",
        zipCode: data.zipCode || "",
        phone: data.phone || "",
        email: data.email || "",
        status: (data.status as any) || "setup",
        createdAt: serverTimestamp(),
        lastActivity: serverTimestamp(),
      }, { merge: true });

      // Config docs (profile/location)
      await setSchoolProfile(schoolId, {
        name: data.name,
        address: data.address,
        city: data.city,
        state: data.state,
        zip: data.zipCode,
        phone: data.phone,
        email: data.email,
        principalName: data.principalName,
        principalEmail: (data as any).principalEmail,
        description: (data as any).description,
        website: (data as any).website,
      });
      await setSchoolLocation(schoolId, {
        formattedAddress: data.address || "",
      });

      // Optional: ensure common subcollections exist by adding a placeholder doc and deleting it
      const subs = ["users", "buses", "routes", "students", "trips", "parentStudents"];
      for (const c of subs) {
        const placeholder = doc(collection(db, `schools/${schoolId}/${c}`));
        await setDoc(placeholder, { _placeholder: true, createdAt: serverTimestamp() });
        await deleteDoc(placeholder);
      }

      toast({ title: "School created", description: `${schoolId} initialized.` });
      await refreshSchools();
      setModalOpen(false);
    } catch (error: any) {
      console.error("createSchool failed", error);
      toast({ title: "Create failed", description: String(error?.message || error), variant: "destructive" });
    }
  }

  async function deleteSchool(schoolId: string) {
    try {
      // Delete known subcollections in batches
      const subcols = ["users", "buses", "routes", "students", "parentStudents", "config"];
      // Handle trips separately to remove nested passengers first
      const tripsRef = collection(db, `schools/${schoolId}/trips`);
      const tripsSnap = await getDocs(tripsRef);
      if (!tripsSnap.empty) {
        for (const tripDoc of tripsSnap.docs) {
          const passengersRef = collection(db, `schools/${schoolId}/trips/${tripDoc.id}/passengers`);
          const paxSnap = await getDocs(passengersRef);
          if (!paxSnap.empty) {
            const paxBatch = writeBatch(db);
            paxSnap.docs.forEach((d) => paxBatch.delete(d.ref));
            await paxBatch.commit();
          }
          await deleteDoc(tripDoc.ref);
        }
      }
      for (const c of subcols) {
        const collRef = collection(db, `schools/${schoolId}/${c}`);
        const snap = await getDocs(collRef);
        if (!snap.empty) {
          // Batch delete documents (non-recursive for nested levels like trips/events)
          const batch = writeBatch(db);
          snap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
      // Delete root school doc
      await deleteDoc(doc(db, "schools", schoolId));
      toast({ title: "School deleted", description: schoolId });
      await refreshSchools();
    } catch (error: any) {
      console.error("deleteSchool failed", error);
      toast({ title: "Delete failed", description: String(error?.message || error), variant: "destructive" });
    }
  }

  const totalStudents = schools.reduce((sum, school) => sum + (Number(school.studentCount) || 0), 0);
  const totalBuses = schools.reduce((sum, school) => sum + (Number(school.busCount) || 0), 0);
  const totalRoutes = schools.reduce((sum, school) => sum + (Number(school.routeCount) || 0), 0);
  const activeSchools = schools.filter(s => s.status === 'active').length;
  const avgStudentsPerSchool = activeSchools > 0 ? Math.round(totalStudents / activeSchools) : 0;
  const avgBusesPerSchool = activeSchools > 0 ? Math.round(totalBuses / activeSchools) : 0;
  const studentsPerBus = totalBuses > 0 ? Math.round(totalStudents / totalBuses) : 0;

  return (
      <>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
              <Building2 className="h-8 w-8" />
              School Management
            </h1>
            <p className="text-muted-foreground">
              Manage schools and their configurations
            </p>
          </div>
          {canWrite && (
            <Button onClick={openCreateModal}>
              <Plus className="mr-2 h-4 w-4" />
              Add School
            </Button>
          )}
        </div>

        {/* Summary Stats */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Schools</CardTitle>
              <Building2 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{schools.length}</div>
              <p className="text-xs text-muted-foreground">
                {activeSchools} active
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Students</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalStudents.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">
                Across all schools
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Buses</CardTitle>
              <Bus className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{Number.isFinite(totalBuses) ? totalBuses : 0}</div>
              <p className="text-xs text-muted-foreground">
                Fleet size
              </p>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Routes</CardTitle>
              <Route className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{Number.isFinite(totalRoutes) ? totalRoutes : 0}</div>
              <p className="text-xs text-muted-foreground">
                Active routes
              </p>
            </CardContent>
          </Card>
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
                    placeholder="Search schools..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8"
                  />
                </div>
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="setup">Setup</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Schools Table */}
        <Card>
          <CardHeader>
            <CardTitle>Schools ({filteredSchools.length})</CardTitle>
            <CardDescription>
              All schools in the system with their details and statistics
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>School</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Principal</TableHead>
                    <TableHead>Students</TableHead>
                    <TableHead>Buses</TableHead>
                    <TableHead>Routes</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSchools.map((school) => (
                    <TableRow key={school.id}>
                      <TableCell>
                        <div>
                          <div className="font-medium">{school.name}</div>
                          <div className="text-sm text-muted-foreground">{school.id}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <div className="flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {school.city}, {school.state}
                          </div>
                          <div className="text-muted-foreground">{school.zipCode}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          {school.principalName || "Not assigned"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">
                          {school.studentCount.toLocaleString()}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">
                          {school.busCount}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">
                          {school.routeCount}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getStatusBadgeVariant(school.status)}>
                          {school.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openViewModal(school)}>
                              <Eye className="mr-2 h-4 w-4" />
                              View details
                            </DropdownMenuItem>
                            {canWrite && (
                              <DropdownMenuItem onClick={() => openEditModal(school)}>
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit details
                              </DropdownMenuItem>
                            )}
                            {canWrite && (
                              <DropdownMenuItem onClick={() => deleteSchool(school.id)} className="text-red-600">
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete school
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Performance Insights */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Performance Insights
            </CardTitle>
            <CardDescription>
              Key metrics and trends across schools
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="text-center p-4 border rounded-lg">
                <div className="text-2xl font-bold text-green-600">
                  {avgStudentsPerSchool}
                </div>
                <div className="text-sm text-muted-foreground">
                  Avg Students per School
                </div>
              </div>
              <div className="text-center p-4 border rounded-lg">
                <div className="text-2xl font-bold text-blue-600">
                  {avgBusesPerSchool}
                </div>
                <div className="text-sm text-muted-foreground">
                  Avg Buses per School
                </div>
              </div>
              <div className="text-center p-4 border rounded-lg">
                <div className="text-2xl font-bold text-purple-600">
                  {studentsPerBus}
                </div>
                <div className="text-sm text-muted-foreground">
                  Students per Bus
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      
      <SchoolDetailsModal
        isOpen={modalOpen}
        mode={modalMode}
        school={selectedSchool}
        onClose={() => setModalOpen(false)}
        onSave={(data) => handleCreateSchool(data)}
      />
      </>
  );
}

// Render the details modal
function SchoolModalHost({ open, mode, school, onClose, onSave }: { open: boolean; mode: "view" | "create" | "edit"; school: any; onClose: () => void; onSave: (s: Partial<School>) => void }) {
  return (
    <SchoolDetailsModal
      isOpen={open}
      mode={mode}
      school={school}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
