import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  ClipboardList,
  ExternalLink,
  FileText,
  LogIn,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

interface HeaderProps {
  activeTab: 'jobs' | 'apply' | 'internal' | 'track' | 'admin';
  setActiveTab: (tab: 'jobs' | 'apply' | 'internal' | 'track' | 'admin') => void;
  pendingCount?: number;
  openCount?: number;
  internalCount?: number;
  isAdminAuthenticated?: boolean;
  onAdminAuthChange?: (authenticated: boolean) => void;
  onDirectAdminLoginSuccess?: () => void;
  hideNavTabs?: boolean;
  isExternalApplicantSession?: boolean;
}

const PORTAL_SANS_STYLE: React.CSSProperties = {
  fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

function formatPstClock(date: Date): string {
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      weekday: 'short',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date);
    return `Philippine Standard Time (PST): ${formatted}`;
  } catch {
    return 'Philippine Standard Time (PST): Asia/Manila';
  }
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  openCount = 0,
  internalCount = 0,
  isAdminAuthenticated = false,
  onAdminAuthChange,
  hideNavTabs = false,
  isExternalApplicantSession = false,
}) => {
  const [pstLabel, setPstLabel] = useState<string>(() => formatPstClock(new Date()));
  const [govSealError, setGovSealError] = useState(false);
  const [bfarLogoError, setBfarLogoError] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPstLabel(formatPstClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isHrAdminMode = activeTab === 'admin' || isAdminAuthenticated;
  const showInternalMenus = !isExternalApplicantSession;

  const handleAdminSwitchToggle = () => {
    if (isHrAdminMode) {
      onAdminAuthChange?.(false);
      setActiveTab('jobs');
    } else {
      setActiveTab('admin');
    }
  };

  return (
    <header
      className="w-full bg-white border-b border-slate-200 shadow-2xs text-slate-800"
      style={PORTAL_SANS_STYLE}
    >
      {/* Top GOVPH Utility Strip */}
      <div className="w-full bg-[#071A2F] text-white px-3 sm:px-6 lg:px-8 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="bg-[#C69214] text-[#071A2F] font-extrabold px-1.5 py-0.5 rounded-xs text-[10px] tracking-wider uppercase shrink-0">
              GOVPH
            </span>
            <span className="font-bold tracking-wide uppercase text-white">
              Republic of the Philippines
            </span>
            <span className="text-slate-400 hidden sm:inline">|</span>
            <span className="text-slate-200 truncate">
              Internal Recruitment &amp; Personnel Promotion Portal
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
            <span className="text-[11px] font-medium text-[#FCD34D] tabular-nums">
              {pstLabel}
            </span>
            <a
              href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
              target="_blank"
              rel="noreferrer"
              className="text-slate-200 hover:text-white inline-flex items-center gap-1 underline-offset-2 hover:underline shrink-0"
            >
              <span>bfar.da.gov.ph/careers</span>
              <ExternalLink className="w-3 h-3 text-[#FCD34D]" />
            </a>

            <button
              type="button"
              onClick={handleAdminSwitchToggle}
              aria-pressed={isHrAdminMode}
              title="Toggle HR Admin mode"
              className="h-6 px-2 rounded-full bg-[#0F3557] hover:bg-[#164773] border border-slate-500/50 inline-flex items-center gap-1.5 text-[10px] font-semibold text-white cursor-pointer shrink-0 transition-colors"
            >
              <ShieldCheck className="w-3 h-3 text-[#FCD34D]" />
              <span>HR Admin</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold uppercase ${
                  isHrAdminMode
                    ? 'bg-emerald-400 text-[#071A2F]'
                    : 'bg-slate-600 text-slate-100'
                }`}
              >
                {isHrAdminMode ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              aria-current={activeTab === 'admin' ? 'page' : undefined}
              className={`h-6 px-2.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
                activeTab === 'admin'
                  ? 'bg-[#C69214] text-[#071A2F] border-[#C69214]'
                  : 'bg-[#0F3557] hover:bg-[#164773] text-white border-[#C69214]/40'
              }`}
            >
              <LogIn className="w-3 h-3 text-[#FCD34D]" />
              <span>{isAdminAuthenticated ? 'HR Admin Portal' : 'Admin Login'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Agency Masthead */}
      <div className="w-full bg-white px-3 sm:px-6 lg:px-8 py-2.5 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            {!govSealError ? (
              <img
                src="/govph-seal.png"
                alt="Republic of the Philippines Seal"
                onError={() => setGovSealError(true)}
                className="w-11 h-11 sm:w-12 sm:h-12 object-contain"
              />
            ) : (
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-slate-100 border border-slate-300 text-[#0F3557] flex flex-col items-center justify-center text-center">
                <span className="text-[9px] font-bold leading-none">PH</span>
                <span className="text-[8px] font-semibold leading-tight text-slate-600">SEAL</span>
              </div>
            )}

            {!bfarLogoError ? (
              <img
                src="/bfar-logo.png"
                alt="Department of Agriculture - BFAR Logo"
                onError={() => setBfarLogoError(true)}
                className="w-11 h-11 sm:w-12 sm:h-12 object-contain"
              />
            ) : (
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#0F3557] text-[#FCD34D] border-2 border-[#C69214] flex flex-col items-center justify-center text-center">
                <span className="text-[9px] font-extrabold leading-none">DA</span>
                <span className="text-[10px] font-extrabold leading-tight text-white">BFAR</span>
              </div>
            )}
          </div>

          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 leading-tight">
              Republic of the Philippines
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 leading-tight">
              Department of Agriculture
            </p>
            <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-[#0F3557] uppercase leading-snug">
              Bureau of Fisheries and Aquatic Resources
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
              <span className="bg-[#FBF7EC] text-[#9A6B00] border border-[#C69214]/50 font-bold px-2 py-0.5 rounded-xs">
                Central Office (NCR) &bull; Quezon City
              </span>
              <span className="text-slate-600">
                Fisheries Building Complex, BPI Compound, Brgy. Vasra, Visayas Avenue, Diliman
              </span>
              <span className="text-slate-300 hidden md:inline">|</span>
              <span className="font-semibold text-[#0F3557]">
                Human Resource Merit Promotion and Selection Board (HRMPSB)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Action Strip */}
      {!hideNavTabs && (
        <nav
          aria-label="Primary Portal Navigation"
          className="w-full px-3 sm:px-6 lg:px-8 py-2 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('jobs')}
              aria-current={activeTab === 'jobs' ? 'page' : undefined}
              className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'jobs'
                  ? 'bg-[#024794] text-white border-[#024794]'
                  : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
              }`}
            >
              <Briefcase
                className={`w-3.5 h-3.5 ${
                  activeTab === 'jobs' ? 'text-[#FCD34D]' : 'text-[#024794]'
                }`}
              />
              <span>Plantilla Vacancies</span>
              {openCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
                    activeTab === 'jobs'
                      ? 'bg-[#FCD34D] text-[#071A2F]'
                      : 'bg-sky-100 text-[#024794]'
                  }`}
                >
                  {openCount}
                </span>
              )}
            </button>

            {showInternalMenus && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('apply')}
                  aria-current={activeTab === 'apply' ? 'page' : undefined}
                  className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeTab === 'apply'
                      ? 'bg-amber-50 border-amber-400 text-amber-950'
                      : 'bg-white hover:bg-amber-50/50 text-slate-800 border-slate-300'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 text-amber-600" />
                  <span>Internal Application (Fast-Fill)</span>
                  <span className="bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.2 rounded text-[9px] font-bold uppercase">
                    Staff Only
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('internal')}
                  aria-current={activeTab === 'internal' ? 'page' : undefined}
                  className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeTab === 'internal'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                      : 'bg-white hover:bg-emerald-50/40 text-slate-800 border-slate-300'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Internal Recruitment (BFAR Personnel)</span>
                  <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.2 rounded text-[9px] font-bold uppercase">
                    Promotion Hub
                  </span>
                  {internalCount > 0 && (
                    <span className="bg-[#0F3557] text-white px-1.5 py-0.2 rounded text-[10px] font-bold">
                      {internalCount}
                    </span>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('track')}
              aria-current={activeTab === 'track' ? 'page' : undefined}
              className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'track'
                  ? 'bg-[#024794] text-white border-[#024794]'
                  : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
              }`}
            >
              <ClipboardList
                className={`w-3.5 h-3.5 ${
                  activeTab === 'track' ? 'text-[#FCD34D]' : 'text-slate-600'
                }`}
              />
              <span>Track Application Status</span>
            </button>
          </div>

          <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide lg:text-right leading-tight shrink-0">
            <span className="block">PRC RA 1080</span>
            <span className="block">&amp; Civil Service</span>
            <span className="block">Commission</span>
            <span className="block">Integrated</span>
          </div>
        </nav>
      )}
    </header>
  );
};