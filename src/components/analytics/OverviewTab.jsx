import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { TrendingUp, TrendingDown, Users, Target, DollarSign, Zap, AlertCircle, Sparkles } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#3b82f6'];

export default function OverviewTab({ leads, activities, fbPages, dateRange, isLoading }) {
  const [aiInsight, setAiInsight] = useState('');
  const [insightLoading, setInsightLoading] = useState(false);

  useEffect(() => {
    generateAIInsight();
  }, [leads, activities]);

  const generateAIInsight = async () => {
    if (leads.length === 0) return;
    
    setInsightLoading(true);
    try {
      const totalLeads = leads.length;
      const converted = leads.filter(l => l.status === 'closed_won').length;
      const newLeads = leads.filter(l => l.status === 'new').length;
      const contacted = leads.filter(l => l.contact_status === 'connected').length;
      
      const sourceCounts = {};
      leads.forEach(l => {
        sourceCounts[l.lead_source] = (sourceCounts[l.lead_source] || 0) + 1;
      });

      const prompt = `Analyze this weekly CRM performance data and provide a 2-3 sentence executive summary with key insights:

Total Leads: ${totalLeads}
New Leads: ${newLeads}
Contacted: ${contacted}
Conversions: ${converted}
Conversion Rate: ${((converted/totalLeads)*100).toFixed(1)}%
Lead Sources: ${JSON.stringify(sourceCounts)}
Sales Activities: ${activities.length}

Focus on trends, concerns, and actionable recommendations.`;

      const response = await base44.integrations.Core.InvokeLLM({
        prompt,
        add_context_from_internet: false
      });

      setAiInsight(response);
    } catch (error) {
      console.error('AI insight generation failed:', error);
      setAiInsight('Unable to generate AI insights at this time.');
    } finally {
      setInsightLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-4 gap-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      </div>
    );
  }

  // Calculate metrics
  const totalLeads = leads.length;
  const newLeads = leads.filter(l => l.status === 'new').length;
  const contacted = leads.filter(l => l.contact_status === 'connected').length;
  const converted = leads.filter(l => l.status === 'closed_won').length;
  const conversionRate = totalLeads > 0 ? ((converted / totalLeads) * 100).toFixed(1) : 0;
  const contactRate = totalLeads > 0 ? ((contacted / totalLeads) * 100).toFixed(1) : 0;

  // Lead source breakdown
  const sourceData = {};
  leads.forEach(lead => {
    const source = lead.lead_source || 'unknown';
    sourceData[source] = (sourceData[source] || 0) + 1;
  });

  const pieData = Object.entries(sourceData).map(([name, value]) => ({ name, value }));

  // Conversion funnel
  const funnelData = [
    { stage: 'Total Leads', count: totalLeads },
    { stage: 'Contacted', count: contacted },
    { stage: 'Qualified', count: leads.filter(l => l.status === 'qualified').length },
    { stage: 'Proposal', count: leads.filter(l => l.status === 'proposal').length },
    { stage: 'Converted', count: converted }
  ];

  // Hot/Warm/Cold split
  const temperatureData = [
    { name: 'Hot', value: leads.filter(l => l.lead_temperature === 'hot').length },
    { name: 'Warm', value: leads.filter(l => l.lead_temperature === 'warm').length },
    { name: 'Cold', value: leads.filter(l => l.lead_temperature === 'cold' || l.is_cold).length }
  ];

  return (
    <div className="space-y-6">
      {/* AI-Generated Summary */}
      <Card className="border-l-4 border-l-purple-500">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="w-5 h-5 text-purple-600" />
            AI Executive Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          {insightLoading ? (
            <div className="flex items-center gap-2 text-slate-500">
              <Zap className="w-4 h-4 animate-pulse" />
              Analyzing data...
            </div>
          ) : (
            <p className="text-slate-700 leading-relaxed">{aiInsight}</p>
          )}
        </CardContent>
      </Card>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
              <Users className="w-4 h-4" />
              Total Leads
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-900">{totalLeads}</div>
            <p className="text-xs text-slate-500 mt-1">
              {newLeads} new this period
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
              <Target className="w-4 h-4" />
              Contact Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-blue-600">{contactRate}%</div>
            <p className="text-xs text-slate-500 mt-1">
              {contacted} leads contacted
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              Conversion Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">{conversionRate}%</div>
            <p className="text-xs text-slate-500 mt-1">
              {converted} conversions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
              <Zap className="w-4 h-4" />
              Activities
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-purple-600">{activities.length}</div>
            <p className="text-xs text-slate-500 mt-1">
              Sales activities logged
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Conversion Funnel</CardTitle>
            <CardDescription>Lead progression through stages</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={funnelData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="stage" angle={-15} textAnchor="end" height={80} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#6366f1" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Lead Sources</CardTitle>
            <CardDescription>Distribution by channel</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Lead Temperature</CardTitle>
            <CardDescription>Hot, warm, and cold leads</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={temperatureData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" fill="#f59e0b" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Best & Worst Channels</CardTitle>
            <CardDescription>Performance by lead source</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(sourceData)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([source, count]) => {
                  const converted = leads.filter(l => l.lead_source === source && l.status === 'closed_won').length;
                  const rate = count > 0 ? ((converted / count) * 100).toFixed(1) : 0;
                  return (
                    <div key={source} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                      <div>
                        <div className="font-medium capitalize">{source}</div>
                        <div className="text-xs text-slate-500">{count} leads</div>
                      </div>
                      <Badge variant={rate > 10 ? 'default' : 'secondary'}>
                        {rate}% conversion
                      </Badge>
                    </div>
                  );
                })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}