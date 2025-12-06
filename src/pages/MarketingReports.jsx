import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { format, subDays, startOfMonth, endOfMonth, isWithinInterval, parseISO } from 'date-fns';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line, AreaChart, Area
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Download, Filter, TrendingUp, DollarSign, Eye, MousePointerClick, 
  Share2, Calendar as CalendarIcon, Plus
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { toast } from 'sonner';
import LogAnalyticsDialog from '@/components/marketing/LogAnalyticsDialog';

// Helper to download CSV
const downloadCSV = (data, filename) => {
  if (!data || !data.length) return;
  const headers = Object.keys(data[0]).join(',');
  const rows = data.map(obj => Object.values(obj).join(','));
  const csvContent = "data:text/csv;charset=utf-8," + [headers, ...rows].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export default function MarketingReports() {
  const [dateRange, setDateRange] = useState({
    from: subDays(new Date(), 30),
    to: new Date()
  });
  const [selectedPlatform, setSelectedPlatform] = useState('all');
  const [selectedCampaign, setSelectedCampaign] = useState('all');
  const [isLogOpen, setIsLogOpen] = useState(false);

  // Fetch Tasks
  const { data: tasks = [] } = useQuery({
    queryKey: ['marketing-tasks'],
    queryFn: () => base44.entities.MarketingTask.list(),
  });

  // Fetch Analytics History
  const { data: analytics = [] } = useQuery({
    queryKey: ['marketing-analytics'],
    queryFn: () => base44.entities.MarketingAnalytics.list('-date', 1000), // Get reasonable amount
  });

  // Filter Data
  const filteredData = useMemo(() => {
    let filteredAnalytics = analytics.filter(item => {
      const date = parseISO(item.date);
      const inDateRange = isWithinInterval(date, { start: dateRange.from, end: dateRange.to });
      
      const task = tasks.find(t => t.id === item.task_id);
      const matchesPlatform = selectedPlatform === 'all' || (task?.platforms || []).includes(selectedPlatform);
      const matchesCampaign = selectedCampaign === 'all' || task?.id === selectedCampaign;

      return inDateRange && matchesPlatform && matchesCampaign;
    });

    // Aggregate by Date
    const aggregatedByDate = filteredAnalytics.reduce((acc, curr) => {
      const date = curr.date;
      if (!acc[date]) {
        acc[date] = { date, views: 0, likes: 0, shares: 0, ctr: 0, spend: 0, count: 0 };
      }
      acc[date].views += curr.views || 0;
      acc[date].likes += curr.likes || 0;
      acc[date].shares += curr.shares || 0;
      acc[date].spend += curr.spend || 0;
      // Weighted CTR average is hard without impressions, simplified average:
      acc[date].ctr += curr.ctr || 0;
      acc[date].count += 1;
      return acc;
    }, {});

    return Object.values(aggregatedByDate)
      .map(d => ({ ...d, ctr: d.count ? Number((d.ctr / d.count).toFixed(2)) : 0 }))
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }, [analytics, tasks, dateRange, selectedPlatform, selectedCampaign]);

  // Aggregate Totals
  const totals = useMemo(() => {
    return filteredData.reduce((acc, curr) => ({
      views: acc.views + curr.views,
      likes: acc.likes + curr.likes,
      shares: acc.shares + curr.shares,
      spend: acc.spend + curr.spend,
      ctr: acc.ctr + curr.ctr // Sum for now, avg later
    }), { views: 0, likes: 0, shares: 0, spend: 0, ctr: 0 });
  }, [filteredData]);
  
  const avgCtr = filteredData.length ? (totals.ctr / filteredData.length).toFixed(2) : 0;

  // Export Handlers
  const handleExportPDF = () => {
    const doc = new jsPDF();
    
    doc.setFontSize(20);
    doc.text('Marketing Campaign Report', 20, 20);
    
    doc.setFontSize(12);
    doc.text(`Period: ${format(dateRange.from, 'MMM d, yyyy')} - ${format(dateRange.to, 'MMM d, yyyy')}`, 20, 30);
    
    doc.setFontSize(14);
    doc.text('Summary', 20, 45);
    doc.setFontSize(10);
    doc.text(`Total Views: ${totals.views.toLocaleString()}`, 20, 55);
    doc.text(`Total Engagement: ${totals.likes.toLocaleString()}`, 20, 60);
    doc.text(`Total Spend: $${totals.spend.toLocaleString()}`, 20, 65);
    doc.text(`Avg CTR: ${avgCtr}%`, 20, 70);

    // Simple table
    let y = 85;
    doc.setFontSize(12);
    doc.text('Daily Breakdown', 20, y);
    y += 10;
    
    filteredData.forEach((row, index) => {
       if (y > 270) { doc.addPage(); y = 20; }
       doc.setFontSize(10);
       doc.text(`${row.date}: ${row.views} views, $${row.spend} spend, ${row.ctr}% CTR`, 20, y);
       y += 7;
    });

    doc.save('marketing_report.pdf');
    toast.success('PDF Report exported');
  };

  const handleExportCSV = () => {
    downloadCSV(filteredData, 'marketing_analytics.csv');
    toast.success('CSV Report exported');
  };

  return (
    <div className="flex-1 p-6 space-y-6 bg-slate-50/50 min-h-screen">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Campaign Analytics</h1>
          <p className="text-slate-500">Track performance metrics, budget spend, and engagement trends.</p>
        </div>
        <div className="flex items-center gap-2">
           <Button variant="outline" onClick={() => setIsLogOpen(true)}>
             <Plus className="w-4 h-4 mr-2" /> Log Data
           </Button>
           <Button variant="outline" onClick={handleExportCSV}>
             <Download className="w-4 h-4 mr-2" /> CSV
           </Button>
           <Button onClick={handleExportPDF} className="bg-indigo-600">
             <Download className="w-4 h-4 mr-2" /> PDF Report
           </Button>
        </div>
      </div>

      <LogAnalyticsDialog 
        open={isLogOpen} 
        onOpenChange={setIsLogOpen} 
        tasks={tasks} 
      />

      {/* Filters */}
      <Card>
        <CardContent className="p-4 flex flex-wrap gap-4 items-center">
            <div className="flex items-center gap-2 border rounded-md px-3 py-2 bg-white">
                <CalendarIcon className="w-4 h-4 text-slate-400" />
                <input 
                   type="date" 
                   value={format(dateRange.from, 'yyyy-MM-dd')}
                   onChange={(e) => setDateRange(prev => ({ ...prev, from: parseISO(e.target.value) }))}
                   className="text-sm outline-none"
                />
                <span className="text-slate-400">-</span>
                <input 
                   type="date" 
                   value={format(dateRange.to, 'yyyy-MM-dd')}
                   onChange={(e) => setDateRange(prev => ({ ...prev, to: parseISO(e.target.value) }))}
                   className="text-sm outline-none"
                />
            </div>

            <Select value={selectedPlatform} onValueChange={setSelectedPlatform}>
                <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Platform" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Platforms</SelectItem>
                    <SelectItem value="YouTube">YouTube</SelectItem>
                    <SelectItem value="Instagram">Instagram</SelectItem>
                    <SelectItem value="Facebook">Facebook</SelectItem>
                    <SelectItem value="TikTok">TikTok</SelectItem>
                    <SelectItem value="LinkedIn">LinkedIn</SelectItem>
                </SelectContent>
            </Select>

            <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
                <SelectTrigger className="w-[240px]">
                    <SelectValue placeholder="Campaign" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">All Campaigns</SelectItem>
                    {tasks.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.campaign_name}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
            
            <Button variant="ghost" onClick={() => {
                setDateRange({ from: subDays(new Date(), 30), to: new Date() });
                setSelectedPlatform('all');
                setSelectedCampaign('all');
            }}>
                Reset
            </Button>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Views</CardTitle>
              <Eye className="h-4 w-4 text-slate-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totals.views.toLocaleString()}</div>
              <p className="text-xs text-slate-500">Video & Page views</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Engagement</CardTitle>
              <TrendingUp className="h-4 w-4 text-slate-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totals.likes.toLocaleString()}</div>
              <p className="text-xs text-slate-500">Likes & Shares</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Avg CTR</CardTitle>
              <MousePointerClick className="h-4 w-4 text-slate-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{avgCtr}%</div>
              <p className="text-xs text-slate-500">Click Through Rate</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Spend</CardTitle>
              <DollarSign className="h-4 w-4 text-slate-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">${totals.spend.toLocaleString()}</div>
              <p className="text-xs text-slate-500">Budget utilized</p>
            </CardContent>
          </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="col-span-1 lg:col-span-2">
              <CardHeader>
                  <CardTitle>Performance Trends</CardTitle>
                  <CardDescription>Views and Engagement over time</CardDescription>
              </CardHeader>
              <CardContent>
                  <div className="h-[350px]">
                      <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={filteredData}>
                              <defs>
                                  <linearGradient id="colorViews" x1="0" y1="0" x2="0" y2="1">
                                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.8}/>
                                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                                  </linearGradient>
                                  <linearGradient id="colorLikes" x1="0" y1="0" x2="0" y2="1">
                                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/>
                                      <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                                  </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} />
                              <XAxis 
                                dataKey="date" 
                                tickFormatter={(date) => format(parseISO(date), 'MMM d')}
                                minTickGap={30}
                              />
                              <YAxis />
                              <Tooltip 
                                labelFormatter={(date) => format(parseISO(date), 'MMM d, yyyy')}
                                contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                              />
                              <Legend />
                              <Area type="monotone" dataKey="views" stroke="#6366f1" fillOpacity={1} fill="url(#colorViews)" name="Views" />
                              <Area type="monotone" dataKey="likes" stroke="#10b981" fillOpacity={1} fill="url(#colorLikes)" name="Engagement" />
                          </AreaChart>
                      </ResponsiveContainer>
                  </div>
              </CardContent>
          </Card>

          <Card>
              <CardHeader>
                  <CardTitle>Budget vs Spend</CardTitle>
                  <CardDescription>Daily spending Analysis</CardDescription>
              </CardHeader>
              <CardContent>
                   <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={filteredData}>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} />
                              <XAxis 
                                dataKey="date" 
                                tickFormatter={(date) => format(parseISO(date), 'MMM d')}
                              />
                              <YAxis prefix="$" />
                              <Tooltip 
                                formatter={(value) => [`$${value}`, 'Spend']}
                                labelFormatter={(date) => format(parseISO(date), 'MMM d, yyyy')}
                              />
                              <Bar dataKey="spend" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Spend ($)" />
                          </BarChart>
                      </ResponsiveContainer>
                   </div>
              </CardContent>
          </Card>

          <Card>
              <CardHeader>
                  <CardTitle>CTR Trends</CardTitle>
                  <CardDescription>Click-Through Rate (%) Performance</CardDescription>
              </CardHeader>
              <CardContent>
                   <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={filteredData}>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} />
                              <XAxis 
                                dataKey="date" 
                                tickFormatter={(date) => format(parseISO(date), 'MMM d')}
                              />
                              <YAxis unit="%" />
                              <Tooltip 
                                formatter={(value) => [`${value}%`, 'CTR']}
                                labelFormatter={(date) => format(parseISO(date), 'MMM d, yyyy')}
                              />
                              <Line type="monotone" dataKey="ctr" stroke="#ec4899" strokeWidth={2} dot={false} name="CTR (%)" />
                          </LineChart>
                      </ResponsiveContainer>
                   </div>
              </CardContent>
          </Card>
      </div>
    </div>
  );
}