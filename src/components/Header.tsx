import React, { useEffect, useState } from 'react';
import { Briefcase, ClipboardList, ExternalLink, LogIn, ShieldCheck, UserCheck } from 'lucide-react';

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
      hour12: false,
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
  hideNavTabs = false,
  isExternalApplicantSession = false,
}) => {
  const [pstLabel, setPstLabel] = useState<string>(() => formatPstClock(new Date()));
  const [sealError, setSealError] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPstLabel(formatPstClock(new Date()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const showInternalTab = !isExternalApplicantSession;

  return (
    <header
      className="w-full bg-white border-b border-[#DCE2E8] shadow-2xs text-slate-800"
      style={PORTAL_SANS_STYLE}
    >
      {/* Top GOVPH & Utility Bar */}
      <div className="w-full bg-[#071A2F] text-white px-4 sm:px-6 lg:px-8 py-1.5 border-b border-[#0F3557]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="bg-[#C69214] text-[#071A2F] font-extrabold px-1.5 py-0.5 rounded-xs text-[10px] tracking-wider uppercase shrink-0">
              GOVPH
            </span>
            <span className="font-semibold tracking-wide uppercase text-slate-100">
              Republic of the Philippines
            </span>
            <span className="text-slate-400 hidden sm:inline">|</span>
            <span className="text-slate-300 hidden sm:inline">
              Online Recruitment &amp; Application Management Portal
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between md:justify-end gap-2.5">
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
              onClick={() => setActiveTab('admin')}
              aria-current={activeTab === 'admin' ? 'page' : undefined}
              className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#C69214] ${
                activeTab === 'admin'
                  ? 'bg-[#C69214] text-[#071A2F] border-[#C69214]'
                  : 'bg-[#0F3557] hover:bg-[#164773] text-white border-[#C69214]/40'
              }`}
            >
              {isAdminAuthenticated ? (
                <ShieldCheck className="w-3.5 h-3.5 text-[#FCD34D]" />
              ) : (
                <LogIn className="w-3.5 h-3.5 text-[#FCD34D]" />
              )}
              <span>{isAdminAuthenticated ? 'HR Admin Portal' : 'Admin Login'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Agency Masthead */}
      <div className="w-full bg-white px-4 sm:px-6 lg:px-8 py-3 border-b border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {!sealError ? (
              <img
                src="/bfar-seal.png"
                alt="BFAR Official Seal"
                onError={() => setSealError(true)}
                className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
              />
            ) : (
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#0F3557] text-[#FCD34D] border-2 border-[#C69214] flex flex-col items-center justify-center shrink-0">
                <span className="text-[10px] font-extrabold leading-none tracking-wider">DA</span>
                <span className="text-xs font-extrabold leading-tight text-white">BFAR</span>
              </div>
            )}

            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 leading-tight">
                Republic of the Philippines &bull; Department of Agriculture
              </p>
              <h1 className="text-base sm:text-xl font-extrabold tracking-tight text-[#0F3557] uppercase leading-snug">
                Bureau of Fisheries and Aquatic Resources
              </h1>
              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                <span className="bg-[#FBF7EC] text-[#9A6B00] border border-[#C69214]/40 font-bold px-2 py-0.5 rounded-xs">
                  Central Office (NCR) &bull; Quezon City
                </span>
                <span className="text-slate-600 hidden sm:inline">
                  Fisheries Building Complex, BPI Compound, Brgy. Vasra, Visayas Avenue, Diliman
                </span>
                <span className="text-slate-300 hidden xl:inline">|</span>
                <span className="font-semibold text-[#0F3557] hidden xl:inline">
                  Human Resource Merit Promotion and Selection Board (HRMPSB)
                </span>
              </div>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-2 shrink-0 text-[11px]">
            <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-right">
              <span className="block font-bold text-[#0F3557] uppercase tracking-wide">
                RA 7041 / CSC Compliant
              </span>
              <span className="block text-slate-500">Central Office Plantilla &amp; Recruitment</span>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Portal Navigation */}
      {!hideNavTabs && (
        <nav
          aria-label="Primary Portal Navigation"
          className="w-full px-4 sm:px-6 lg:px-8 py-2 bg-[#F8FAFC]"
        >
          <div
            className={`grid grid-cols-1 gap-2 ${
              showInternalTab ? 'lg:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveTab('jobs')}
              aria-current={activeTab === 'jobs' ? 'page' : undefined}
              className={`min-h-[38px] w-full px-3.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide flex items-center justify-center text-center gap-2 flex-wrap transition-colors cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F3557] ${
                activeTab === 'jobs'
                  ? 'bg-[#0F3557] text-white shadow-2xs'
                  : 'bg-white hover:bg-slate-100 text-[#0F172A] border border-[#DCE2E8]'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5 shrink-0" />
              <span className="leading-snug">Plantilla Vacancies</span>
              {openCount > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold leading-none whitespace-nowrap shrink-0 ${
                    activeTab === 'jobs'
                      ? 'bg-[#C69214] text-[#071A2F]'
                      : 'bg-[#0F3557]/10 text-[#0F3557]'
                  }`}
                >
                  {openCount}
                </span>
              )}
            </button>

            {showInternalTab && (
              <button
                type="button"
                onClick={() => setActiveTab('internal')}
                aria-current={activeTab === 'internal' ? 'page' : undefined}
                className={`min-h-[38px] w-full px-3.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide flex items-center justify-center text-center gap-2 flex-wrap transition-colors cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F3557] ${
                  activeTab === 'internal'
                    ? 'bg-[#0F3557] text-white shadow-2xs'
                    : 'bg-white hover:bg-slate-100 text-[#0F172A] border border-[#DCE2E8]'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="leading-snug">Internal Application (Fast-Fill)</span>
                {internalCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold leading-none whitespace-nowrap shrink-0 ${
                      activeTab === 'internal'
                        ? 'bg-[#C69214] text-[#071A2F]'
                        : 'bg-[#0F3557]/10 text-[#0F3557]'
                    }`}
                  >
                    {internalCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('track')}
              aria-current={activeTab === 'track' ? 'page' : undefined}
              className={`min-h-[38px] w-full px-3.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide flex items-center justify-center text-center gap-2 flex-wrap transition-colors cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F3557] ${
                activeTab === 'track'
                  ? 'bg-[#0F3557] text-white shadow-2xs'
                  : 'bg-white hover:bg-slate-100 text-[#0F172A] border border-[#DCE2E8]'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5 shrink-0" />
              <span className="leading-snug">Track Application Status</span>
            </button>
          </div>
        </nav>
      )}
    </header>
  );
};