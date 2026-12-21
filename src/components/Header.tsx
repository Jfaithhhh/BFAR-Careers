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
  hidePortalTabs?: boolean;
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
  hidePortalTabs = false,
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
      className="w-full bg-white border-b border-[#DCE2E8] shadow-2xs text-[#0F172A] overflow-x-hidden"
      style={MERRIWEATHER_FONT_STYLE}
    >
      {/* Top GOVPH Utility Bar */}
      <div
        style={{ backgroundColor: '#071A2F', color: '#ffffff' }}
        className="w-full bg-[#071A2F] text-white px-4 sm:px-6 lg:px-8 py-2 text-xs border-b border-[#C69214]/40"
      >
        <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="bg-[#C69214] text-[#071A2F] font-black px-2 py-0.5 rounded-xs text-[10px] tracking-wider uppercase shrink-0">
              GOVPH
            </span>
            <span className="font-bold tracking-wide uppercase text-white">
              Republic of the Philippines
            </span>
            <span className="text-slate-400 hidden sm:inline">|</span>
            <span className="text-slate-200 truncate">
              Recruitment &amp; Promotion Portal
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-start sm:justify-end gap-1.5 sm:gap-2 w-full xl:w-auto min-w-0">
            <span className="text-[10px] sm:text-[11px] font-normal text-[#C69214] tabular-nums">
              {pstLabel}
            </span>
            <a
              href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
              target="_blank"
              rel="noreferrer"
              className="text-white hover:text-[#C69214] inline-flex items-center gap-1 underline-offset-2 hover:underline text-[10px] sm:text-[11px]"
            >
              <span>bfar.da.gov.ph/careers</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#C69214] shrink-0" />
            </a>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-full">
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                aria-current={activeTab === 'admin' ? 'page' : undefined}
                className={`min-h-7 px-2.5 sm:px-3 py-1 rounded-md border text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'admin'
                    ? 'bg-[#C69214] text-[#071A2F] border-[#C69214]'
                    : 'bg-[#0F3557] hover:bg-[#024794] text-white border-white/20'
                }`}
              >
                <LogIn className="w-3.5 h-3.5 text-[#C69214] shrink-0" />
                <span>{isAdminAuthenticated ? 'Staff Portal' : 'Staff Sign In'}</span>
              </button>

              <button
                type="button"
                onClick={handleAdminSwitchToggle}
                aria-pressed={isHrAdminMode}
                title="Toggle HR & HRMPSB Portal mode"
                className={`min-h-7 pl-2.5 sm:pl-3 pr-1.5 py-1 rounded-full border inline-flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-bold cursor-pointer transition-colors max-w-full ${
                  isHrAdminMode
                    ? 'bg-[#0F3557] border-[#C69214] text-white'
                    : 'bg-[#0F3557] hover:bg-[#024794] border-white/20 text-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#C69214] shrink-0" />
                <span className="text-left leading-tight">
                  HR &amp; HRMPSB Portal (Restricted)
                </span>
                <span
                  className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                    isHrAdminMode ? 'bg-[#0D4F3C] text-emerald-300' : 'bg-white/25 text-white'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-current" />
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Agency Masthead */}
      <div className="w-full bg-white px-4 sm:px-6 lg:px-8 py-5 border-b border-[#DCE2E8]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 sm:gap-5 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {activeGovSealSrc && (
                <img
                  src={activeGovSealSrc}
                  alt="Republic of the Philippines Seal"
                  onError={() => setGovSealSrcIdx((prev) => prev + 1)}
                  className="w-14 h-14 sm:w-20 sm:h-20 object-contain shrink-0"
                />
              )}

              {activeBfarLogoSrc && (
                <img
                  src={activeBfarLogoSrc}
                  alt="Department of Agriculture - Bureau of Fisheries and Aquatic Resources"
                  onError={() => setBfarLogoSrcIdx((prev) => prev + 1)}
                  className="w-14 h-14 sm:w-20 sm:h-20 object-contain shrink-0"
                />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#475569] leading-snug">
                Republic of the Philippines &bull; Department of Agriculture
              </p>
              <h1 className="text-base sm:text-2xl lg:text-[26px] font-black tracking-tight text-[#0F3557] uppercase leading-tight">
                Bureau of Fisheries and Aquatic Resources
              </h1>
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                <span className="bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/60 font-bold px-2.5 py-0.5 rounded-xs">
                  Central Office (NCR) &bull; Quezon City
                </span>
                <span className="text-[#475569]">
                  Fisheries Building Complex, BPI Compound, Brgy. Vasra, Visayas Avenue, Diliman
                </span>
                <span className="text-slate-300 hidden xl:inline">|</span>
                <span className="font-bold text-[#0F3557]">
                  Human Resource Merit Promotion and Selection Board (HRMPSB)
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Unified Segmented Navigation Strip (Plantilla Vacancies + Track Application Status) */}
      {!hideNavTabs && !hidePortalTabs && (
        <nav
          aria-label="Primary Portal Navigation"
          className="w-full px-4 sm:px-6 lg:px-8 py-3 bg-[#F6F7F9] flex items-center justify-center"
        >
          <div
            role="tablist"
            aria-label="Portal sections"
            className="inline-flex flex-wrap items-center justify-center bg-white p-1 rounded-lg border border-[#DCE2E8] shadow-2xs gap-1 sm:gap-0 sm:divide-x sm:divide-[#DCE2E8] max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'jobs'}
              aria-current={activeTab === 'jobs' ? 'page' : undefined}
              onClick={() => setActiveTab('jobs')}
              className={`min-h-9 sm:h-10 px-3 sm:px-4 py-1.5 sm:py-0 rounded-md sm:rounded-none sm:rounded-l-md text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                activeTab === 'jobs'
                  ? 'bg-[#0F3557] text-white'
                  : 'bg-white hover:bg-[#F6F7F9] text-[#0F172A]'
              }`}
            >
              <Briefcase
                className={`w-4 h-4 shrink-0 ${
                  activeTab === 'jobs' ? 'text-[#C69214]' : 'text-[#0F3557]'
                }`}
              />
              <span>Plantilla Vacancies</span>
              {openCount > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-xs text-[11px] font-bold leading-none tabular-nums ${
                    activeTab === 'jobs'
                      ? 'bg-[#C69214] text-[#071A2F]'
                      : 'bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/50'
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
                  role="tab"
                  aria-selected={activeTab === 'apply'}
                  aria-current={activeTab === 'apply' ? 'page' : undefined}
                  onClick={() => setActiveTab('apply')}
                  className={`min-h-9 sm:h-10 px-3 sm:px-4 py-1.5 sm:py-0 rounded-md sm:rounded-none text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    activeTab === 'apply'
                      ? 'bg-[#0F3557] text-white'
                      : 'bg-white hover:bg-[#F6F7F9] text-[#0F172A]'
                  }`}
                >
                  <FileText
                    className={`w-4 h-4 shrink-0 ${
                      activeTab === 'apply' ? 'text-[#C69214]' : 'text-[#0F3557]'
                    }`}
                  />
                  <span>Internal Application (Fast-Fill)</span>
                  <span
                    className={`px-2 py-0.5 rounded-xs text-[10px] font-bold uppercase leading-none ${
                      activeTab === 'apply'
                        ? 'bg-[#C69214] text-[#071A2F]'
                        : 'bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/50'
                    }`}
                  >
                    Staff Only
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'internal'}
                  aria-current={activeTab === 'internal' ? 'page' : undefined}
                  onClick={() => setActiveTab('internal')}
                  className={`min-h-9 sm:h-10 px-3 sm:px-4 py-1.5 sm:py-0 rounded-md sm:rounded-none text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    activeTab === 'internal'
                      ? 'bg-[#0F3557] text-white'
                      : 'bg-white hover:bg-[#F6F7F9] text-[#0F172A]'
                  }`}
                >
                  <UserCheck
                    className={`w-4 h-4 shrink-0 ${
                      activeTab === 'internal' ? 'text-[#C69214]' : 'text-[#0D4F3C]'
                    }`}
                  />
                  <span>Internal Recruitment (BFAR Personnel)</span>
                  <span
                    className={`px-2 py-0.5 rounded-xs text-[10px] font-bold uppercase leading-none ${
                      activeTab === 'internal'
                        ? 'bg-[#C69214] text-[#071A2F]'
                        : 'bg-emerald-50 text-[#0D4F3C] border border-emerald-200'
                    }`}
                  >
                    Promotion Hub
                  </span>
                  {internalCount > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-xs text-[11px] font-bold leading-none tabular-nums ${
                        activeTab === 'internal'
                          ? 'bg-[#C69214] text-[#071A2F]'
                          : 'bg-[#0F3557] text-white'
                      }`}
                    >
                      {internalCount}
                    </span>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'track'}
              aria-current={activeTab === 'track' ? 'page' : undefined}
              onClick={() => setActiveTab('track')}
              className={`min-h-9 sm:h-10 px-3 sm:px-4 py-1.5 sm:py-0 rounded-md sm:rounded-none sm:rounded-r-md text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                activeTab === 'track'
                  ? 'bg-[#0F3557] text-white'
                  : 'bg-white hover:bg-[#F6F7F9] text-[#0F172A]'
              }`}
            >
              <ClipboardList
                className={`w-4 h-4 shrink-0 ${
                  activeTab === 'track' ? 'text-[#C69214]' : 'text-[#475569]'
                }`}
              />
              <span>Track Application Status</span>
            </button>
          </div>
        </nav>
      )}
    </header>
  );
};