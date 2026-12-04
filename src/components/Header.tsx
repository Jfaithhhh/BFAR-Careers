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

const MERRIWEATHER_FONT_STYLE: React.CSSProperties = {
  fontFamily: "'Merriweather', Georgia, 'Times New Roman', serif",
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
  const [govSealSrcIdx, setGovSealSrcIdx] = useState(0);
  const [bfarLogoSrcIdx, setBfarLogoSrcIdx] = useState(0);

  const govSealCandidates = [
    '/assets/ph_coat_of_arms_transparent.png',
    '/assets/ph_coat_of_arms.png',
    '/govph-seal.png',
  ];
  const bfarLogoCandidates = [
    '/assets/bfar_da_logo_transparent.png',
    '/assets/bfar_da_logo.png',
    '/bfar-logo.png',
  ];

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

  const activeGovSealSrc =
    govSealSrcIdx < govSealCandidates.length ? govSealCandidates[govSealSrcIdx] : null;
  const activeBfarLogoSrc =
    bfarLogoSrcIdx < bfarLogoCandidates.length ? bfarLogoCandidates[bfarLogoSrcIdx] : null;

  return (
    <header
      className="w-full bg-white border-b border-slate-200 shadow-2xs text-slate-800"
      style={MERRIWEATHER_FONT_STYLE}
    >
      {/* Top GOVPH Utility Bar */}
      <div
        style={{ backgroundColor: '#024794', color: '#ffffff' }}
        className="w-full bg-[#024794] text-white px-4 sm:px-6 lg:px-8 py-2 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="bg-[#C69214] text-[#071A2F] font-black px-2 py-0.5 rounded-xs text-[10px] tracking-wider uppercase shrink-0 whitespace-nowrap">
              GOVPH
            </span>
            <span className="font-bold tracking-wide uppercase text-white whitespace-nowrap">
              Republic of the Philippines
            </span>
            <span className="text-sky-200/70 hidden sm:inline">|</span>
            <span className="text-sky-100 truncate">
              Internal Recruitment &amp; Personnel Promotion Portal
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
            <span className="text-[11px] font-normal text-[#FCD34D] tabular-nums whitespace-nowrap">
              {pstLabel}
            </span>
            <a
              href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
              target="_blank"
              rel="noreferrer"
              className="text-white hover:text-[#FCD34D] inline-flex items-center gap-1 underline-offset-2 hover:underline shrink-0 text-[11px] whitespace-nowrap"
            >
              <span>bfar.da.gov.ph/careers</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
            </a>

            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              aria-current={activeTab === 'admin' ? 'page' : undefined}
              className={`h-7 px-3 rounded-md border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activeTab === 'admin'
                  ? 'bg-[#C69214] text-[#071A2F] border-[#C69214]'
                  : 'bg-[#033670] hover:bg-[#042B59] text-white border-white/25'
              }`}
            >
              <LogIn className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
              <span>{isAdminAuthenticated ? 'Staff Portal' : 'Staff Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={handleAdminSwitchToggle}
              aria-pressed={isHrAdminMode}
              title="Toggle HR & HRMPSB Portal mode"
              className={`h-7 pl-3 pr-1.5 rounded-full border inline-flex items-center gap-2 text-[11px] font-bold cursor-pointer shrink-0 whitespace-nowrap transition-colors ${
                isHrAdminMode
                  ? 'bg-[#033670] border-[#C69214] text-white'
                  : 'bg-[#033670]/90 hover:bg-[#042B59] border-white/25 text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
              <span>HR &amp; HRMPSB Portal (Restricted)</span>
              <span
                className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                  isHrAdminMode ? 'bg-emerald-400 text-[#071A2F]' : 'bg-white/25 text-white'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-current" />
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Agency Masthead */}
      <div className="w-full bg-white px-4 sm:px-6 lg:px-8 py-5 border-b border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              {activeGovSealSrc && (
                <img
                  src={activeGovSealSrc}
                  alt="Republic of the Philippines Seal"
                  onError={() => setGovSealSrcIdx((prev) => prev + 1)}
                  className="w-16 h-16 sm:w-20 sm:h-20 object-contain shrink-0"
                />
              )}

              {activeBfarLogoSrc && (
                <img
                  src={activeBfarLogoSrc}
                  alt="Department of Agriculture - Bureau of Fisheries and Aquatic Resources"
                  onError={() => setBfarLogoSrcIdx((prev) => prev + 1)}
                  className="w-16 h-16 sm:w-20 sm:h-20 object-contain shrink-0"
                />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 leading-snug">
                Republic of the Philippines &bull; Department of Agriculture
              </p>
              <h1 className="text-lg sm:text-2xl lg:text-[26px] font-black tracking-tight text-[#024794] uppercase leading-tight">
                Bureau of Fisheries and Aquatic Resources
              </h1>
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                <span className="bg-[#FBF7EC] text-[#9A6B00] border border-[#C69214]/60 font-bold px-2.5 py-0.5 rounded-xs whitespace-nowrap">
                  Central Office (NCR) &bull; Quezon City
                </span>
                <span className="text-slate-600">
                  Fisheries Building Complex, BPI Compound, Brgy. Vasra, Visayas Avenue, Diliman
                </span>
                <span className="text-slate-300 hidden xl:inline">|</span>
                <span className="font-bold text-[#024794]">
                  Human Resource Merit Promotion and Selection Board (HRMPSB)
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Action Strip */}
      {!hideNavTabs && (
        <nav
          aria-label="Primary Portal Navigation"
          className="w-full px-4 sm:px-6 lg:px-8 py-3 bg-white flex flex-wrap items-center justify-center gap-2.5 sm:gap-3"
        >
          <button
            type="button"
            onClick={() => setActiveTab('jobs')}
            aria-current={activeTab === 'jobs' ? 'page' : undefined}
            className={`h-10 sm:h-11 px-5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'jobs'
                ? 'bg-[#024794] text-white border-[#024794] shadow-2xs'
                : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
            }`}
          >
            <Briefcase
              className={`w-4 h-4 shrink-0 ${
                activeTab === 'jobs' ? 'text-[#FCD34D]' : 'text-[#024794]'
              }`}
            />
            <span>Plantilla Vacancies</span>
            {openCount > 0 && (
              <span
                className={`px-2 py-0.5 rounded-md text-xs font-bold leading-none tabular-nums ${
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
                className={`h-10 sm:h-11 px-5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'apply'
                    ? 'bg-amber-50 border-amber-400 text-amber-950 shadow-2xs'
                    : 'bg-white hover:bg-amber-50/50 text-slate-800 border-slate-300'
                }`}
              >
                <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Internal Application (Fast-Fill)</span>
                <span className="bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded text-[10px] font-bold uppercase leading-none">
                  Staff Only
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('internal')}
                aria-current={activeTab === 'internal' ? 'page' : undefined}
                className={`h-10 sm:h-11 px-5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'internal'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-2xs'
                    : 'bg-white hover:bg-emerald-50/40 text-slate-800 border-slate-300'
                }`}
              >
                <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Internal Recruitment (BFAR Personnel)</span>
                <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded text-[10px] font-bold uppercase leading-none">
                  Promotion Hub
                </span>
                {internalCount > 0 && (
                  <span className="bg-[#0F3557] text-white px-2 py-0.5 rounded text-xs font-bold leading-none tabular-nums">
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
            className={`h-10 sm:h-11 px-5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'track'
                ? 'bg-[#024794] text-white border-[#024794] shadow-2xs'
                : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
            }`}
          >
            <ClipboardList
              className={`w-4 h-4 shrink-0 ${
                activeTab === 'track' ? 'text-[#FCD34D]' : 'text-slate-600'
              }`}
            />
            <span>Track Application Status</span>
          </button>
        </nav>
      )}
    </header>
  );
};