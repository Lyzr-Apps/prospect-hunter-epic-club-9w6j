'use client'

import React, { useState, useCallback, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { FiHome, FiInbox, FiColumns, FiSettings, FiSend, FiSearch, FiCheck, FiX, FiChevronDown, FiChevronUp, FiMail, FiClock, FiUsers, FiTrendingUp, FiTarget, FiGlobe, FiCalendar, FiExternalLink, FiAlertCircle, FiCheckCircle, FiInfo, FiZap, FiEdit2, FiActivity } from 'react-icons/fi'
import { HiOutlineSparkles, HiOutlineBuildingOffice2, HiOutlineMapPin } from 'react-icons/hi2'

// ─── AGENT IDS ────────────────────────────────────────────────────────────────
const AGENT_IDS = {
  LEAD_CAMPAIGN_MANAGER: '699942f4989b4f2ac3c26ba1',
  EMAIL_DELIVERY: '6999433b37b6d94b64a41ae1',
  RESPONSE_TRACKER: '6999433c93fc697812ccae2f',
}

// ─── INTERFACES ───────────────────────────────────────────────────────────────
interface ProspectData {
  company_name: string
  website_url: string
  industry: string
  company_size: string
  location: string
  tech_stack: string[]
  pain_points: string[]
  match_score: number
  key_contacts: string
  research_summary: string
  recent_news: string
}

interface EmailData {
  subject_line: string
  email_body: string
  tone: string
  key_personalization_points: string[]
  suggested_send_time: string
}

interface CampaignResult {
  prospect: ProspectData
  email: EmailData
}

interface PipelineLead {
  id: string
  prospect: ProspectData
  email: EmailData
  status: 'researched' | 'outreach_sent' | 'replied' | 'follow_up' | 'converted' | 'lost'
  lastInteraction: string
  recipientEmail?: string
  responseCategory?: string
  responseSummary?: string
  suggestedFollowUp?: string
  followUpTiming?: string
}

interface TrackerResponse {
  prospect_name: string
  company_name: string
  email: string
  response_category: string
  response_summary: string
  original_subject: string
  suggested_follow_up: string
  follow_up_timing: string
  calendar_event_created: boolean
}

interface ResponseSummary {
  total_responses: number
  interested: number
  not_interested: number
  needs_follow_up: number
  out_of_office: number
}

type ScreenType = 'dashboard' | 'review' | 'pipeline' | 'settings'

// ─── ERROR BOUNDARY ───────────────────────────────────────────────────────────
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-[hsl(160,70%,40%)] text-white rounded-lg text-sm font-semibold"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── MARKDOWN RENDERER ────────────────────────────────────────────────────────
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      <span key={i}>{part}</span>
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ─── HELPER COMPONENTS ────────────────────────────────────────────────────────

function Spinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizeMap = { sm: 'h-4 w-4', md: 'h-5 w-5', lg: 'h-8 w-8' }
  return (
    <div className={`${sizeMap[size]} border-2 border-muted-foreground/30 border-t-[hsl(160,70%,40%)] rounded-full animate-spin`} />
  )
}

function StatusBanner({ message }: { message: { text: string; type: 'success' | 'error' | 'info' } | null }) {
  if (!message) return null
  const styles = {
    success: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
    error: 'bg-red-500/15 border-red-500/30 text-red-400',
    info: 'bg-blue-500/15 border-blue-500/30 text-blue-400',
  }
  const icons = {
    success: <FiCheckCircle className="h-4 w-4 flex-shrink-0" />,
    error: <FiAlertCircle className="h-4 w-4 flex-shrink-0" />,
    info: <FiInfo className="h-4 w-4 flex-shrink-0" />,
  }
  return (
    <div className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm ${styles[message.type]}`}>
      {icons[message.type]}
      <span>{message.text}</span>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const normalized = (status || '').toLowerCase().replace(/[\s_-]+/g, '_')
  const map: Record<string, string> = {
    researched: 'bg-purple-500/20 text-purple-400',
    outreach_sent: 'bg-blue-500/20 text-blue-400',
    sent: 'bg-blue-500/20 text-blue-400',
    replied: 'bg-emerald-500/20 text-emerald-400',
    follow_up: 'bg-amber-500/20 text-amber-400',
    converted: 'bg-green-500/20 text-green-400',
    lost: 'bg-red-500/20 text-red-400',
    interested: 'bg-emerald-500/20 text-emerald-400',
    not_interested: 'bg-red-500/20 text-red-400',
    needs_follow_up: 'bg-amber-500/20 text-amber-400',
    out_of_office: 'bg-gray-500/20 text-gray-400',
  }
  const style = map[normalized] || 'bg-muted text-muted-foreground'
  const label = (status || 'Unknown').replace(/_/g, ' ')
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${style}`}>
      {label}
    </span>
  )
}

function MatchScoreBadge({ score }: { score: number }) {
  const color = score >= 80 ? 'text-emerald-400 bg-emerald-500/20' : score >= 60 ? 'text-amber-400 bg-amber-500/20' : 'text-red-400 bg-red-500/20'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${color}`}>
      <FiTarget className="h-3 w-3" />
      {score}%
    </span>
  )
}

function StatCard({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: number | string; accent?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 flex items-center gap-4">
      <div className={`flex items-center justify-center h-10 w-10 rounded-lg ${accent ? 'bg-[hsl(160,70%,40%)]/15 text-[hsl(160,70%,40%)]' : 'bg-secondary text-muted-foreground'}`}>
        {icon}
      </div>
      <div>
        <p className="text-2xl font-bold tracking-tight">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}

function EmptyState({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="flex items-center justify-center h-16 w-16 rounded-2xl bg-secondary text-muted-foreground mb-4">
        {icon}
      </div>
      <h3 className="text-lg font-semibold mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground max-w-sm">{description}</p>
    </div>
  )
}

function SampleDataToggle({ enabled, onChange }: { enabled: boolean; onChange: (val: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">Sample Data</span>
      <button
        onClick={() => onChange(!enabled)}
        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${enabled ? 'bg-[hsl(160,70%,40%)]' : 'bg-muted'}`}
      >
        <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${enabled ? 'translate-x-4.5' : 'translate-x-1'}`} style={{ transform: enabled ? 'translateX(18px)' : 'translateX(3px)' }} />
      </button>
    </div>
  )
}

// ─── SAMPLE DATA ──────────────────────────────────────────────────────────────
const SAMPLE_CAMPAIGN_RESULTS: CampaignResult[] = [
  {
    prospect: {
      company_name: 'TechVista Solutions',
      website_url: 'https://techvista.io',
      industry: 'SaaS',
      company_size: '50-200',
      location: 'San Francisco, CA',
      tech_stack: ['React', 'Node.js', 'AWS', 'PostgreSQL'],
      pain_points: ['Scaling customer onboarding', 'High churn rate', 'Manual reporting processes'],
      match_score: 92,
      key_contacts: 'Sarah Chen, VP of Growth - sarah@techvista.io',
      research_summary: 'TechVista is a fast-growing SaaS platform focused on project management for remote teams. Recently raised Series B funding and looking to scale their customer success operations.',
      recent_news: 'Announced $25M Series B funding round led by Sequoia Capital',
    },
    email: {
      subject_line: 'Scaling Customer Success at TechVista - A Data-Driven Approach',
      email_body: 'Hi Sarah,\n\nI noticed TechVista recently closed your Series B -- congratulations! As you scale your customer success operations, I imagine reducing churn while onboarding hundreds of new accounts is top of mind.\n\nWe help SaaS companies like yours automate onboarding workflows and predict at-risk accounts before they churn. Our clients typically see a 35% reduction in churn within the first quarter.\n\nWould you be open to a 15-minute call next week to explore if this could help TechVista?\n\nBest,\nYour Name',
      tone: 'Professional, consultative',
      key_personalization_points: ['Series B funding', 'Remote team focus', 'Churn reduction'],
      suggested_send_time: 'Tuesday 10:00 AM PST',
    },
  },
  {
    prospect: {
      company_name: 'GreenLeaf Commerce',
      website_url: 'https://greenleafcommerce.com',
      industry: 'E-commerce',
      company_size: '200-500',
      location: 'Austin, TX',
      tech_stack: ['Shopify Plus', 'Python', 'GCP', 'Redis'],
      pain_points: ['Cart abandonment rate', 'Inventory management', 'International expansion'],
      match_score: 85,
      key_contacts: 'Marcus Johnson, CMO - marcus@greenleafcommerce.com',
      research_summary: 'GreenLeaf Commerce is a sustainable products marketplace experiencing rapid growth. They are expanding into European markets and need better analytics for international customers.',
      recent_news: 'Launched European storefront and hired 50 new employees in Q3',
    },
    email: {
      subject_line: 'Reducing Cart Abandonment for GreenLeaf\'s European Expansion',
      email_body: 'Hi Marcus,\n\nCongrats on launching GreenLeaf\'s European storefront! International expansion is exciting but comes with unique challenges around cart abandonment and localized customer experiences.\n\nWe specialize in helping e-commerce brands optimize conversion rates across multiple markets. Our AI-powered analytics have helped similar companies reduce cart abandonment by 28%.\n\nI\'d love to share some insights specific to GreenLeaf\'s expansion. Would a brief call work this week?\n\nCheers,\nYour Name',
      tone: 'Friendly, data-driven',
      key_personalization_points: ['European expansion', 'Sustainability focus', 'Cart abandonment'],
      suggested_send_time: 'Wednesday 2:00 PM CST',
    },
  },
  {
    prospect: {
      company_name: 'MedFlow Systems',
      website_url: 'https://medflow.health',
      industry: 'Healthcare',
      company_size: '10-50',
      location: 'Boston, MA',
      tech_stack: ['Angular', '.NET', 'Azure', 'FHIR'],
      pain_points: ['HIPAA compliance automation', 'Patient data integration', 'Telehealth scaling'],
      match_score: 78,
      key_contacts: 'Dr. Emily Park, CTO - emily@medflow.health',
      research_summary: 'MedFlow Systems provides telehealth infrastructure for small clinics. Growing rapidly post-pandemic with a focus on compliance automation and seamless EHR integration.',
      recent_news: 'Won HealthTech Innovation Award 2024 for their compliance automation platform',
    },
    email: {
      subject_line: 'Automating HIPAA Compliance for MedFlow\'s Growing Platform',
      email_body: 'Hi Dr. Park,\n\nCongratulations on the HealthTech Innovation Award -- well deserved recognition for MedFlow\'s compliance work.\n\nAs your telehealth platform scales, I imagine keeping HIPAA compliance automated across all integrations becomes increasingly complex. We\'ve helped healthcare startups like yours reduce compliance overhead by 60% while maintaining audit readiness.\n\nWould you be interested in a brief discussion about how we might support MedFlow\'s growth?\n\nBest regards,\nYour Name',
      tone: 'Respectful, expertise-driven',
      key_personalization_points: ['HealthTech award', 'HIPAA automation', 'Telehealth growth'],
      suggested_send_time: 'Thursday 9:00 AM EST',
    },
  },
]

const SAMPLE_PIPELINE_LEADS: PipelineLead[] = [
  {
    id: 'pl-1',
    prospect: SAMPLE_CAMPAIGN_RESULTS[0].prospect,
    email: SAMPLE_CAMPAIGN_RESULTS[0].email,
    status: 'outreach_sent',
    lastInteraction: '2 hours ago',
    recipientEmail: 'sarah@techvista.io',
  },
  {
    id: 'pl-2',
    prospect: SAMPLE_CAMPAIGN_RESULTS[1].prospect,
    email: SAMPLE_CAMPAIGN_RESULTS[1].email,
    status: 'replied',
    lastInteraction: '1 day ago',
    recipientEmail: 'marcus@greenleafcommerce.com',
    responseCategory: 'interested',
    responseSummary: 'Expressed strong interest in a demo next week.',
    suggestedFollowUp: 'Send calendar invite for a 30-minute product demo.',
    followUpTiming: 'Tomorrow at 10:00 AM',
  },
  {
    id: 'pl-3',
    prospect: SAMPLE_CAMPAIGN_RESULTS[2].prospect,
    email: SAMPLE_CAMPAIGN_RESULTS[2].email,
    status: 'follow_up',
    lastInteraction: '3 days ago',
    recipientEmail: 'emily@medflow.health',
    responseCategory: 'needs_follow_up',
    responseSummary: 'Out of office until next Monday, auto-reply received.',
    suggestedFollowUp: 'Follow up on Monday with a revised pitch focused on compliance automation.',
    followUpTiming: 'Next Monday at 9:00 AM',
  },
]

// ─── SIDEBAR ──────────────────────────────────────────────────────────────────

function Sidebar({ activeScreen, setActiveScreen }: { activeScreen: ScreenType; setActiveScreen: (s: ScreenType) => void }) {
  const navItems: { id: ScreenType; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <FiHome className="h-5 w-5" /> },
    { id: 'review', label: 'Review Queue', icon: <FiInbox className="h-5 w-5" /> },
    { id: 'pipeline', label: 'Pipeline', icon: <FiColumns className="h-5 w-5" /> },
    { id: 'settings', label: 'Settings', icon: <FiSettings className="h-5 w-5" /> },
  ]
  return (
    <aside className="fixed left-0 top-0 bottom-0 w-64 bg-[hsl(160,30%,5%)] border-r border-[hsl(160,22%,12%)] flex flex-col z-40">
      <div className="px-6 py-6 border-b border-[hsl(160,22%,12%)]">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-[hsl(160,70%,40%)] flex items-center justify-center">
            <FiZap className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-foreground">LeadFlow</h1>
            <p className="text-[10px] text-muted-foreground uppercase tracking-widest">AI Lead Generation</p>
          </div>
        </div>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveScreen(item.id)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${activeScreen === item.id ? 'bg-[hsl(160,70%,40%)]/15 text-[hsl(160,70%,40%)]' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>
      <div className="px-4 py-4 border-t border-[hsl(160,22%,12%)]">
        <div className="rounded-lg bg-secondary p-3">
          <p className="text-xs font-semibold text-foreground mb-1">Agent Status</p>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-1.5 rounded-full bg-[hsl(160,70%,40%)]" />
              <span className="text-[10px] text-muted-foreground">Campaign Manager</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-1.5 rounded-full bg-[hsl(160,70%,40%)]" />
              <span className="text-[10px] text-muted-foreground">Email Delivery</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-1.5 rounded-full bg-[hsl(160,70%,40%)]" />
              <span className="text-[10px] text-muted-foreground">Response Tracker</span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}

// ─── DASHBOARD SCREEN ─────────────────────────────────────────────────────────

function DashboardScreen({
  industry, setIndustry, companySize, setCompanySize, location, setLocation, keywords, setKeywords,
  isGenerating, onGenerate, stats, statusMessage, sampleData,
}: {
  industry: string; setIndustry: (v: string) => void
  companySize: string; setCompanySize: (v: string) => void
  location: string; setLocation: (v: string) => void
  keywords: string; setKeywords: (v: string) => void
  isGenerating: boolean; onGenerate: () => void
  stats: { sent: number; replied: number; converted: number }
  statusMessage: { text: string; type: 'success' | 'error' | 'info' } | null
  sampleData: boolean
}) {
  const displayStats = sampleData ? { sent: 47, replied: 18, converted: 6 } : stats

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold tracking-tight mb-1">Generate Outreach Campaign</h2>
        <p className="text-sm text-muted-foreground">Define your target prospect criteria and let AI research, qualify, and draft personalized emails.</p>
      </div>

      {statusMessage && <StatusBanner message={statusMessage} />}

      <div className="rounded-xl border border-border bg-card p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <HiOutlineBuildingOffice2 className="h-3.5 w-3.5 text-muted-foreground" />
              Industry
            </label>
            <input
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g. SaaS, E-commerce, Healthcare"
              className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <FiUsers className="h-3.5 w-3.5 text-muted-foreground" />
              Company Size
            </label>
            <select
              value={companySize}
              onChange={(e) => setCompanySize(e.target.value)}
              className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all"
            >
              <option value="1-10">1-10 employees</option>
              <option value="10-50">10-50 employees</option>
              <option value="50-200">50-200 employees</option>
              <option value="200-500">200-500 employees</option>
              <option value="500+">500+ employees</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <HiOutlineMapPin className="h-3.5 w-3.5 text-muted-foreground" />
              Location
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. San Francisco, New York, Remote"
              className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <FiSearch className="h-3.5 w-3.5 text-muted-foreground" />
              Keywords
            </label>
            <input
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="e.g. AI, automation, growth (comma separated)"
              className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all"
            />
          </div>
        </div>

        <button
          onClick={onGenerate}
          disabled={isGenerating || (!industry && !location && !keywords)}
          className="w-full flex items-center justify-center gap-2 bg-[hsl(160,70%,40%)] hover:bg-[hsl(160,70%,35%)] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg px-4 py-3 text-sm font-semibold transition-all"
        >
          {isGenerating ? (
            <>
              <Spinner size="sm" />
              Researching prospects & generating outreach...
            </>
          ) : (
            <>
              <HiOutlineSparkles className="h-4 w-4" />
              Generate Outreach
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard icon={<FiSend className="h-5 w-5" />} label="Emails Sent" value={displayStats.sent} accent />
        <StatCard icon={<FiMail className="h-5 w-5" />} label="Replies Received" value={displayStats.replied} />
        <StatCard icon={<FiTrendingUp className="h-5 w-5" />} label="Converted" value={displayStats.converted} />
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <FiActivity className="h-4 w-4 text-[hsl(160,70%,40%)]" />
          How It Works
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex gap-3">
            <div className="flex items-center justify-center h-8 w-8 rounded-lg bg-[hsl(160,70%,40%)]/15 text-[hsl(160,70%,40%)] text-xs font-bold flex-shrink-0">1</div>
            <div>
              <p className="text-sm font-medium">Research</p>
              <p className="text-xs text-muted-foreground">AI finds and analyzes matching prospects, their tech stacks, and pain points.</p>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="flex items-center justify-center h-8 w-8 rounded-lg bg-[hsl(160,70%,40%)]/15 text-[hsl(160,70%,40%)] text-xs font-bold flex-shrink-0">2</div>
            <div>
              <p className="text-sm font-medium">Draft</p>
              <p className="text-xs text-muted-foreground">Personalized emails are generated based on research for each prospect.</p>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="flex items-center justify-center h-8 w-8 rounded-lg bg-[hsl(160,70%,40%)]/15 text-[hsl(160,70%,40%)] text-xs font-bold flex-shrink-0">3</div>
            <div>
              <p className="text-sm font-medium">Send & Track</p>
              <p className="text-xs text-muted-foreground">Review, approve, and send emails. AI tracks responses and suggests follow-ups.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── REVIEW QUEUE SCREEN ──────────────────────────────────────────────────────

function ReviewQueueScreen({
  campaignResults, selectedIndex, setSelectedIndex,
  editedEmails, setEditedEmails,
  sendingStates, onApproveAndSend,
  recipientEmails, setRecipientEmails,
  onReject, onApproveAll, statusMessage,
}: {
  campaignResults: CampaignResult[]
  selectedIndex: number | null
  setSelectedIndex: (i: number | null) => void
  editedEmails: Record<number, { subject: string; body: string }>
  setEditedEmails: React.Dispatch<React.SetStateAction<Record<number, { subject: string; body: string }>>>
  sendingStates: Record<number, 'idle' | 'sending' | 'sent' | 'failed'>
  onApproveAndSend: (index: number) => void
  recipientEmails: Record<number, string>
  setRecipientEmails: React.Dispatch<React.SetStateAction<Record<number, string>>>
  onReject: (index: number) => void
  onApproveAll: () => void
  statusMessage: { text: string; type: 'success' | 'error' | 'info' } | null
}) {
  if (campaignResults.length === 0) {
    return (
      <div className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight">Review Queue</h2>
        <EmptyState
          icon={<FiInbox className="h-8 w-8" />}
          title="No drafts to review"
          description="Generate outreach from the Dashboard to populate your review queue with AI-crafted emails."
        />
      </div>
    )
  }

  const selected = selectedIndex !== null && selectedIndex < campaignResults.length ? campaignResults[selectedIndex] : null
  const currentEmail = selectedIndex !== null && editedEmails[selectedIndex]
    ? editedEmails[selectedIndex]
    : selected ? { subject: selected.email.subject_line, body: selected.email.email_body } : null

  const currentRecipient = selectedIndex !== null ? (recipientEmails[selectedIndex] ?? '') : ''

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Review Queue</h2>
          <p className="text-sm text-muted-foreground">{campaignResults.length} prospect{campaignResults.length !== 1 ? 's' : ''} ready for review</p>
        </div>
        <button
          onClick={onApproveAll}
          className="flex items-center gap-2 bg-[hsl(160,70%,40%)] hover:bg-[hsl(160,70%,35%)] text-white rounded-lg px-4 py-2 text-sm font-semibold transition-all"
        >
          <FiCheck className="h-4 w-4" />
          Approve All
        </button>
      </div>

      {statusMessage && <StatusBanner message={statusMessage} />}

      <div className="flex gap-6 min-h-[calc(100vh-220px)]">
        {/* Left panel - prospect list */}
        <div className="w-80 flex-shrink-0 space-y-2 overflow-y-auto max-h-[calc(100vh-220px)] pr-1">
          {campaignResults.map((cr, index) => {
            const state = sendingStates[index] || 'idle'
            return (
              <button
                key={index}
                onClick={() => setSelectedIndex(index)}
                className={`w-full text-left rounded-xl border p-4 transition-all ${selectedIndex === index ? 'border-[hsl(160,70%,40%)] bg-[hsl(160,70%,40%)]/5' : 'border-border bg-card hover:border-muted-foreground/30'}`}
              >
                <div className="flex items-start justify-between mb-2">
                  <h4 className="text-sm font-semibold truncate pr-2">{cr?.prospect?.company_name || 'Unknown'}</h4>
                  <MatchScoreBadge score={cr?.prospect?.match_score ?? 0} />
                </div>
                <p className="text-xs text-muted-foreground mb-2 truncate">{cr?.prospect?.industry || 'N/A'} - {cr?.prospect?.location || 'N/A'}</p>
                <div className="flex items-center gap-2">
                  {state === 'sent' && <StatusBadge status="sent" />}
                  {state === 'sending' && (
                    <span className="flex items-center gap-1 text-xs text-blue-400"><Spinner size="sm" /> Sending</span>
                  )}
                  {state === 'failed' && <StatusBadge status="lost" />}
                  {state === 'idle' && <span className="text-xs text-muted-foreground">Draft ready</span>}
                </div>
              </button>
            )
          })}
        </div>

        {/* Right panel - detail view */}
        <div className="flex-1 min-w-0 overflow-y-auto max-h-[calc(100vh-220px)]">
          {!selected ? (
            <div className="flex items-center justify-center h-full rounded-xl border border-border bg-card">
              <p className="text-muted-foreground text-sm">Select a prospect to review their email draft</p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Research summary */}
              <div className="rounded-xl border border-border bg-card p-5">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <FiSearch className="h-4 w-4 text-[hsl(160,70%,40%)]" />
                  Research Summary
                </h3>
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">Company</p>
                    <p className="text-sm font-medium">{selected.prospect?.company_name || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">Industry</p>
                    <p className="text-sm">{selected.prospect?.industry || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">Size</p>
                    <p className="text-sm">{selected.prospect?.company_size || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">Location</p>
                    <p className="text-sm">{selected.prospect?.location || 'N/A'}</p>
                  </div>
                </div>

                {selected.prospect?.website_url && (
                  <div className="mb-3">
                    <p className="text-xs text-muted-foreground mb-0.5">Website</p>
                    <a
                      href={selected.prospect.website_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-[hsl(160,70%,40%)] hover:underline flex items-center gap-1"
                    >
                      {selected.prospect.website_url}
                      <FiExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}

                {selected.prospect?.key_contacts && (
                  <div className="mb-3">
                    <p className="text-xs text-muted-foreground mb-0.5">Key Contacts</p>
                    <p className="text-sm">{selected.prospect.key_contacts}</p>
                  </div>
                )}

                {Array.isArray(selected.prospect?.tech_stack) && selected.prospect.tech_stack.length > 0 && (
                  <div className="mb-3">
                    <p className="text-xs text-muted-foreground mb-1">Tech Stack</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selected.prospect.tech_stack.map((tech, i) => (
                        <span key={i} className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-foreground">{tech}</span>
                      ))}
                    </div>
                  </div>
                )}

                {Array.isArray(selected.prospect?.pain_points) && selected.prospect.pain_points.length > 0 && (
                  <div className="mb-3">
                    <p className="text-xs text-muted-foreground mb-1">Pain Points</p>
                    <ul className="space-y-1">
                      {selected.prospect.pain_points.map((pp, i) => (
                        <li key={i} className="text-sm text-foreground flex items-start gap-2">
                          <FiAlertCircle className="h-3.5 w-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                          {pp}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selected.prospect?.research_summary && (
                  <div className="mb-3">
                    <p className="text-xs text-muted-foreground mb-0.5">Research Summary</p>
                    <div className="text-sm text-foreground/80">{renderMarkdown(selected.prospect.research_summary)}</div>
                  </div>
                )}

                {selected.prospect?.recent_news && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">Recent News</p>
                    <p className="text-sm text-foreground/80">{selected.prospect.recent_news}</p>
                  </div>
                )}
              </div>

              {/* Email editor */}
              <div className="rounded-xl border border-border bg-card p-5">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <FiEdit2 className="h-4 w-4 text-[hsl(160,70%,40%)]" />
                  Email Draft
                </h3>

                <div className="space-y-4">
                  <div className="flex items-center gap-3 mb-2 flex-wrap">
                    {selected.email?.tone && (
                      <span className="text-xs bg-secondary px-2 py-0.5 rounded-md text-muted-foreground">Tone: {selected.email.tone}</span>
                    )}
                    {selected.email?.suggested_send_time && (
                      <span className="text-xs bg-secondary px-2 py-0.5 rounded-md text-muted-foreground flex items-center gap-1">
                        <FiClock className="h-3 w-3" />
                        {selected.email.suggested_send_time}
                      </span>
                    )}
                  </div>

                  {Array.isArray(selected.email?.key_personalization_points) && selected.email.key_personalization_points.length > 0 && (
                    <div className="mb-3">
                      <p className="text-xs text-muted-foreground mb-1">Personalization Points</p>
                      <div className="flex flex-wrap gap-1.5">
                        {selected.email.key_personalization_points.map((pp, i) => (
                          <span key={i} className="inline-flex items-center rounded-full bg-[hsl(160,70%,40%)]/10 text-[hsl(160,70%,40%)] px-2.5 py-0.5 text-xs font-medium">{pp}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Recipient Email *</label>
                    <input
                      type="email"
                      value={currentRecipient}
                      onChange={(e) => setRecipientEmails(prev => ({ ...prev, [selectedIndex!]: e.target.value }))}
                      placeholder="recipient@company.com"
                      className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Subject Line</label>
                    <input
                      type="text"
                      value={currentEmail?.subject ?? ''}
                      onChange={(e) => setEditedEmails(prev => ({
                        ...prev,
                        [selectedIndex!]: { subject: e.target.value, body: prev[selectedIndex!]?.body ?? selected.email.email_body }
                      }))}
                      className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Email Body</label>
                    <textarea
                      value={currentEmail?.body ?? ''}
                      onChange={(e) => setEditedEmails(prev => ({
                        ...prev,
                        [selectedIndex!]: { subject: prev[selectedIndex!]?.subject ?? selected.email.subject_line, body: e.target.value }
                      }))}
                      rows={12}
                      className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all resize-y"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => onApproveAndSend(selectedIndex!)}
                      disabled={(sendingStates[selectedIndex!] || 'idle') === 'sending' || (sendingStates[selectedIndex!] || 'idle') === 'sent' || !currentRecipient}
                      className="flex-1 flex items-center justify-center gap-2 bg-[hsl(160,70%,40%)] hover:bg-[hsl(160,70%,35%)] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg px-4 py-2.5 text-sm font-semibold transition-all"
                    >
                      {(sendingStates[selectedIndex!] || 'idle') === 'sending' ? (
                        <><Spinner size="sm" /> Sending...</>
                      ) : (sendingStates[selectedIndex!] || 'idle') === 'sent' ? (
                        <><FiCheck className="h-4 w-4" /> Sent Successfully</>
                      ) : (
                        <><FiSend className="h-4 w-4" /> Approve & Send</>
                      )}
                    </button>
                    <button
                      onClick={() => onReject(selectedIndex!)}
                      className="flex items-center justify-center gap-2 bg-secondary hover:bg-secondary/80 text-muted-foreground rounded-lg px-4 py-2.5 text-sm font-medium transition-all"
                    >
                      <FiX className="h-4 w-4" />
                      Reject
                    </button>
                  </div>

                  {(sendingStates[selectedIndex!] || 'idle') === 'failed' && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                      <FiAlertCircle className="h-4 w-4" />
                      Failed to send email. Please try again.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── PIPELINE SCREEN ──────────────────────────────────────────────────────────

function PipelineScreen({
  pipelineLeads, isCheckingResponses, onCheckResponses,
  trackerResponses, responseSummary,
  expandedLeadId, setExpandedLeadId,
  onScheduleFollowUp, statusMessage, nextActions,
}: {
  pipelineLeads: PipelineLead[]
  isCheckingResponses: boolean
  onCheckResponses: () => void
  trackerResponses: TrackerResponse[]
  responseSummary: ResponseSummary | null
  expandedLeadId: string | null
  setExpandedLeadId: (id: string | null) => void
  onScheduleFollowUp: (lead: PipelineLead) => void
  statusMessage: { text: string; type: 'success' | 'error' | 'info' } | null
  nextActions: string
}) {
  const columns: { status: PipelineLead['status']; label: string; color: string }[] = [
    { status: 'researched', label: 'Researched', color: 'border-t-purple-500' },
    { status: 'outreach_sent', label: 'Outreach Sent', color: 'border-t-blue-500' },
    { status: 'replied', label: 'Replied', color: 'border-t-emerald-500' },
    { status: 'follow_up', label: 'Follow-Up', color: 'border-t-amber-500' },
    { status: 'converted', label: 'Converted', color: 'border-t-green-500' },
    { status: 'lost', label: 'Lost', color: 'border-t-red-500' },
  ]

  if (pipelineLeads.length === 0 && trackerResponses.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold tracking-tight">Pipeline</h2>
          <button
            onClick={onCheckResponses}
            disabled={isCheckingResponses}
            className="flex items-center gap-2 bg-[hsl(160,70%,40%)] hover:bg-[hsl(160,70%,35%)] disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-all"
          >
            {isCheckingResponses ? <><Spinner size="sm" /> Checking...</> : <><FiMail className="h-4 w-4" /> Check Responses</>}
          </button>
        </div>
        {statusMessage && <StatusBanner message={statusMessage} />}
        <EmptyState
          icon={<FiColumns className="h-8 w-8" />}
          title="No leads in your pipeline"
          description="Start by generating outreach from the Dashboard. Approved emails will appear here as pipeline leads."
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Pipeline</h2>
          <p className="text-sm text-muted-foreground">{pipelineLeads.length} lead{pipelineLeads.length !== 1 ? 's' : ''} tracked</p>
        </div>
        <button
          onClick={onCheckResponses}
          disabled={isCheckingResponses}
          className="flex items-center gap-2 bg-[hsl(160,70%,40%)] hover:bg-[hsl(160,70%,35%)] disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-all"
        >
          {isCheckingResponses ? <><Spinner size="sm" /> Checking Responses...</> : <><FiMail className="h-4 w-4" /> Check Responses</>}
        </button>
      </div>

      {statusMessage && <StatusBanner message={statusMessage} />}

      {/* Response Summary */}
      {responseSummary && (responseSummary.total_responses ?? 0) > 0 && (
        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <FiTrendingUp className="h-4 w-4 text-[hsl(160,70%,40%)]" />
            Response Summary
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="text-center p-3 rounded-lg bg-secondary">
              <p className="text-lg font-bold">{responseSummary.total_responses ?? 0}</p>
              <p className="text-xs text-muted-foreground">Total</p>
            </div>
            <div className="text-center p-3 rounded-lg bg-emerald-500/10">
              <p className="text-lg font-bold text-emerald-400">{responseSummary.interested ?? 0}</p>
              <p className="text-xs text-muted-foreground">Interested</p>
            </div>
            <div className="text-center p-3 rounded-lg bg-red-500/10">
              <p className="text-lg font-bold text-red-400">{responseSummary.not_interested ?? 0}</p>
              <p className="text-xs text-muted-foreground">Not Interested</p>
            </div>
            <div className="text-center p-3 rounded-lg bg-amber-500/10">
              <p className="text-lg font-bold text-amber-400">{responseSummary.needs_follow_up ?? 0}</p>
              <p className="text-xs text-muted-foreground">Needs Follow-Up</p>
            </div>
            <div className="text-center p-3 rounded-lg bg-gray-500/10">
              <p className="text-lg font-bold text-gray-400">{responseSummary.out_of_office ?? 0}</p>
              <p className="text-xs text-muted-foreground">Out of Office</p>
            </div>
          </div>
          {nextActions && (
            <div className="mt-3 pt-3 border-t border-border">
              <p className="text-xs text-muted-foreground mb-1">Next Actions</p>
              <div className="text-sm text-foreground/80">{renderMarkdown(nextActions)}</div>
            </div>
          )}
        </div>
      )}

      {/* Kanban columns */}
      <div className="overflow-x-auto pb-4">
        <div className="flex gap-4 min-w-max">
          {columns.map((col) => {
            const leadsInCol = pipelineLeads.filter((l) => l.status === col.status)
            return (
              <div key={col.status} className={`w-64 flex-shrink-0 rounded-xl border border-border bg-card ${col.color} border-t-2`}>
                <div className="px-4 py-3 border-b border-border">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold">{col.label}</h4>
                    <span className="text-xs text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">{leadsInCol.length}</span>
                  </div>
                </div>
                <div className="p-2 space-y-2 min-h-[120px]">
                  {leadsInCol.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-4">No leads</p>
                  )}
                  {leadsInCol.map((lead) => {
                    const isExpanded = expandedLeadId === lead.id
                    return (
                      <div key={lead.id} className="rounded-lg border border-border bg-background p-3">
                        <button
                          onClick={() => setExpandedLeadId(isExpanded ? null : lead.id)}
                          className="w-full text-left"
                        >
                          <div className="flex items-start justify-between mb-1">
                            <p className="text-sm font-medium truncate pr-1">{lead?.prospect?.company_name || 'Unknown'}</p>
                            {isExpanded ? <FiChevronUp className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" /> : <FiChevronDown className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />}
                          </div>
                          <p className="text-xs text-muted-foreground">{lead?.prospect?.industry || 'N/A'}</p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <MatchScoreBadge score={lead?.prospect?.match_score ?? 0} />
                            <span className="text-[10px] text-muted-foreground">{lead?.lastInteraction || ''}</span>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="mt-3 pt-3 border-t border-border space-y-2">
                            {lead.recipientEmail && (
                              <div>
                                <p className="text-[10px] text-muted-foreground">Recipient</p>
                                <p className="text-xs">{lead.recipientEmail}</p>
                              </div>
                            )}
                            {lead.responseCategory && (
                              <div>
                                <p className="text-[10px] text-muted-foreground">Response</p>
                                <StatusBadge status={lead.responseCategory} />
                              </div>
                            )}
                            {lead.responseSummary && (
                              <div>
                                <p className="text-[10px] text-muted-foreground">Summary</p>
                                <p className="text-xs text-foreground/80">{lead.responseSummary}</p>
                              </div>
                            )}
                            {lead.suggestedFollowUp && (
                              <div className="space-y-1.5">
                                <p className="text-[10px] text-muted-foreground">Suggested Follow-Up</p>
                                <p className="text-xs text-foreground/80">{lead.suggestedFollowUp}</p>
                                {lead.followUpTiming && (
                                  <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                                    <FiClock className="h-3 w-3" />
                                    {lead.followUpTiming}
                                  </p>
                                )}
                                <button
                                  onClick={() => onScheduleFollowUp(lead)}
                                  className="w-full flex items-center justify-center gap-1.5 bg-[hsl(160,70%,40%)] hover:bg-[hsl(160,70%,35%)] text-white rounded-md px-2 py-1.5 text-xs font-semibold transition-all mt-1"
                                >
                                  <FiCalendar className="h-3 w-3" />
                                  Schedule Follow-Up
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Tracker Responses List */}
      {Array.isArray(trackerResponses) && trackerResponses.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <FiMail className="h-4 w-4 text-[hsl(160,70%,40%)]" />
            Recent Responses
          </h3>
          <div className="space-y-3">
            {trackerResponses.map((resp, i) => (
              <div key={i} className="rounded-lg border border-border bg-background p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-sm font-medium">{resp?.prospect_name || 'Unknown'}</p>
                    <p className="text-xs text-muted-foreground">{resp?.company_name || 'N/A'} - {resp?.email || 'N/A'}</p>
                  </div>
                  <StatusBadge status={resp?.response_category || 'unknown'} />
                </div>
                {resp?.original_subject && (
                  <p className="text-xs text-muted-foreground mb-1">Re: {resp.original_subject}</p>
                )}
                {resp?.response_summary && (
                  <div className="text-sm text-foreground/80 mb-2">{renderMarkdown(resp.response_summary)}</div>
                )}
                {resp?.suggested_follow_up && (
                  <div className="rounded-md bg-secondary p-2.5 mt-2">
                    <p className="text-[10px] text-muted-foreground mb-0.5">Suggested Follow-Up</p>
                    <p className="text-xs text-foreground/80">{resp.suggested_follow_up}</p>
                    {resp?.follow_up_timing && (
                      <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                        <FiClock className="h-3 w-3" />
                        {resp.follow_up_timing}
                      </p>
                    )}
                    {resp?.calendar_event_created && (
                      <p className="text-[10px] text-emerald-400 mt-1 flex items-center gap-1">
                        <FiCalendar className="h-3 w-3" />
                        Calendar event created
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── SETTINGS SCREEN ──────────────────────────────────────────────────────────

function SettingsScreen({
  agencyName, setAgencyName, services, setServices, usp, setUsp,
  emailSignature, setEmailSignature, statusMessage, onSaveSettings,
}: {
  agencyName: string; setAgencyName: (v: string) => void
  services: string; setServices: (v: string) => void
  usp: string; setUsp: (v: string) => void
  emailSignature: string; setEmailSignature: (v: string) => void
  statusMessage: { text: string; type: 'success' | 'error' | 'info' } | null
  onSaveSettings: () => void
}) {
  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight mb-1">Settings</h2>
        <p className="text-sm text-muted-foreground">Configure your agency profile, email preferences, and integrations.</p>
      </div>

      {statusMessage && <StatusBanner message={statusMessage} />}

      {/* Agency Profile */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-5">
        <h3 className="text-lg font-semibold flex items-center gap-2">
          <HiOutlineBuildingOffice2 className="h-5 w-5 text-[hsl(160,70%,40%)]" />
          Agency Profile
        </h3>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Agency Name</label>
            <input
              type="text"
              value={agencyName}
              onChange={(e) => setAgencyName(e.target.value)}
              placeholder="Your Agency Name"
              className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Services Offered</label>
            <textarea
              value={services}
              onChange={(e) => setServices(e.target.value)}
              placeholder="Describe your services (e.g., Lead generation, Marketing automation, CRM consulting)"
              rows={3}
              className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all resize-y"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Unique Selling Points</label>
            <textarea
              value={usp}
              onChange={(e) => setUsp(e.target.value)}
              placeholder="What makes your agency stand out? (e.g., AI-powered insights, 35% average churn reduction)"
              rows={3}
              className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all resize-y"
            />
          </div>
        </div>
      </div>

      {/* Email Signature */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <h3 className="text-lg font-semibold flex items-center gap-2">
          <FiMail className="h-5 w-5 text-[hsl(160,70%,40%)]" />
          Email Signature
        </h3>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground">Signature Block</label>
          <textarea
            value={emailSignature}
            onChange={(e) => setEmailSignature(e.target.value)}
            placeholder={"Best regards,\nYour Name\nYour Title | Your Company\nphone: (555) 123-4567\nemail: you@company.com"}
            rows={5}
            className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:outline-none transition-all resize-y font-mono"
          />
        </div>
      </div>

      {/* Integrations */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <h3 className="text-lg font-semibold flex items-center gap-2">
          <FiGlobe className="h-5 w-5 text-[hsl(160,70%,40%)]" />
          Integrations
        </h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary">
            <div className="flex items-center gap-3">
              <FiMail className="h-5 w-5 text-foreground" />
              <div>
                <p className="text-sm font-medium">Gmail</p>
                <p className="text-xs text-muted-foreground">Send and receive emails</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-xs text-emerald-400 font-medium">Connected</span>
            </div>
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary">
            <div className="flex items-center gap-3">
              <FiCalendar className="h-5 w-5 text-foreground" />
              <div>
                <p className="text-sm font-medium">Google Calendar</p>
                <p className="text-xs text-muted-foreground">Schedule follow-up reminders</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-xs text-emerald-400 font-medium">Connected</span>
            </div>
          </div>
        </div>
      </div>

      <button
        onClick={onSaveSettings}
        className="flex items-center justify-center gap-2 bg-[hsl(160,70%,40%)] hover:bg-[hsl(160,70%,35%)] text-white rounded-lg px-6 py-2.5 text-sm font-semibold transition-all"
      >
        <FiCheck className="h-4 w-4" />
        Save Settings
      </button>
    </div>
  )
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────

export default function Page() {
  // Navigation
  const [activeScreen, setActiveScreen] = useState<ScreenType>('dashboard')
  const [sampleData, setSampleData] = useState(false)

  // Dashboard state
  const [industry, setIndustry] = useState('')
  const [companySize, setCompanySize] = useState('10-50')
  const [location, setLocation] = useState('')
  const [keywords, setKeywords] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)

  // Review Queue state
  const [campaignResults, setCampaignResults] = useState<CampaignResult[]>([])
  const [selectedProspectIndex, setSelectedProspectIndex] = useState<number | null>(null)
  const [editedEmails, setEditedEmails] = useState<Record<number, { subject: string; body: string }>>({})
  const [sendingStates, setSendingStates] = useState<Record<number, 'idle' | 'sending' | 'sent' | 'failed'>>({})
  const [recipientEmails, setRecipientEmails] = useState<Record<number, string>>({})

  // Pipeline state
  const [pipelineLeads, setPipelineLeads] = useState<PipelineLead[]>([])
  const [isCheckingResponses, setIsCheckingResponses] = useState(false)
  const [trackerResponses, setTrackerResponses] = useState<TrackerResponse[]>([])
  const [responseSummary, setResponseSummary] = useState<ResponseSummary | null>(null)
  const [expandedLeadId, setExpandedLeadId] = useState<string | null>(null)
  const [nextActions, setNextActions] = useState('')

  // Settings state
  const [agencyName, setAgencyName] = useState('')
  const [services, setServices] = useState('')
  const [usp, setUsp] = useState('')
  const [emailSignature, setEmailSignature] = useState('')

  // Stats
  const [stats, setStats] = useState({ sent: 0, replied: 0, converted: 0 })

  // Status messages
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null)

  // Active agent tracking
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Computed data based on sample toggle
  const displayCampaignResults = sampleData && campaignResults.length === 0 ? SAMPLE_CAMPAIGN_RESULTS : campaignResults
  const displayPipelineLeads = sampleData && pipelineLeads.length === 0 ? SAMPLE_PIPELINE_LEADS : pipelineLeads

  // ─── HANDLERS ─────────────────────────────────────────────────────────
  const handleGenerateOutreach = useCallback(async () => {
    setIsGenerating(true)
    setStatusMessage({ text: 'Researching prospects & generating outreach...', type: 'info' })
    setActiveAgentId(AGENT_IDS.LEAD_CAMPAIGN_MANAGER)

    const message = `Find and research prospects matching: Industry: ${industry}, Company Size: ${companySize}, Location: ${location}, Keywords: ${keywords}. Research their websites, tech stacks, and pain points. Then generate personalized outreach emails for each prospect.`

    try {
      const result = await callAIAgent(message, AGENT_IDS.LEAD_CAMPAIGN_MANAGER)

      if (result.success && result?.response?.result) {
        const data = result.response.result
        const results = Array.isArray(data?.campaign_results) ? data.campaign_results : []

        const mapped: CampaignResult[] = results.map((item: any) => ({
          prospect: {
            company_name: item?.prospect?.company_name || 'Unknown',
            website_url: item?.prospect?.website_url || '',
            industry: item?.prospect?.industry || '',
            company_size: item?.prospect?.company_size || '',
            location: item?.prospect?.location || '',
            tech_stack: Array.isArray(item?.prospect?.tech_stack) ? item.prospect.tech_stack : [],
            pain_points: Array.isArray(item?.prospect?.pain_points) ? item.prospect.pain_points : [],
            match_score: typeof item?.prospect?.match_score === 'number' ? item.prospect.match_score : 0,
            key_contacts: item?.prospect?.key_contacts || '',
            research_summary: item?.prospect?.research_summary || '',
            recent_news: item?.prospect?.recent_news || '',
          },
          email: {
            subject_line: item?.email?.subject_line || '',
            email_body: item?.email?.email_body || '',
            tone: item?.email?.tone || '',
            key_personalization_points: Array.isArray(item?.email?.key_personalization_points) ? item.email.key_personalization_points : [],
            suggested_send_time: item?.email?.suggested_send_time || '',
          },
        }))

        setCampaignResults(mapped)

        // Pre-fill recipient emails from key_contacts if they contain email addresses
        const emailMap: Record<number, string> = {}
        mapped.forEach((cr, idx) => {
          const contacts = cr.prospect.key_contacts || ''
          const emailMatch = contacts.match(/[\w.+-]+@[\w-]+\.[\w.]+/)
          if (emailMatch) {
            emailMap[idx] = emailMatch[0]
          }
        })
        setRecipientEmails(emailMap)

        setActiveScreen('review')
        setSelectedProspectIndex(mapped.length > 0 ? 0 : null)
        setStatusMessage({ text: `Found ${mapped.length} prospects with personalized emails!`, type: 'success' })
      } else {
        const errorMsg = result?.error || result?.response?.message || 'Failed to generate outreach'
        setStatusMessage({ text: typeof errorMsg === 'string' ? errorMsg : 'Failed to generate outreach', type: 'error' })
      }
    } catch (err) {
      setStatusMessage({ text: 'An error occurred while generating outreach', type: 'error' })
    } finally {
      setIsGenerating(false)
      setActiveAgentId(null)
    }
  }, [industry, companySize, location, keywords])

  const handleApproveAndSend = useCallback(async (index: number) => {
    const cr = displayCampaignResults[index]
    if (!cr) return

    const recipient = recipientEmails[index]
    if (!recipient) {
      setStatusMessage({ text: 'Please enter a recipient email address', type: 'error' })
      return
    }

    const editedEmail = editedEmails[index]
    const subject = editedEmail?.subject ?? cr.email.subject_line
    const body = editedEmail?.body ?? cr.email.email_body

    setSendingStates(prev => ({ ...prev, [index]: 'sending' }))
    setActiveAgentId(AGENT_IDS.EMAIL_DELIVERY)

    const message = `Send this approved email. Recipient email: ${recipient}. Subject: ${subject}. Body: ${body}`

    try {
      const result = await callAIAgent(message, AGENT_IDS.EMAIL_DELIVERY)

      if (result.success && result?.response?.result) {
        const data = result.response.result
        const deliveryStatus = (data?.delivery_status || '').toLowerCase()

        if (deliveryStatus.includes('fail') || deliveryStatus.includes('error')) {
          setSendingStates(prev => ({ ...prev, [index]: 'failed' }))
          setStatusMessage({ text: `Failed to send: ${data?.error || 'Delivery failed'}`, type: 'error' })
        } else {
          setSendingStates(prev => ({ ...prev, [index]: 'sent' }))
          setStats(prev => ({ ...prev, sent: prev.sent + 1 }))

          // Add to pipeline
          const newLead: PipelineLead = {
            id: `pl-${Date.now()}-${index}`,
            prospect: cr.prospect,
            email: cr.email,
            status: 'outreach_sent',
            lastInteraction: 'Just now',
            recipientEmail: data?.recipient_email || recipient,
          }
          setPipelineLeads(prev => [...prev, newLead])
          setStatusMessage({ text: `Email sent to ${data?.recipient_email || recipient}!`, type: 'success' })
        }
      } else {
        setSendingStates(prev => ({ ...prev, [index]: 'failed' }))
        setStatusMessage({ text: result?.error || 'Failed to send email', type: 'error' })
      }
    } catch (err) {
      setSendingStates(prev => ({ ...prev, [index]: 'failed' }))
      setStatusMessage({ text: 'An error occurred while sending the email', type: 'error' })
    } finally {
      setActiveAgentId(null)
    }
  }, [displayCampaignResults, recipientEmails, editedEmails])

  const handleReject = useCallback((index: number) => {
    setCampaignResults(prev => prev.filter((_, i) => i !== index))
    if (selectedProspectIndex === index) {
      setSelectedProspectIndex(null)
    } else if (selectedProspectIndex !== null && selectedProspectIndex > index) {
      setSelectedProspectIndex(selectedProspectIndex - 1)
    }
    setStatusMessage({ text: 'Draft rejected and removed from queue', type: 'info' })
  }, [selectedProspectIndex])

  const handleApproveAll = useCallback(async () => {
    const validIndices = displayCampaignResults
      .map((_, i) => i)
      .filter(i => recipientEmails[i] && (sendingStates[i] || 'idle') === 'idle')

    if (validIndices.length === 0) {
      setStatusMessage({ text: 'No drafts with recipient emails ready to send. Please add recipient emails first.', type: 'error' })
      return
    }

    setStatusMessage({ text: `Sending ${validIndices.length} emails...`, type: 'info' })

    for (const index of validIndices) {
      await handleApproveAndSend(index)
    }

    setStatusMessage({ text: `Finished sending ${validIndices.length} emails!`, type: 'success' })
  }, [displayCampaignResults, recipientEmails, sendingStates, handleApproveAndSend])

  const handleCheckResponses = useCallback(async () => {
    setIsCheckingResponses(true)
    setStatusMessage({ text: 'Checking for email responses...', type: 'info' })
    setActiveAgentId(AGENT_IDS.RESPONSE_TRACKER)

    const message = 'Check for email responses to our recent outreach campaigns. Fetch replies from Gmail, categorize each response, and suggest follow-up actions.'

    try {
      const result = await callAIAgent(message, AGENT_IDS.RESPONSE_TRACKER)

      if (result.success && result?.response?.result) {
        const data = result.response.result
        const responses = Array.isArray(data?.responses) ? data.responses : []

        const mappedResponses: TrackerResponse[] = responses.map((r: any) => ({
          prospect_name: r?.prospect_name || 'Unknown',
          company_name: r?.company_name || 'N/A',
          email: r?.email || '',
          response_category: r?.response_category || 'unknown',
          response_summary: r?.response_summary || '',
          original_subject: r?.original_subject || '',
          suggested_follow_up: r?.suggested_follow_up || '',
          follow_up_timing: r?.follow_up_timing || '',
          calendar_event_created: !!r?.calendar_event_created,
        }))

        setTrackerResponses(mappedResponses)

        const summary: ResponseSummary = {
          total_responses: typeof data?.summary?.total_responses === 'number' ? data.summary.total_responses : mappedResponses.length,
          interested: typeof data?.summary?.interested === 'number' ? data.summary.interested : 0,
          not_interested: typeof data?.summary?.not_interested === 'number' ? data.summary.not_interested : 0,
          needs_follow_up: typeof data?.summary?.needs_follow_up === 'number' ? data.summary.needs_follow_up : 0,
          out_of_office: typeof data?.summary?.out_of_office === 'number' ? data.summary.out_of_office : 0,
        }
        setResponseSummary(summary)
        setNextActions(typeof data?.next_actions === 'string' ? data.next_actions : '')

        // Update pipeline leads with response data
        setPipelineLeads(prev => {
          const updated = [...prev]
          mappedResponses.forEach((resp) => {
            const matchIdx = updated.findIndex(
              (l) => l?.recipientEmail?.toLowerCase() === resp?.email?.toLowerCase() ||
                     l?.prospect?.company_name?.toLowerCase() === resp?.company_name?.toLowerCase()
            )
            if (matchIdx !== -1) {
              const cat = (resp.response_category || '').toLowerCase()
              let newStatus: PipelineLead['status'] = 'replied'
              if (cat.includes('not_interested') || cat.includes('not interested')) newStatus = 'lost'
              else if (cat.includes('follow') || cat.includes('needs_follow_up')) newStatus = 'follow_up'
              else if (cat.includes('interested')) newStatus = 'replied'
              else if (cat.includes('out_of_office') || cat.includes('out of office')) newStatus = 'follow_up'

              updated[matchIdx] = {
                ...updated[matchIdx],
                status: newStatus,
                responseCategory: resp.response_category,
                responseSummary: resp.response_summary,
                suggestedFollowUp: resp.suggested_follow_up,
                followUpTiming: resp.follow_up_timing,
                lastInteraction: 'Just now',
              }
            }
          })
          return updated
        })

        setStats(prev => ({ ...prev, replied: prev.replied + (summary.interested + summary.needs_follow_up) }))
        setStatusMessage({ text: `Found ${mappedResponses.length} responses!`, type: 'success' })
      } else {
        setStatusMessage({ text: result?.error || 'Failed to check responses', type: 'error' })
      }
    } catch (err) {
      setStatusMessage({ text: 'An error occurred while checking responses', type: 'error' })
    } finally {
      setIsCheckingResponses(false)
      setActiveAgentId(null)
    }
  }, [])

  const handleScheduleFollowUp = useCallback(async (lead: PipelineLead) => {
    setStatusMessage({ text: `Scheduling follow-up for ${lead?.prospect?.company_name || 'prospect'}...`, type: 'info' })
    setActiveAgentId(AGENT_IDS.RESPONSE_TRACKER)

    const message = `Schedule a follow-up for ${lead?.prospect?.company_name || 'the prospect'} at ${lead?.prospect?.company_name || 'the company'}. Create a Google Calendar event for ${lead?.followUpTiming || 'next week'} with this follow-up email content: ${lead?.suggestedFollowUp || 'Follow up on previous outreach'}`

    try {
      const result = await callAIAgent(message, AGENT_IDS.RESPONSE_TRACKER)

      if (result.success) {
        setStatusMessage({ text: `Follow-up scheduled for ${lead?.prospect?.company_name || 'prospect'}!`, type: 'success' })
      } else {
        setStatusMessage({ text: result?.error || 'Failed to schedule follow-up', type: 'error' })
      }
    } catch (err) {
      setStatusMessage({ text: 'An error occurred while scheduling follow-up', type: 'error' })
    } finally {
      setActiveAgentId(null)
    }
  }, [])

  const handleSaveSettings = useCallback(() => {
    setStatusMessage({ text: 'Settings saved successfully!', type: 'success' })
  }, [])

  // Clear status message after 8 seconds
  const statusTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const setStatusWithTimeout = useCallback((msg: { text: string; type: 'success' | 'error' | 'info' } | null) => {
    if (statusTimeoutRef.current) clearTimeout(statusTimeoutRef.current)
    setStatusMessage(msg)
    if (msg) {
      statusTimeoutRef.current = setTimeout(() => setStatusMessage(null), 8000)
    }
  }, [])

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground">
        <Sidebar activeScreen={activeScreen} setActiveScreen={(s) => { setActiveScreen(s); setStatusMessage(null) }} />
        <main className="ml-64 p-8">
          {/* Top bar */}
          <div className="flex items-center justify-between mb-8">
            <div>
              {activeAgentId && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Spinner size="sm" />
                  <span>
                    Agent active: {activeAgentId === AGENT_IDS.LEAD_CAMPAIGN_MANAGER ? 'Lead Campaign Manager' : activeAgentId === AGENT_IDS.EMAIL_DELIVERY ? 'Email Delivery' : 'Response Tracker'}
                  </span>
                </div>
              )}
            </div>
            <SampleDataToggle enabled={sampleData} onChange={setSampleData} />
          </div>

          {/* Screens */}
          {activeScreen === 'dashboard' && (
            <DashboardScreen
              industry={industry} setIndustry={setIndustry}
              companySize={companySize} setCompanySize={setCompanySize}
              location={location} setLocation={setLocation}
              keywords={keywords} setKeywords={setKeywords}
              isGenerating={isGenerating}
              onGenerate={handleGenerateOutreach}
              stats={stats}
              statusMessage={statusMessage}
              sampleData={sampleData}
            />
          )}

          {activeScreen === 'review' && (
            <ReviewQueueScreen
              campaignResults={displayCampaignResults}
              selectedIndex={selectedProspectIndex}
              setSelectedIndex={setSelectedProspectIndex}
              editedEmails={editedEmails}
              setEditedEmails={setEditedEmails}
              sendingStates={sendingStates}
              onApproveAndSend={handleApproveAndSend}
              recipientEmails={recipientEmails}
              setRecipientEmails={setRecipientEmails}
              onReject={handleReject}
              onApproveAll={handleApproveAll}
              statusMessage={statusMessage}
            />
          )}

          {activeScreen === 'pipeline' && (
            <PipelineScreen
              pipelineLeads={displayPipelineLeads}
              isCheckingResponses={isCheckingResponses}
              onCheckResponses={handleCheckResponses}
              trackerResponses={trackerResponses}
              responseSummary={responseSummary}
              expandedLeadId={expandedLeadId}
              setExpandedLeadId={setExpandedLeadId}
              onScheduleFollowUp={handleScheduleFollowUp}
              statusMessage={statusMessage}
              nextActions={nextActions}
            />
          )}

          {activeScreen === 'settings' && (
            <SettingsScreen
              agencyName={agencyName} setAgencyName={setAgencyName}
              services={services} setServices={setServices}
              usp={usp} setUsp={setUsp}
              emailSignature={emailSignature} setEmailSignature={setEmailSignature}
              statusMessage={statusMessage}
              onSaveSettings={handleSaveSettings}
            />
          )}

          {/* Agent Info Footer */}
          <div className="mt-12 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2 mb-3">
              <FiZap className="h-4 w-4 text-[hsl(160,70%,40%)]" />
              <h4 className="text-xs font-semibold">Powered by AI Agents</h4>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="flex items-center gap-3 p-2 rounded-lg bg-secondary">
                <div className={`h-2 w-2 rounded-full flex-shrink-0 ${activeAgentId === AGENT_IDS.LEAD_CAMPAIGN_MANAGER ? 'bg-blue-400 animate-pulse' : 'bg-[hsl(160,70%,40%)]'}`} />
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">Lead Campaign Manager</p>
                  <p className="text-[10px] text-muted-foreground truncate">Research prospects & generate outreach</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-2 rounded-lg bg-secondary">
                <div className={`h-2 w-2 rounded-full flex-shrink-0 ${activeAgentId === AGENT_IDS.EMAIL_DELIVERY ? 'bg-blue-400 animate-pulse' : 'bg-[hsl(160,70%,40%)]'}`} />
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">Email Delivery Agent</p>
                  <p className="text-[10px] text-muted-foreground truncate">Send approved emails via Gmail</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-2 rounded-lg bg-secondary">
                <div className={`h-2 w-2 rounded-full flex-shrink-0 ${activeAgentId === AGENT_IDS.RESPONSE_TRACKER ? 'bg-blue-400 animate-pulse' : 'bg-[hsl(160,70%,40%)]'}`} />
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">Response Tracker Agent</p>
                  <p className="text-[10px] text-muted-foreground truncate">Track responses & schedule follow-ups</p>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  )
}
