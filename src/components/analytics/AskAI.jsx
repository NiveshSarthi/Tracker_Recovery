import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Sparkles, Send, Loader2 } from 'lucide-react';

export default function AskAI({ leads, activities, fbPages, users, dateRange }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);
  const [recentQuestions] = useState([
    'Why are conversions down this week?',
    'Which Facebook campaign should we scale?',
    'Who are my top 3 performing sales reps?',
    'What is the best time to contact leads?',
    'Which lead source has the highest ROI?'
  ]);

  const handleAsk = async (q = question) => {
    if (!q.trim()) return;
    
    setLoading(true);
    setAnswer('');
    
    try {
      // Prepare context data
      const totalLeads = leads.length;
      const converted = leads.filter(l => l.status === 'closed_won').length;
      const conversionRate = ((converted / totalLeads) * 100).toFixed(1);
      
      const sourceData = {};
      leads.forEach(l => {
        sourceData[l.lead_source] = (sourceData[l.lead_source] || 0) + 1;
      });

      const teamData = users.map(user => {
        const userLeads = leads.filter(l => l.assigned_to === user.email);
        const userConverted = userLeads.filter(l => l.status === 'closed_won').length;
        return {
          name: user.full_name || user.email,
          leads: userLeads.length,
          converted: userConverted,
          rate: userLeads.length > 0 ? ((userConverted / userLeads.length) * 100).toFixed(1) : 0
        };
      }).filter(u => u.leads > 0);

      const prompt = `You are an expert CRM analytics consultant. Answer this specific question using the data provided:

QUESTION: ${q}

AVAILABLE DATA:
Period: ${new Date(dateRange.start).toLocaleDateString()} to ${new Date(dateRange.end).toLocaleDateString()}
Total Leads: ${totalLeads}
Conversions: ${converted} (${conversionRate}% rate)
Activities: ${activities.length}
Lead Sources: ${JSON.stringify(sourceData)}
Facebook Pages: ${fbPages.length} connected
Team: ${teamData.length} active members

Top Performers:
${teamData.sort((a, b) => parseFloat(b.rate) - parseFloat(a.rate)).slice(0, 3).map((u, i) => 
  `${i+1}. ${u.name}: ${u.rate}% (${u.leads} leads, ${u.converted} closed)`
).join('\n')}

Provide a clear, specific, data-driven answer in 2-3 sentences. Include specific numbers and actionable insights.`;

      const response = await base44.integrations.Core.InvokeLLM({
        prompt,
        add_context_from_internet: false
      });

      setAnswer(response);
      setQuestion('');
    } catch (error) {
      console.error('Ask AI failed:', error);
      setAnswer('I apologize, but I encountered an error processing your question. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-indigo-50">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <Sparkles className="w-6 h-6 text-purple-600" />
          Ask AI Anything
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input
            placeholder="Ask a question about your data..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAsk()}
            disabled={loading}
            className="flex-1"
          />
          <Button
            onClick={() => handleAsk()}
            disabled={!question.trim() || loading}
            className="bg-purple-600 hover:bg-purple-700"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </div>

        {/* Quick Questions */}
        <div className="flex flex-wrap gap-2">
          {recentQuestions.map((q, idx) => (
            <Badge
              key={idx}
              variant="outline"
              className="cursor-pointer hover:bg-purple-100 transition-colors"
              onClick={() => handleAsk(q)}
            >
              {q}
            </Badge>
          ))}
        </div>

        {/* Answer */}
        {answer && (
          <div className="bg-white rounded-lg p-4 border-l-4 border-l-purple-500">
            <div className="flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-purple-600 mt-0.5 flex-shrink-0" />
              <p className="text-slate-700 leading-relaxed">{answer}</p>
            </div>
          </div>
        )}

        {loading && (
          <div className="bg-white rounded-lg p-4 border-l-4 border-l-purple-500">
            <div className="flex items-center gap-3 text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Analyzing your data...</span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}