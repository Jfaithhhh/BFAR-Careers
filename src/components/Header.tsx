import React from 'react';
import { Briefcase, ClipboardList, ShieldCheck, UserCheck } from 'lucide-react';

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

const PORTAL_NAV_LABEL_STYLE: React.CSSProperties = {
  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  fontSize: '14px',
};

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  openCount = 0,
  internalCount = 0,
  isAdminAuthenticated = false,
  hideNavTabs = false,
  isExternalApplicantSession = false,
}) => {
  const showInternalTab = !isExternalApplicantSession;

  return (
    <header className="w-full bg-white border-b border-[#DCE2E8] shadow-2xs">
      <div className="w-full bg-[#071A2F] text-white px-4 sm:px-6 lg:px-8 py-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C69214]">
              Department of Agriculture &bull; Bureau of Fisheries and Aquatic Resources
            </p>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-white leading-snug">
              DA-BFAR Online Recruitment &amp; Application Management Portal
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('admin')}
            aria-current={activeTab === 'admin' ? 'page' : undefined}
            style={PORTAL_NAV_LABEL_STYLE}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg border text-sm font-semibold inline-flex items-center justify-center text-center gap-2 transition-colors cursor-pointer shrink-0 self-start sm:self-center focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#C69214] ${
              activeTab === 'admin'
                ? 'bg-[#C69214] text-[#071A2F] border-[#C69214]'
                : 'bg-[#0F3557] hover:bg-[#164773] text-white border-[#C69214]/40'
            }`}
          >
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                activeTab === 'admin' ? 'text-[#071A2F]' : 'text-[#C69214]'
              }`}
            />
            <span className="leading-snug">
              {isAdminAuthenticated ? 'HR ADMIN PORTAL' : 'HR ADMIN / HRMPSB'}
            </span>
          </button>
        </div>
      </div>

      {!hideNavTabs && (
        <nav
          aria-label="Primary Portal Navigation"
          className="w-full px-4 sm:px-6 lg:px-8 py-2.5 bg-white"
        >
          <div
            className={`grid grid-cols-1 gap-2.5 ${
              showInternalTab ? 'lg:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveTab('jobs')}
              aria-current={activeTab === 'jobs' ? 'page' : undefined}
              style={PORTAL_NAV_LABEL_STYLE}
              className={`min-h-[42px] w-full px-4 py-2 rounded-lg text-sm font-semibold uppercase tracking-wide flex items-center justify-center text-center gap-2 flex-wrap transition-colors cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F3557] ${
                activeTab === 'jobs'
                  ? 'bg-[#0F3557] text-white shadow-2xs'
                  : 'bg-[#F6F7F9] hover:bg-slate-200/70 text-[#0F172A] border border-[#DCE2E8]'
              }`}
            >
              <Briefcase className="w-4 h-4 shrink-0" />
              <span className="leading-snug">PLANTILLA VACANCIES</span>
              {openCount > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-bold leading-none whitespace-nowrap shrink-0 ${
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
                style={PORTAL_NAV_LABEL_STYLE}
                className={`min-h-[42px] w-full px-4 py-2 rounded-lg text-sm font-semibold uppercase tracking-wide flex items-center justify-center text-center gap-2 flex-wrap transition-colors cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F3557] ${
                  activeTab === 'internal'
                    ? 'bg-[#0F3557] text-white shadow-2xs'
                    : 'bg-[#F6F7F9] hover:bg-slate-200/70 text-[#0F172A] border border-[#DCE2E8]'
                }`}
              >
                <UserCheck className="w-4 h-4 shrink-0" />
                <span className="leading-snug">INTERNAL RECRUITMENT (BFAR PERSONNEL)</span>
                {internalCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-bold leading-none whitespace-nowrap shrink-0 ${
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
              style={PORTAL_NAV_LABEL_STYLE}
              className={`min-h-[42px] w-full px-4 py-2 rounded-lg text-sm font-semibold uppercase tracking-wide flex items-center justify-center text-center gap-2 flex-wrap transition-colors cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#0F3557] ${
                activeTab === 'track'
                  ? 'bg-[#0F3557] text-white shadow-2xs'
                  : 'bg-[#F6F7F9] hover:bg-slate-200/70 text-[#0F172A] border border-[#DCE2E8]'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span className="leading-snug">TRACK APPLICATION STATUS</span>
            </button>
          </div>
        </nav>
      )}
    </header>
  );
};