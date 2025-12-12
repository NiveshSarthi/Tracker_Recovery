import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Users,
  CheckCircle,
  Clock,
  TrendingUp,
  Search,
  Filter,
  Home,
  Plus
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

export default function RELeadsDashboard() {
  const [user, setUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userData = await base44.auth.me();
        setUser(userData);
      } catch (e) {
        console.log('User not authenticated');
      }
    };
    fetchUser();
  }, []);

  const { data: leads = [], isLoading } = useQuery({
    queryKey: ['real-estate-leads'],
    queryFn: () => base44.entities.RealEstateLead.list('-created_date', 100),
    enabled: !!user,
  });

  const { data: campaigns = [] } = useQuery({
    queryKey: ['re-campaigns'],
    queryFn: () => base44.entities.RECampaign.list('-created_date'),
    enabled: !!user,
  });

  const stats = {
    total: leads.length,
    verified: leads.filter(l => l.verification_status === 'Verified').length,
    pending: leads.filter(l => l.verification_status === 'Pending').length,
    hot: leads.filter(l => l.lead_category === 'Hot').length,
  };

  const filteredLeads = leads.filter(lead =>
    lead.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    lead.phone?.includes(searchQuery) ||
    lead.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getStatusColor = (status) => {
    const colors = {
      'Pending': 'bg-yellow-100 text-yellow-700',
      'Verified': 'bg-green-100 text-green-700',
      'Not Reachable': 'bg-orange-100 text-orange-700',
      'Invalid Lead': 'bg-red-100 text-red-700',
      'Future Prospect': 'bg-blue-100 text-blue-700',
    };
    return colors[status] || 'bg-slate-100 text-slate-700';
  };

  const getCategoryColor = (category) => {
    const colors = {
      'Hot': 'bg-red-100 text-red-700',
      'Warm': 'bg-orange-100 text-orange-700',
      'Cold': 'bg-blue-100 text-blue-700',
      'Unclassified': 'bg-slate-100 text-slate-700',
    };
    return colors[category] || 'bg-slate-100 text-slate-700';
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
            <Home className="w-8 h-8 text-blue-600" />
            Real Estate Leads
          </h1>
          <p className="text-slate-500 mt-1">Lead Management Dashboard</p>
        </div>
        <Link to={createPageUrl('RELeadCapture')}>
          <Button className="bg-blue-600 hover:bg-blue-700">
            <Plus className="w-4 h-4 mr-2" />
            Add Lead
          </Button>
        </Link>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium opacity-90">Total Leads</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{stats.total}</div>
              <Users className="w-8 h-8 opacity-80" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-500 to-green-600 text-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium opacity-90">Verified</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{stats.verified}</div>
              <CheckCircle className="w-8 h-8 opacity-80" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-yellow-500 to-yellow-600 text-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium opacity-90">Pending</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{stats.pending}</div>
              <Clock className="w-8 h-8 opacity-80" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-red-500 to-red-600 text-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium opacity-90">Hot Leads</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{stats.hot}</div>
              <TrendingUp className="w-8 h-8 opacity-80" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Search by name, phone, or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button variant="outline">
          <Filter className="w-4 h-4 mr-2" />
          Filters
        </Button>
      </div>

      {/* Leads Table */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Leads</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b">
                <tr className="text-left">
                  <th className="pb-3 font-medium text-slate-600">Name</th>
                  <th className="pb-3 font-medium text-slate-600">Phone</th>
                  <th className="pb-3 font-medium text-slate-600">Property Type</th>
                  <th className="pb-3 font-medium text-slate-600">Budget</th>
                  <th className="pb-3 font-medium text-slate-600">Source</th>
                  <th className="pb-3 font-medium text-slate-600">Status</th>
                  <th className="pb-3 font-medium text-slate-600">Category</th>
                  <th className="pb-3 font-medium text-slate-600">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredLeads.slice(0, 20).map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50">
                    <td className="py-3 font-medium text-slate-900">{lead.name}</td>
                    <td className="py-3 text-slate-600">{lead.phone}</td>
                    <td className="py-3 text-slate-600">{lead.property_type || '-'}</td>
                    <td className="py-3 text-slate-600">{lead.budget || '-'}</td>
                    <td className="py-3 text-slate-600">{lead.lead_source}</td>
                    <td className="py-3">
                      <Badge className={getStatusColor(lead.verification_status)}>
                        {lead.verification_status}
                      </Badge>
                    </td>
                    <td className="py-3">
                      <Badge className={getCategoryColor(lead.lead_category)}>
                        {lead.lead_category}
                      </Badge>
                    </td>
                    <td className="py-3 text-slate-600">{lead.stage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}