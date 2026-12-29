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
  isSignedIn?: boolean;
  onAdminAuthChange?: (authenticated: boolean) => void;
  onDirectAdminLoginSuccess?: () => void;
  hideNavTabs?: boolean;
  hidePortalTabs?: boolean;
  isExternalApplicantSession?: boolean;
  showPlantillaNotice?: boolean;
}

const MERRIWEATHER_FONT_STYLE: React.CSSProperties = {
  fontFamily: "'Merriweather', Georgia, 'Times New Roman', serif",
};

const OFFICIAL_CAREERS_URL =
  'https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/';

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
    return `PST: ${formatted}`;
  } catch {
    return 'PST: Asia/Manila';
  }
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  openCount = 0,
  internalCount = 0,
  isAdminAuthenticated = false,
  isSignedIn = false,
  onAdminAuthChange,
  hideNavTabs = false,
  hidePortalTabs = false,
  isExternalApplicantSession = false,
  showPlantillaNotice = true,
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
  const displayComplianceCard = showPlantillaNotice && activeTab === 'jobs';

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
      className="w-full bg-white border-b border-[#DCE2E8] text-[#0F172A] overflow-x-hidden"
      style={MERRIWEATHER_FONT_STYLE}
    >
      {/* Top GOVPH Utility Bar */}
      <div
        style={{ backgroundColor: '#071A2F', color: '#ffffff' }}
        className="w-full bg-[#071A2F] text-white px-4 sm:px-6 lg:px-8 py-2 text-xs border-b border-[#C69214]/40"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="bg-[#C69214] text-[#071A2F] font-black px-2 py-0.5 rounded-xs text-[10px] tracking-wider uppercase shrink-0">
              GOVPH
            </span>
            <span className="font-bold tracking-wide uppercase text-white truncate">
              Republic of the Philippines
            </span>
            <span className="text-slate-400 hidden sm:inline">|</span>
            <span className="text-slate-200 hidden md:inline truncate">
              Recruitment &amp; Promotion Portal
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-[#C69214] tabular-nums hidden sm:inline">
              {pstLabel}
            </span>

            {!isSignedIn && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                aria-current={activeTab === 'admin' ? 'page' : undefined}
                className={`h-7 px-2.5 rounded-md border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'admin'
                    ? 'bg-[#C69214] text-[#071A2F] border-[#C69214]'
                    : 'bg-[#0F3557] hover:bg-[#024794] text-white border-white/20'
                }`}
              >
                <LogIn className="w-3.5 h-3.5 text-[#C69214] shrink-0" />
                <span>{isAdminAuthenticated ? 'Staff Portal' : 'Staff Sign In'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleAdminSwitchToggle}
              aria-pressed={isHrAdminMode}
              title="Toggle HR & HRMPSB Portal mode"
              className={`h-7 pl-2.5 pr-1.5 rounded-full border inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                isHrAdminMode
                  ? 'bg-[#0F3557] border-[#C69214] text-white'
                  : 'bg-[#0F3557] hover:bg-[#024794] border-white/20 text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#C69214] shrink-0" />
              <span>HR &amp; HRMPSB Portal</span>
              <span
                className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 ${
                  isHrAdminMode ? 'bg-[#0D4F3C] text-emerald-300' : 'bg-white/25 text-white'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-current" />
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Compact Agency Masthead + Balanced Right-Side Compliance Box */}
      <div className="w-full bg-white px-4 sm:px-6 lg:px-8 py-3.5 border-b border-[#DCE2E8]">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              {activeGovSealSrc && (
                <img
                  src={activeGovSealSrc}
                  alt="Republic of the Philippines Seal"
                  onError={() => setGovSealSrcIdx((prev) => prev + 1)}
                  className="w-12 h-12 sm:w-16 sm:h-16 object-contain shrink-0"
                />
              )}
              {activeBfarLogoSrc && (
                <img
                  src={activeBfarLogoSrc}
                  alt="Department of Agriculture - Bureau of Fisheries and Aquatic Resources"
                  onError={() => setBfarLogoSrcIdx((prev) => prev + 1)}
                  className="w-12 h-12 sm:w-16 sm:h-16 object-contain shrink-0"
                />
              )}
            </div>

            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Republic of the Philippines &bull; Department of Agriculture
              </p>
              <h1 className="text-base sm:text-xl lg:text-2xl font-black tracking-tight text-[#0F3557] uppercase leading-tight">
                Bureau of Fisheries and Aquatic Resources
              </h1>
              <p className="text-xs text-[#475569] truncate">
                <span className="font-bold text-[#0D4F3C]">
                  Central Office (NCR) &bull; Quezon City
                </span>
                {' · '}Fisheries Building Complex, BPI Compound, Diliman
                {' · '}
                <span className="font-semibold text-[#0F3557]">HRMPSB</span>
              </p>
            </div>
          </div>

          {displayComplianceCard && (
            <div className="w-full xl:max-w-lg bg-[#F6F7F9] border border-[#DCE2E8] border-l-4 border-l-[#0F3557] rounded-xs px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-[#0F3557] leading-tight">
                    DA-BFAR Central Office Plantilla Vacancies
                  </span>
                  <span className="bg-[#0F3557] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-xs uppercase tracking-wider whitespace-nowrap">
                    RA 7041 / CSC Compliant
                  </span>
                </div>
                <p className="text-[10px] text-[#475569] leading-snug">
                  Synchronized with official Plantilla publications at BFAR Central Office, Diliman,
                  Quezon City.
                </p>
              </div>

              <a
                href={OFFICIAL_CAREERS_URL}
                target="_blank"
                rel="noreferrer"
                className="h-7 bg-[#071A2F] hover:bg-[#0F3557] text-white border border-[#C69214]/50 px-2.5 rounded-xs text-[10px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors self-start sm:self-center"
              >
                <span>Verify on Official Portal</span>
                <ExternalLink className="w-3 h-3 text-[#C69214]" />
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Unified Navigation Strip */}
      {!hideNavTabs && !hidePortalTabs && (
        <nav
          aria-label="Primary Portal Navigation"
          className="w-full px-4 sm:px-6 lg:px-8 py-2.5 bg-[#F6F7F9] flex items-center justify-center"
        >
          <div
            role="tablist"
            aria-label="Portal sections"
            className="inline-flex flex-wrap items-center justify-center bg-white p-1 rounded-lg border border-[#DCE2E8] gap-1 sm:gap-0 sm:divide-x sm:divide-[#DCE2E8] max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'jobs'}
              aria-current={activeTab === 'jobs' ? 'page' : undefined}
              onClick={() => setActiveTab('jobs')}
              className={`min-h-9 px-3.5 py-1.5 rounded-md sm:rounded-none sm:rounded-l-md text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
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
                  className={`px-1.5 py-0.5 rounded-xs text-[11px] font-bold leading-none tabular-nums ${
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
                  className={`min-h-9 px-3.5 py-1.5 rounded-md sm:rounded-none text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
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
                  <span>Internal Application</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'internal'}
                  aria-current={activeTab === 'internal' ? 'page' : undefined}
                  onClick={() => setActiveTab('internal')}
                  className={`min-h-9 px-3.5 py-1.5 rounded-md sm:rounded-none text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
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
                  <span>Internal Recruitment</span>
                  {internalCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-xs text-[11px] font-bold leading-none tabular-nums ${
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
              className={`min-h-9 px-3.5 py-1.5 rounded-md sm:rounded-none sm:rounded-r-md text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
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