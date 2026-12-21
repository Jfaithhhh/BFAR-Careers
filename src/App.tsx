import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { Header } from './components/Header';
import { PortalSignInGate } from './PortalSignInGate';
import { JobsTable } from './components/JobsTable';
import { ApplicationForm } from './components/ApplicationForm';
import { InternalRecruitmentPortal } from './components/InternalRecruitmentPortal';
import { ApplicationTracker } from './components/ApplicationTracker';
import { AdminPortal } from './components/AdminPortal';
import { Footer } from './components/Footer';
import {
  PlantillaJob,
  ApplicationRecord,
  InternalEmployeeProfile,
  PortalRole,
  PortalUserProfile,
} from './types';
import {
  ActivePortalPov,
  canViewApplicationRecord,
  isVacancyVisibleForRole,
} from './lib/portalSession';
import { auth, db, signOutUser } from './lib/firebase';
import { getPortalUserProfile } from './lib/portalAuthService';
import {
  subscribeToApplications,
  subscribeToJobVacancies,
} from './lib/firestoreService';

const SEED_ADMIN_EMAILS = ['jaiciervo7@gmail.com'];
const ROLE_SESSION_STORAGE_KEY = 'bfar_active_portal_role';

const SERIF_HEADING_STYLE: React.CSSProperties = {
  fontFamily: "'Cormorant Garamond', Georgia, 'Times New Roman', serif",
};

const PORTAL_BODY_STYLE: React.CSSProperties = {
  fontFamily:
    "'DM Sans', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

function readPersistedPortalRole(): PortalRole | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(ROLE_SESSION_STORAGE_KEY);
    if (val === 'bfar_employee' || val === 'external_applicant') {
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writePersistedPortalRole(role: PortalRole | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (role) {
      window.sessionStorage.setItem(ROLE_SESSION_STORAGE_KEY, role);
    } else {
      window.sessionStorage.removeItem(ROLE_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function isSeedAdminEmail(email?: string | null): boolean {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return false;
  return SEED_ADMIN_EMAILS.includes(normalized);
}

async function isAuthorizedHrAdminEmail(email?: string | null): Promise<boolean> {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return false;
  if (isSeedAdminEmail(normalized)) {
    return true;
  }
  try {
    const q = query(collection(db, 'authorized_staff'), where('email', '==', normalized));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const staffDoc = snap.docs[0].data() as { active?: boolean };
      return staffDoc.active !== false;
    }
  } catch {
    return false;
  }
  return false;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'jobs' | 'apply' | 'internal' | 'track' | 'admin'>('jobs');
  const [selectedGateOption, setSelectedGateOption] = useState<ActivePortalPov>('bfar_employee');
  const [portalRole, setPortalRole] = useState<PortalRole | null>(() => readPersistedPortalRole());
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [portalUser, setPortalUser] = useState<PortalUserProfile | null>(null);
  const [firebaseAuthUser, setFirebaseAuthUser] = useState<User | null>(() => auth.currentUser);
  const [isCheckingPortalAuth, setIsCheckingPortalAuth] = useState<boolean>(() => Boolean(auth.currentUser));
  const [jobs, setJobs] = useState<PlantillaJob[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [selectedJobIdForApply, setSelectedJobIdForApply] = useState<string>('');
  const [selectedInternalProfile, setSelectedInternalProfile] = useState<InternalEmployeeProfile | undefined>(undefined);
  const [activeTrackingCode, setActiveTrackingCode] = useState<string>('');
  const [isLoadingJobs, setIsLoadingJobs] = useState(true);

  const isSigningOutRef = useRef(false);
  const authRequestIdRef = useRef(0);

  const isLoggedInAdminSession = Boolean(isAdminAuthenticated);

  const effectiveRole: ActivePortalPov | null = isLoggedInAdminSession
    ? 'hr_admin'
    : (portalUser?.role as ActivePortalPov | undefined) ||
      (portalRole as ActivePortalPov | null) ||
      readPersistedPortalRole() ||
      (firebaseAuthUser
        ? (firebaseAuthUser.email || '').toLowerCase().endsWith('@bfar.da.gov.ph')
          ? 'bfar_employee'
          : 'external_applicant'
        : null);

  const isExternalApplicantSession =
    !isLoggedInAdminSession && effectiveRole === 'external_applicant';

  const isAdminView = !isExternalApplicantSession && isLoggedInAdminSession;

  const activeUserEmail = portalUser?.email || firebaseAuthUser?.email || '';

  useEffect(() => {
    if (isExternalApplicantSession && activeTab === 'internal') {
      setActiveTab('jobs');
    }
  }, [isExternalApplicantSession, activeTab]);

  useEffect(() => {
    if (isLoggedInAdminSession && activeTab !== 'admin') {
      setActiveTab('admin');
    } else if (!isLoggedInAdminSession && activeTab === 'admin') {
      setActiveTab('jobs');
    }
  }, [isLoggedInAdminSession, activeTab]);

  useEffect(() => {
    let isMounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!isMounted) return;
      if (isSigningOutRef.current) return;

      const requestId = ++authRequestIdRef.current;
      setFirebaseAuthUser(firebaseUser);

      if (!firebaseUser) {
        setPortalUser(null);
        setPortalRole(null);
        writePersistedPortalRole(null);
        setIsAdminAuthenticated(false);
        setApplications([]);
        setIsCheckingPortalAuth(false);
        return;
      }

      setIsCheckingPortalAuth(true);
      try {
        const [authorizedByEmail, profile] = await Promise.all([
          isAuthorizedHrAdminEmail(firebaseUser.email),
          getPortalUserProfile(firebaseUser.uid),
        ]);

        if (!isMounted || isSigningOutRef.current || requestId !== authRequestIdRef.current) {
          return;
        }

        const isHrAdmin =
          Boolean(authorizedByEmail) || (profile?.role as string) === 'hr_admin';

        setIsAdminAuthenticated(isHrAdmin);

        if (isHrAdmin) {
          setSelectedGateOption('hr_admin');
          setActiveTab('admin');
          setPortalUser(null);
          setPortalRole(null);
          writePersistedPortalRole(null);
        } else if (profile) {
          const isVerified = Boolean(profile.emailVerified || firebaseUser.emailVerified);
          const lockedRole: PortalRole =
            profile.role ||
            readPersistedPortalRole() ||
            ((firebaseUser.email || '').toLowerCase().endsWith('@bfar.da.gov.ph')
              ? 'bfar_employee'
              : 'external_applicant');
          const resolvedProfile: PortalUserProfile = {
            ...profile,
            role: lockedRole,
            email: profile.email || firebaseUser.email || '',
            emailVerified: isVerified,
          };
          writePersistedPortalRole(lockedRole);
          setPortalUser((prev) =>
            prev ? { ...prev, ...resolvedProfile, role: prev.role || lockedRole } : resolvedProfile
          );
          setPortalRole((prev) => prev || lockedRole);
        } else {
          const persistedRole = readPersistedPortalRole();
          const fallbackEmail = (firebaseUser.email || '').trim().toLowerCase();
          const fallbackRole: PortalRole =
            persistedRole ||
            (fallbackEmail.endsWith('@bfar.da.gov.ph')
              ? 'bfar_employee'
              : 'external_applicant');
          writePersistedPortalRole(fallbackRole);
          const fallbackProfile: PortalUserProfile = {
            uid: firebaseUser.uid,
            role: fallbackRole,
            email: firebaseUser.email || '',
            fullName: firebaseUser.displayName || fallbackEmail.split('@')[0] || 'Applicant',
            emailVerified: Boolean(firebaseUser.emailVerified),
            createdAt: new Date().toISOString(),
          };
          setPortalRole((prev) => prev || fallbackRole);
          setPortalUser((prev) =>
            prev ? { ...prev, role: prev.role || fallbackRole } : fallbackProfile
          );
        }
      } catch {
        if (!isMounted || isSigningOutRef.current || requestId !== authRequestIdRef.current) {
          return;
        }
        const persistedRole = readPersistedPortalRole();
        const fallbackEmail = (firebaseUser.email || '').trim().toLowerCase();
        const fallbackRole: PortalRole =
          persistedRole ||
          (fallbackEmail.endsWith('@bfar.da.gov.ph')
            ? 'bfar_employee'
            : 'external_applicant');
        writePersistedPortalRole(fallbackRole);
        const fallbackProfile: PortalUserProfile = {
          uid: firebaseUser.uid,
          role: fallbackRole,
          email: firebaseUser.email || '',
          fullName: firebaseUser.displayName || fallbackEmail.split('@')[0] || 'Applicant',
          emailVerified: Boolean(firebaseUser.emailVerified),
          createdAt: new Date().toISOString(),
        };
        setPortalRole((prev) => prev || fallbackRole);
        setPortalUser((prev) =>
          prev ? { ...prev, role: prev.role || fallbackRole } : fallbackProfile
        );
        setIsAdminAuthenticated(false);
      } finally {
        if (isMounted && requestId === authRequestIdRef.current) {
          setIsCheckingPortalAuth(false);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const unsubVacancies = subscribeToJobVacancies((firestoreJobs) => {
      setJobs(firestoreJobs || []);
      setIsLoadingJobs(false);
    });

    return () => {
      unsubVacancies();
    };
  }, []);

  useEffect(() => {
    if (!firebaseAuthUser) {
      setApplications([]);
      return;
    }

    const unsubApplications = subscribeToApplications((firestoreApps) => {
      setApplications(firestoreApps || []);
    });

    return () => {
      unsubApplications();
    };
  }, [firebaseAuthUser]);

  const resetToFrontPageState = () => {
    setSelectedInternalProfile(undefined);
    setSelectedJobIdForApply('');
    setActiveTrackingCode('');
    setSelectedGateOption('bfar_employee');
    setActiveTab('jobs');
  };

  const handleReturnToFrontPage = () => {
    resetToFrontPageState();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGateAuthenticatedUser = (profile: PortalUserProfile) => {
    isSigningOutRef.current = false;
    authRequestIdRef.current += 1;
    setIsCheckingPortalAuth(false);
    setFirebaseAuthUser((prev) => prev || auth.currentUser);

    if ((profile.role as string) === 'hr_admin') {
      setIsAdminAuthenticated(true);
      setSelectedGateOption('hr_admin');
      setActiveTab('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const lockedRole: PortalRole =
      profile.role ||
      (selectedGateOption === 'external_applicant' ? 'external_applicant' : 'bfar_employee');

    writePersistedPortalRole(lockedRole);

    const normalizedProfile: PortalUserProfile = {
      ...profile,
      role: lockedRole,
      email: profile.email || auth.currentUser?.email || '',
      fullName:
        profile.fullName ||
        auth.currentUser?.displayName ||
        (profile.email || auth.currentUser?.email || '').split('@')[0] ||
        'Portal User',
      emailVerified: Boolean(profile.emailVerified || auth.currentUser?.emailVerified),
      createdAt: profile.createdAt || new Date().toISOString(),
    };

    setIsAdminAuthenticated(false);
    setSelectedGateOption(lockedRole as ActivePortalPov);
    setPortalUser(normalizedProfile);
    setPortalRole(lockedRole);
    setActiveTab('jobs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePortalSignOut = async () => {
    isSigningOutRef.current = true;
    authRequestIdRef.current += 1;
    writePersistedPortalRole(null);
    setIsAdminAuthenticated(false);
    setPortalUser(null);
    setPortalRole(null);
    setFirebaseAuthUser(null);
    setIsCheckingPortalAuth(false);
    setApplications([]);
    resetToFrontPageState();

    try {
      await signOutUser();
    } catch {
      // Ignore if already signed out
    } finally {
      isSigningOutRef.current = false;
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectJobForApply = (job: PlantillaJob) => {
    setSelectedJobIdForApply(job.id);
    setSelectedInternalProfile(undefined);
    setActiveTab('apply');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectJobForInternalApply = (job: PlantillaJob, profile: InternalEmployeeProfile) => {
    if (isExternalApplicantSession) return;
    setSelectedJobIdForApply(job.id);
    setSelectedInternalProfile(profile);
    setActiveTab('apply');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApplicationSubmitted = (newApp: ApplicationRecord) => {
    setApplications((prev) => [newApp, ...prev.filter((a) => a.id !== newApp.id)]);
    setActiveTrackingCode(newApp.trackingCode);
  };

  const handleNavigateToTrack = (trackingCode: string) => {
    setActiveTrackingCode(trackingCode);
    setActiveTab('track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateApplication = (appId: string, updated: Partial<ApplicationRecord>) => {
    setApplications((prev) =>
      prev.map((a) => (a.id === appId ? { ...a, ...updated } : a))
    );
  };

  const handleAddJob = (newJob: Partial<PlantillaJob>) => {
    if (!newJob.id) return;
    setJobs((prev) => [newJob as PlantillaJob, ...prev.filter((j) => j.id !== newJob.id)]);
  };

  const handleUpdateJob = (jobId: string, updates: Partial<PlantillaJob>) => {
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, ...updates } : j))
    );
  };

  const handleDeleteJob = (jobId: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
  };

  const visibleJobs = jobs.filter((job) =>
    isVacancyVisibleForRole(job, effectiveRole, isAdminView)
  );

  const visibleApplications = applications.filter((app) =>
    canViewApplicationRecord(app, effectiveRole, activeUserEmail, isAdminView)
  );

  const pendingCount = visibleApplications.filter(
    (a) => a.status === 'Submitted' || a.status === 'Document Under Review'
  ).length;

  const internalCount = visibleApplications.filter((a) => a.applicantType === 'internal').length;

  const hasAuthenticatedPortalSession = Boolean(
    isLoggedInAdminSession || portalUser || portalRole || firebaseAuthUser
  );

  const showFrontPageGate =
    !hasAuthenticatedPortalSession && !isCheckingPortalAuth && !isAdminView;

  const hideHeaderNav = showFrontPageGate || isAdminView;
  const hidePortalTabs = hasAuthenticatedPortalSession && !isAdminView;

  const headerActiveTab: 'jobs' | 'apply' | 'internal' | 'track' | 'admin' =
    isExternalApplicantSession && activeTab === 'internal'
      ? 'jobs'
      : isLoggedInAdminSession
      ? 'admin'
      : activeTab === 'admin'
      ? 'jobs'
      : activeTab;

  const handleDirectAdminLoginSuccess = () => {
    isSigningOutRef.current = false;
    authRequestIdRef.current += 1;
    setIsCheckingPortalAuth(false);
    setIsAdminAuthenticated(true);
    setSelectedGateOption('hr_admin');
    setActiveTab('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openHrAdminPortalMode = async () => {
    if (isLoggedInAdminSession) {
      setSelectedGateOption('hr_admin');
      setActiveTab('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (portalUser || portalRole || firebaseAuthUser) {
      isSigningOutRef.current = true;
      authRequestIdRef.current += 1;
      writePersistedPortalRole(null);
      setPortalUser(null);
      setPortalRole(null);
      setFirebaseAuthUser(null);
      setApplications([]);
      try {
        await signOutUser();
      } catch {
        // Ignore if already signed out
      } finally {
        isSigningOutRef.current = false;
      }
    }

    setIsCheckingPortalAuth(false);
    setIsAdminAuthenticated(false);
    setSelectedGateOption('hr_admin');
    setActiveTab('jobs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openVacanciesCount = visibleJobs.filter((j) => j.status === 'Open').length;
  const signedInDisplayName = portalUser?.fullName || activeUserEmail;
  const roleBadgeLabel = isExternalApplicantSession ? 'External Applicant' : 'BFAR Employee';
  const roleBadgeClass = isExternalApplicantSession
    ? 'bg-[#0F3557] text-[#C69214] border border-[#C69214]/50'
    : 'bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/60';

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#0F172A] text-xs leading-normal font-normal tabular-nums"
      style={PORTAL_BODY_STYLE}
    >
      <Header
        activeTab={headerActiveTab}
        setActiveTab={(tab) => {
          if (tab === 'admin') {
            void openHrAdminPortalMode();
            return;
          }
          if (isExternalApplicantSession && tab === 'internal') {
            setActiveTab('jobs');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        pendingCount={pendingCount}
        openCount={openVacanciesCount}
        internalCount={internalCount}
        isAdminAuthenticated={isLoggedInAdminSession}
        onAdminAuthChange={(authenticated) => {
          if (authenticated) {
            handleDirectAdminLoginSuccess();
            return;
          }
          void handlePortalSignOut();
        }}
        onDirectAdminLoginSuccess={handleDirectAdminLoginSuccess}
        hideNavTabs={hideHeaderNav}
        hidePortalTabs={hidePortalTabs}
        isExternalApplicantSession={isExternalApplicantSession}
      />

      <main className="portal-main-maximized flex-1 w-full px-4 sm:px-6 lg:px-8 py-5">
        {isCheckingPortalAuth && !hasAuthenticatedPortalSession && !isAdminView ? (
          <div
            className="bg-white border border-[#DCE2E8] rounded-md p-8 text-center text-sm font-bold text-[#0F3557] shadow-2xs"
            style={SERIF_HEADING_STYLE}
          >
            Checking portal session...
          </div>
        ) : isAdminView ? (
          <AdminPortal
            jobs={visibleJobs}
            applications={visibleApplications}
            onUpdateApplication={handleUpdateApplication}
            onAddJob={handleAddJob}
            onUpdateJob={handleUpdateJob}
            onDeleteJob={handleDeleteJob}
            isExternalAdminAuthenticated={isLoggedInAdminSession}
            onAuthChange={(authenticated) => {
              if (authenticated) {
                setIsAdminAuthenticated(true);
                setActiveTab('admin');
              } else {
                void handlePortalSignOut();
              }
            }}
            onBackToFrontPage={handleReturnToFrontPage}
          />
        ) : showFrontPageGate ? (
          <PortalSignInGate
            selectedOption={selectedGateOption}
            onSelectOption={setSelectedGateOption}
            onAuthenticatedUser={handleGateAuthenticatedUser}
            onProceedToHrPortal={handleDirectAdminLoginSuccess}
            onNavigateToFrontPage={handleReturnToFrontPage}
          />
        ) : (
          <div className="w-full space-y-4">
            {/* Combined Row: Tabs on Left, Active Session Bar on Right */}
            <div className="w-full flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Recruitment Portal Sections"
                className="inline-flex items-center rounded-md border border-[#DCE2E8] bg-white p-1 shadow-2xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'jobs'}
                  onClick={() => setActiveTab('jobs')}
                  className={`inline-flex items-center gap-2 rounded-xs px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'jobs'
                      ? 'bg-[#071A2F] text-white'
                      : 'text-[#071A2F] hover:bg-[#F6F7F9]'
                  }`}
                >
                  <span>Plantilla Vacancies</span>
                  <span
                    className={`rounded-xs px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      activeTab === 'jobs'
                        ? 'bg-[#C69214] text-[#071A2F]'
                        : 'bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/60'
                    }`}
                  >
                    {openVacanciesCount}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'track'}
                  onClick={() => setActiveTab('track')}
                  className={`inline-flex items-center gap-2 rounded-xs px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'track'
                      ? 'bg-[#071A2F] text-white'
                      : 'text-[#071A2F] hover:bg-[#F6F7F9]'
                  }`}
                >
                  <span>Track Application Status</span>
                </button>
              </div>

              <div className="inline-flex flex-wrap items-center justify-end gap-2.5 bg-white border border-[#DCE2E8] rounded-md px-4 py-2 shadow-2xs">
                <span
                  className={`px-2.5 py-0.5 rounded-xs font-bold text-[10px] uppercase tracking-wider leading-none whitespace-nowrap ${roleBadgeClass}`}
                >
                  {roleBadgeLabel}
                </span>
                <span className="text-[11px] font-medium text-[#475569]">Signed in as</span>
                <span className="font-bold text-xs text-[#0F172A]">{signedInDisplayName}</span>
                {activeUserEmail && signedInDisplayName !== activeUserEmail && (
                  <span className="text-[11px] text-[#475569] hidden sm:inline">
                    ({activeUserEmail})
                  </span>
                )}
                <span className="text-[#DCE2E8]">|</span>
                <button
                  type="button"
                  onClick={() => void handlePortalSignOut()}
                  className="h-7 px-3 rounded-md border border-[#C69214]/50 bg-[#071A2F] hover:bg-[#0F3557] text-[11px] font-bold text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Sign Out
                </button>
              </div>
            </div>

            {activeTab === 'apply' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setActiveTab('jobs')}
                    className="h-8 px-3.5 rounded-xs bg-white border border-[#DCE2E8] text-xs font-bold text-[#0F3557] hover:bg-[#F6F7F9] transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <span>&larr; Back to Plantilla Vacancies</span>
                  </button>
                </div>

                <ApplicationForm
                  jobs={visibleJobs}
                  selectedJobId={selectedJobIdForApply}
                  initialInternalProfile={
                    isExternalApplicantSession ? undefined : selectedInternalProfile
                  }
                  isExternalApplicant={isExternalApplicantSession}
                  applicantEmail={activeUserEmail}
                  onApplicationSubmitted={handleApplicationSubmitted}
                  onNavigateToTrack={handleNavigateToTrack}
                />
              </div>
            ) : activeTab === 'track' ? (
              <ApplicationTracker
                initialTrackingCode={activeTrackingCode}
                recentApplications={visibleApplications}
              />
            ) : !isExternalApplicantSession && activeTab === 'internal' ? (
              <InternalRecruitmentPortal
                jobs={visibleJobs}
                applications={visibleApplications}
                onSelectJobForInternalApply={handleSelectJobForInternalApply}
                onTrackApplication={handleNavigateToTrack}
              />
            ) : (
              <JobsTable
                jobs={visibleJobs}
                onSelectJobForApply={handleSelectJobForApply}
                isLoading={isLoadingJobs}
              />
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}