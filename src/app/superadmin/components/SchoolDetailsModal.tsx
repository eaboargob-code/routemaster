"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  Building2, 
  MapPin, 
  Phone, 
  Mail, 
  User, 
  Users, 
  Bus, 
  Route,
  Calendar,
  Activity,
  Settings
} from "lucide-react";
import { getSchoolProfile, getSchoolLocation, setSchoolProfile, setSchoolLocation } from "@/lib/superadmin/firestore";
import { toast } from "@/hooks/use-toast";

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
  principalEmail?: string;
  status: 'active' | 'inactive' | 'setup';
  studentCount: number;
  busCount: number;
  routeCount: number;
  createdAt?: any;
  lastActivity?: any;
  description?: string;
  website?: string;
}

interface SchoolDetailsModalProps {
  school?: School | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (school: Partial<School>) => void;
  mode: 'view' | 'create' | 'edit';
}

export function SchoolDetailsModal({ school, isOpen, onClose, onSave, mode }: SchoolDetailsModalProps) {
  const [formData, setFormData] = useState<Partial<School>>({
    name: '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
    phone: '',
    email: '',
    principalName: '',
    principalEmail: '',
    status: 'setup',
    description: '',
    website: ''
  });
  const [newSchoolId, setNewSchoolId] = useState<string>('');

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const loadDetails = async () => {
      if (school && mode !== 'create') {
        try {
          setLoading(true);
          // Base school fields from props
          let merged: Partial<School> = { ...school };
          // Load profile and location docs
          const [profile, location] = await Promise.all([
            getSchoolProfile(school.id),
            getSchoolLocation(school.id)
          ]);
          if (profile) {
            merged = {
              ...merged,
              name: profile.name ?? merged.name,
              address: profile.address ?? merged.address,
              city: profile.city ?? merged.city,
              state: profile.state ?? merged.state,
              zipCode: profile.zip ?? merged.zipCode,
              phone: profile.phone ?? merged.phone,
              email: profile.email ?? merged.email,
              principalName: profile.principalName ?? merged.principalName,
              principalEmail: profile.principalEmail ?? merged.principalEmail,
              description: profile.description ?? merged.description,
              website: profile.website ?? merged.website,
            };
          }
          if (location) {
            // Location can be displayed/edited via address fields; keep as-is for now
            // Optionally merge formattedAddress to description
            if (location.formattedAddress && !merged.address) {
              merged.address = location.formattedAddress;
            }
          }
          setFormData(merged);
        } catch (err) {
          console.error("Failed to load school details", err);
          toast({ title: "Failed to load details", description: String(err), variant: "destructive" });
          setFormData(school);
        } finally {
          setLoading(false);
        }
      } else {
        setFormData({
          name: '',
          address: '',
          city: '',
          state: '',
          zipCode: '',
          phone: '',
          email: '',
          principalName: '',
          principalEmail: '',
          status: 'setup',
          description: '',
          website: ''
        });
        setNewSchoolId('');
      }
    };
    loadDetails();
  }, [school, mode, isOpen]);

  const handleSave = async () => {
    setLoading(true);
    try {
      if (school?.id) {
        // Persist profile and location documents
        const profile = {
          name: formData.name,
          address: formData.address,
          city: formData.city,
          state: formData.state,
          zip: formData.zipCode,
          description: formData.description,
          website: formData.website,
          phone: formData.phone,
          email: formData.email,
          principalName: formData.principalName,
          principalEmail: formData.principalEmail,
        };
        const location = {
          formattedAddress: formData.address,
        };
        await Promise.all([
          setSchoolProfile(school.id, profile),
          setSchoolLocation(school.id, location),
        ]);
        toast({ title: "Saved", description: "School details updated." });
      } else {
        // Delegate create to parent if in create mode
        await onSave({ id: newSchoolId.trim(), ...formData });
        toast({ title: "Created", description: "School created." });
      }
      onClose();
    } catch (error) {
      console.error('Error saving school:', error);
      toast({ title: "Save failed", description: String(error), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const isViewMode = mode === 'view';
  const isCreateMode = mode === 'create';

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "active": return "default";
      case "inactive": return "secondary";
      case "setup": return "outline";
      default: return "outline";
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            {isCreateMode ? 'Create New School' : isViewMode ? 'School Details' : 'Edit School'}
          </DialogTitle>
          <DialogDescription>
            {isCreateMode 
              ? 'Add a new school to the system with all necessary details.'
              : isViewMode 
                ? 'View school information and statistics.'
                : 'Update school information and settings.'
            }
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="basic" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="basic">Basic Info</TabsTrigger>
            <TabsTrigger value="contact">Contact & Admin</TabsTrigger>
            <TabsTrigger value="stats" disabled={isCreateMode}>Statistics</TabsTrigger>
          </TabsList>

          <TabsContent value="basic" className="space-y-4">
            {isCreateMode && (
              <div className="space-y-2">
                <Label htmlFor="schoolId">School ID *</Label>
                <Input
                  id="schoolId"
                  value={newSchoolId}
                  onChange={(e) => setNewSchoolId(e.target.value.toUpperCase())}
                  placeholder="e.g., TRP002"
                  disabled={isViewMode}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">School Name *</Label>
                <Input
                  id="name"
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter school name"
                  disabled={isViewMode}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <Select 
                  value={formData.status} 
                  onValueChange={(value) => setFormData({ ...formData, status: value as any })}
                  disabled={isViewMode}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="setup">Setup</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Address *</Label>
              <Input
                id="address"
                value={formData.address || ''}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Street address"
                disabled={isViewMode}
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="city">City *</Label>
                <Input
                  id="city"
                  value={formData.city || ''}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  placeholder="City"
                  disabled={isViewMode}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="state">State *</Label>
                <Input
                  id="state"
                  value={formData.state || ''}
                  onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  placeholder="State"
                  disabled={isViewMode}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="zipCode">ZIP Code *</Label>
                <Input
                  id="zipCode"
                  value={formData.zipCode || ''}
                  onChange={(e) => setFormData({ ...formData, zipCode: e.target.value })}
                  placeholder="ZIP Code"
                  disabled={isViewMode}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="School description or notes"
                disabled={isViewMode}
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="website">Website</Label>
              <Input
                id="website"
                value={formData.website || ''}
                onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                placeholder="https://school-website.com"
                disabled={isViewMode}
              />
            </div>
          </TabsContent>

          <TabsContent value="contact" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="phone">School Phone</Label>
                <Input
                  id="phone"
                  value={formData.phone || ''}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="(555) 123-4567"
                  disabled={isViewMode}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">School Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email || ''}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="admin@school.edu"
                  disabled={isViewMode}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="principalName">Principal Name</Label>
                <Input
                  id="principalName"
                  value={formData.principalName || ''}
                  onChange={(e) => setFormData({ ...formData, principalName: e.target.value })}
                  placeholder="Dr. Jane Smith"
                  disabled={isViewMode}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="principalEmail">Principal Email</Label>
                <Input
                  id="principalEmail"
                  type="email"
                  value={formData.principalEmail || ''}
                  onChange={(e) => setFormData({ ...formData, principalEmail: e.target.value })}
                  placeholder="principal@school.edu"
                  disabled={isViewMode}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="stats" className="space-y-4">
            {school && (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Students</CardTitle>
                    <Users className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{school.studentCount?.toLocaleString() || 0}</div>
                    <p className="text-xs text-muted-foreground">Enrolled students</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Buses</CardTitle>
                    <Bus className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{school.busCount || 0}</div>
                    <p className="text-xs text-muted-foreground">Active buses</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Routes</CardTitle>
                    <Route className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{school.routeCount || 0}</div>
                    <p className="text-xs text-muted-foreground">Active routes</p>
                  </CardContent>
                </Card>

                <Card className="md:col-span-2 lg:col-span-3">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Activity className="h-5 w-5" />
                      School Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="flex items-center gap-2">
                        <Badge variant={getStatusBadgeVariant(school.status)}>
                          {school.status}
                        </Badge>
                        <span className="text-sm text-muted-foreground">Current Status</span>
                      </div>
                      {school.createdAt && (
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-muted-foreground" />
                          <span className="text-sm">Created: {new Date(school.createdAt).toLocaleDateString()}</span>
                        </div>
                      )}
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-muted-foreground" />
                          <span>{school.address}, {school.city}, {school.state} {school.zipCode}</span>
                        </div>
                        {school.phone && (
                          <div className="flex items-center gap-2">
                            <Phone className="h-4 w-4 text-muted-foreground" />
                            <span>{school.phone}</span>
                          </div>
                        )}
                        {school.email && (
                          <div className="flex items-center gap-2">
                            <Mail className="h-4 w-4 text-muted-foreground" />
                            <span>{school.email}</span>
                          </div>
                        )}
                      </div>
                      <div className="space-y-2">
                        {school.principalName && (
                          <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-muted-foreground" />
                            <span>{school.principalName}</span>
                          </div>
                        )}
                        {school.principalEmail && (
                          <div className="flex items-center gap-2">
                            <Mail className="h-4 w-4 text-muted-foreground" />
                            <span>{school.principalEmail}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {!isViewMode && (
            <Button onClick={handleSave} disabled={loading}>
              {loading ? 'Saving...' : isCreateMode ? 'Create School' : 'Save Changes'}
            </Button>
          )}
          {isViewMode && (
            <Button onClick={() => window.open(`/admin/schools/${school?.id}`, '_blank')}>
              Open School Portal
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
