import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { Header } from './components/Header';
import { PortalAccessGateway } from './components/PortalAccessGateway';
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
  const [portalRole, setPortalRole] = useState<PortalRole | null>(null);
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

  const isLoggedInAdminSession = Boolean(isAdminAuthenticated);

  const effectiveRole: ActivePortalPov | null =
    isLoggedInAdminSession && activeTab === 'admin'
      ? 'hr_admin'
      : (portalUser?.role as ActivePortalPov | undefined) ||
        (portalRole as ActivePortalPov | null) ||
        (isLoggedInAdminSession ? 'bfar_employee' : null);

  const isExternalApplicantSession =
    !isLoggedInAdminSession && effectiveRole === 'external_applicant';

  const isAdminView =
    !isExternalApplicantSession && isLoggedInAdminSession && activeTab === 'admin';

  const activeUserEmail = portalUser?.email || firebaseAuthUser?.email || '';

  useEffect(() => {
    if (isExternalApplicantSession && activeTab !== 'jobs' && activeTab !== 'apply') {
      setActiveTab('jobs');
    }
  }, [isExternalApplicantSession, activeTab]);

  useEffect(() => {
    if (!isLoggedInAdminSession && activeTab === 'admin') {
      setActiveTab('jobs');
    }
  }, [isLoggedInAdminSession, activeTab]);

  useEffect(() => {
    let isMounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!isMounted) return;
      setFirebaseAuthUser(firebaseUser);

      if (!firebaseUser) {
        setPortalUser(null);
        setPortalRole(null);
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

        if (!isMounted) return;

        const isHrAdmin =
          Boolean(authorizedByEmail) || (profile?.role as string) === 'hr_admin';

        setIsAdminAuthenticated(isHrAdmin);

        if (profile && (profile.role as string) !== 'hr_admin') {
          const isVerified = Boolean(profile.emailVerified || firebaseUser.emailVerified);
          if (isVerified) {
            const verifiedProfile: PortalUserProfile = {
              ...profile,
              email: profile.email || firebaseUser.email || '',
              emailVerified: true,
            };
            setPortalUser(verifiedProfile);
            setPortalRole(verifiedProfile.role);
          } else {
            setPortalUser(null);
            setPortalRole(null);
          }
        } else {
          setPortalUser(null);
          setPortalRole(null);
        }
      } catch {
        if (!isMounted) return;
        setPortalUser(null);
        setPortalRole(null);
        setIsAdminAuthenticated(false);
      } finally {
        if (isMounted) {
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
    if ((profile.role as string) === 'hr_admin') {
      setIsAdminAuthenticated(true);
      setSelectedGateOption('hr_admin');
      setActiveTab('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSelectedGateOption(profile.role as ActivePortalPov);
    setPortalUser(profile);
    setPortalRole(profile.role);
    setActiveTab('jobs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePortalUserChange = (user: PortalUserProfile | null) => {
    if (!user) {
      setPortalUser(null);
      setPortalRole(null);
      return;
    }

    if ((user.role as string) === 'hr_admin') {
      setIsAdminAuthenticated(true);
      setSelectedGateOption('hr_admin');
      setActiveTab('admin');
    } else {
      setSelectedGateOption(user.role as ActivePortalPov);
      setPortalUser(user);
      setPortalRole(user.role);
      setActiveTab('jobs');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePortalSignOut = async () => {
    setIsAdminAuthenticated(false);
    setPortalUser(null);
    setPortalRole(null);
    setApplications([]);
    resetToFrontPageState();
    try {
      await signOutUser();
    } catch {
      // Ignore if already signed out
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
    if (isExternalApplicantSession) {
      setActiveTab('jobs');
      return;
    }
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

  const showFrontPageGate =
    !isCheckingPortalAuth &&
    !isAdminView &&
    !isLoggedInAdminSession &&
    !portalUser &&
    !portalRole &&
    !firebaseAuthUser;

  const hideHeaderNav = showFrontPageGate || isAdminView;

  const headerActiveTab: 'jobs' | 'apply' | 'internal' | 'track' | 'admin' =
    isExternalApplicantSession && activeTab !== 'jobs' && activeTab !== 'apply'
      ? 'jobs'
      : isLoggedInAdminSession && activeTab === 'admin'
      ? 'admin'
      : activeTab === 'admin'
      ? 'jobs'
      : activeTab;

  const handleDirectAdminLoginSuccess = () => {
    setIsAdminAuthenticated(true);
    setSelectedGateOption('hr_admin');
    setActiveTab('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openInlineHrAdminTab = () => {
    if (isLoggedInAdminSession) {
      setSelectedGateOption('hr_admin');
      setActiveTab('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveTab('jobs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#0F172A] font-['DM_Sans','Plus_Jakarta_Sans',sans-serif]">
      <Header
        activeTab={headerActiveTab}
        setActiveTab={(tab) => {
          if (tab === 'admin') {
            openInlineHrAdminTab();
            return;
          }
          if (isExternalApplicantSession) {
            setActiveTab(tab === 'apply' ? 'apply' : 'jobs');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        pendingCount={pendingCount}
        openCount={visibleJobs.filter((j) => j.status === 'Open').length}
        internalCount={internalCount}
        isAdminAuthenticated={isLoggedInAdminSession}
        onAdminAuthChange={(authenticated) => {
          if (authenticated) {
            handleDirectAdminLoginSuccess();
            return;
          }
          setIsAdminAuthenticated(false);
          if (activeTab === 'admin') {
            setActiveTab('jobs');
          }
        }}
        onDirectAdminLoginSuccess={handleDirectAdminLoginSuccess}
        hideNavTabs={hideHeaderNav}
        isExternalApplicantSession={isExternalApplicantSession}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-8 py-8">
        {isCheckingPortalAuth && !isAdminView ? (
          <div className="bg-white border border-[#DCE2E8] rounded-sm p-8 text-center text-xs font-semibold text-[#475569]">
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
                setActiveTab('admin');
              } else {
                setActiveTab('jobs');
              }
              setIsAdminAuthenticated(authenticated);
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
        ) : isExternalApplicantSession ? (
          <>
            <PortalAccessGateway
              portalUser={portalUser}
              onPortalUserChange={handlePortalUserChange}
              onPortalSignOut={handlePortalSignOut}
              onOpenAdminPortal={openInlineHrAdminTab}
              onNavigateTab={(tab) => {
                setActiveTab(tab === 'apply' ? 'apply' : 'jobs');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />

            {activeTab === 'apply' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setActiveTab('jobs')}
                    className="text-xs font-bold text-[#0F3557] hover:text-[#C69214] transition-colors cursor-pointer"
                  >
                    &larr; Back to Plantilla Vacancies
                  </button>
                </div>

                <ApplicationForm
                  jobs={visibleJobs}
                  selectedJobId={selectedJobIdForApply}
                  initialInternalProfile={undefined}
                  isExternalApplicant={true}
                  applicantEmail={activeUserEmail}
                  onApplicationSubmitted={handleApplicationSubmitted}
                  onNavigateToTrack={() => setActiveTab('jobs')}
                />
              </div>
            ) : (
              <JobsTable
                jobs={visibleJobs}
                onSelectJobForApply={handleSelectJobForApply}
                isLoading={isLoadingJobs}
              />
            )}
          </>
        ) : (
          <>
            {activeTab === 'jobs' && (
              <>
                <PortalAccessGateway
                  portalUser={portalUser}
                  onPortalUserChange={handlePortalUserChange}
                  onPortalSignOut={handlePortalSignOut}
                  onOpenAdminPortal={openInlineHrAdminTab}
                  onNavigateTab={(tab: 'jobs' | 'apply' | 'internal' | 'track') => {
                    setActiveTab(tab);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />

                <JobsTable
                  jobs={visibleJobs}
                  onSelectJobForApply={handleSelectJobForApply}
                  isLoading={isLoadingJobs}
                />
              </>
            )}

            {activeTab === 'internal' && (
              <InternalRecruitmentPortal
                jobs={visibleJobs}
                applications={visibleApplications}
                onSelectJobForInternalApply={handleSelectJobForInternalApply}
                onTrackApplication={handleNavigateToTrack}
              />
            )}

            {activeTab === 'apply' && (
              <ApplicationForm
                jobs={visibleJobs}
                selectedJobId={selectedJobIdForApply}
                initialInternalProfile={selectedInternalProfile}
                isExternalApplicant={false}
                applicantEmail={activeUserEmail}
                onApplicationSubmitted={handleApplicationSubmitted}
                onNavigateToTrack={handleNavigateToTrack}
              />
            )}

            {activeTab === 'track' && (
              <ApplicationTracker
                initialTrackingCode={activeTrackingCode}
                recentApplications={visibleApplications}
              />
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}