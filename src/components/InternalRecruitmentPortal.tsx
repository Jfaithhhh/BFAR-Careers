import React, { useState, useEffect, useRef } from 'react';
import {
  PlantillaJob,
  ApplicationRecord,
  InternalEmployeeProfile,
} from '../types';
import {
  lookupInternalEmployee,
  verifyBfarEmployeeId,
  BfarEmploymentStatus,
} from '../lib/firestoreService';
import { auth, db, signInWithGoogle } from '../lib/firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';
import {
  UserCheck,
  Briefcase,
  TrendingUp,
  Award,
  ShieldCheck,
  FileText,
  Search,
  Building,
  Clock,
  ArrowRight,
  LogOut,
  RefreshCw,
  KeyRound,
  AlertCircle,
  LogIn,
} from 'lucide-react';

interface InternalRecruitmentPortalProps {
  jobs: PlantillaJob[];
  applications: ApplicationRecord[];
  onSelectJobForInternalApply: (job: PlantillaJob, profile: InternalEmployeeProfile) => void;
  onTrackApplication: (code: string) => void;
}

type VerifiedInternalProfile = InternalEmployeeProfile & {
  employmentStatus?: BfarEmploymentStatus;
  badgeLabel?: string;
};

const PORTAL_SANS_STYLE: React.CSSProperties = {
  fontFamily:
    "'DM Sans', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

const PORTAL_HEADING_STYLE: React.CSSProperties = {
  fontFamily: "'Cormorant Garamond', Georgia, serif",
};

function createZeroStorageProfile(params: {
  employeeId: string;
  fullName: string;
  employmentStatus?: BfarEmploymentStatus;
  badgeLabel?: string;
  division?: string;
  currentPositionTitle?: string;
  currentPlantillaItem?: string;
  salaryGrade?: number;
  yearsInBfar?: number;
  eligibility?: string;
  ipcrPeriod?: string;
  latestIpcrRating?: number;
  trainingHours?: number;
  email?: string;
}): VerifiedInternalProfile {
  const verified = verifyBfarEmployeeId(params.employeeId);
  const normalizedId = verified?.normalizedId || params.employeeId.trim().toUpperCase();
  const status: BfarEmploymentStatus =
    params.employmentStatus || verified?.employmentStatus || 'Permanent';
  const badgeLabel = params.badgeLabel || verified?.label || `${normalizedId} • ${status}`;

  return {
    employeeId: normalizedId,
    fullName: params.fullName,
    employmentStatus: status,
    badgeLabel,
    division: params.division || 'BFAR Central Office',
    currentPositionTitle:
      params.currentPositionTitle ||
      (status === 'Permanent' ? 'DA-BFAR Plantilla Personnel' : `DA-BFAR ${status} Personnel`),
    currentPlantillaItem: params.currentPlantillaItem || `ZERO-STORAGE-${status.toUpperCase()}`,
    salaryGrade: params.salaryGrade ?? 11,
    yearsInBfar: params.yearsInBfar ?? 1,
    eligibility: params.eligibility || 'CSC / Agency Verified',
    ipcrPeriod: params.ipcrPeriod || 'Latest Evaluation Record',
    latestIpcrRating: params.latestIpcrRating ?? 4.5,
    trainingHours: params.trainingHours ?? 8,
    email: params.email || '',
  } as unknown as VerifiedInternalProfile;
}

async function resolveAuthorizedGoogleProfile(
  email: string,
  displayName: string | null | undefined,
  fallbackIdInput: string
): Promise<VerifiedInternalProfile | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;

  try {
    const record = await lookupInternalEmployee(normalizedEmail);
    if (record) {
      return createZeroStorageProfile({
        ...record,
        email: record.email || normalizedEmail,
      });
    }
  } catch (err) {
    console.warn('Error looking up internal employee by email:', err);
  }

  let isAuthorized =
    normalizedEmail === 'jaiciervo7@gmail.com' ||
    normalizedEmail.endsWith('@bfar.da.gov.ph');

  let staffRole: string | undefined;

  if (!isAuthorized) {
    try {
      const staffQuery = query(
        collection(db, 'authorized_staff'),
        where('email', '==', normalizedEmail)
      );
      const staffSnap = await getDocs(staffQuery);
      if (!staffSnap.empty) {
        const staffDoc = staffSnap.docs[0].data() as {
          role?: string;
          active?: boolean;
          fullName?: string;
        };
        if (staffDoc.active !== false) {
          isAuthorized = true;
          staffRole = staffDoc.role;
        }
      }
    } catch (err) {
      console.warn('Error checking authorized_staff for Google account:', err);
    }
  }

  if (!isAuthorized) {
    return null;
  }

  const derivedId =
    fallbackIdInput.trim().toUpperCase() ||
    normalizedEmail.split('@')[0].toUpperCase();

  return createZeroStorageProfile({
    employeeId: derivedId,
    fullName: displayName || normalizedEmail.split('@')[0],
    division: 'BFAR Central Office',
    currentPositionTitle: normalizedEmail.endsWith('@bfar.da.gov.ph')
      ? 'DA-BFAR Personnel (@bfar.da.gov.ph)'
      : staffRole
      ? `DA-BFAR Personnel (${staffRole})`
      : 'Authorized DA-BFAR Personnel',
    currentPlantillaItem: normalizedEmail.endsWith('@bfar.da.gov.ph')
      ? 'VERIFIED-BFAR-DOMAIN'
      : 'AUTHORIZED-GMAIL-STAFF',
    salaryGrade: 11,
    yearsInBfar: 1,
    eligibility: normalizedEmail.endsWith('@bfar.da.gov.ph')
      ? 'Official @bfar.da.gov.ph Account'
      : 'Authorized HR / Staff Registry',
    ipcrPeriod: 'Verified via Google Sign-In',
    latestIpcrRating: 4.5,
    trainingHours: 8,
    email: normalizedEmail,
  });
}

const normalizePlantillaItemNo = (job: PlantillaJob): string =>
  (job.plantillaItemNumber || job.itemNo || '').trim() || 'N/A';

const normalizeDeadline = (job: PlantillaJob): string =>
  (job.applicationDeadline || job.closingDate || '').trim() || 'Open until filled';

export const InternalRecruitmentPortal: React.FC<InternalRecruitmentPortalProps> = ({
  jobs,
  applications,
  onSelectJobForInternalApply,
  onTrackApplication,
}) => {
  const [activeEmployee, setActiveEmployee] = useState<VerifiedInternalProfile | null>(null);
  const [employeeIdInput, setEmployeeIdInput] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const employeeIdInputRef = useRef(employeeIdInput);
  const activeEmployeeRef = useRef(activeEmployee);
  const authCheckIdRef = useRef(0);
  const hasExitedSessionRef = useRef(false);

  useEffect(() => {
    employeeIdInputRef.current = employeeIdInput;
  }, [employeeIdInput]);

  useEffect(() => {
    activeEmployeeRef.current = activeEmployee;
  }, [activeEmployee]);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      const checkId = ++authCheckIdRef.current;

      if (!user) {
        hasExitedSessionRef.current = false;
        return;
      }

      if (hasExitedSessionRef.current || activeEmployeeRef.current) {
        return;
      }

      const email = user.email || '';
      if (!email) {
        return;
      }

      try {
        const resolvedProfile = await resolveAuthorizedGoogleProfile(
          email,
          user.displayName,
          employeeIdInputRef.current
        );
        if (
          checkId !== authCheckIdRef.current ||
          hasExitedSessionRef.current ||
          activeEmployeeRef.current
        ) {
          return;
        }

        if (resolvedProfile) {
          setActiveEmployee(resolvedProfile);
          setVerificationError(null);
        }
      } catch (err) {
        if (checkId !== authCheckIdRef.current) return;
        console.warn('Error checking authenticated employee:', err);
      }
    });

    return () => {
      authCheckIdRef.current += 1;
      unsubscribe();
    };
  }, []);

  const handleVerifyEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawInput = employeeIdInput.trim();
    if (!rawInput) {
      setVerificationError(
        'Please enter your DA-BFAR Employee ID (e.g. COS4513, JO102, CASUAL01, PAKYAW05, C-101, or Permanent ID).'
      );
      return;
    }

    hasExitedSessionRef.current = false;
    authCheckIdRef.current += 1;
    setIsVerifying(true);
    setVerificationError(null);

    try {
      const verified = verifyBfarEmployeeId(rawInput);

      let record: InternalEmployeeProfile | null = null;
      try {
        record = await lookupInternalEmployee(rawInput);
      } catch (lookupErr) {
        console.warn('Directory lookup failed, continuing with ID verification:', lookupErr);
      }

      if (verified) {
        setActiveEmployee(
          createZeroStorageProfile({
            employeeId: verified.normalizedId,
            fullName:
              record?.fullName ||
              `DA-BFAR ${verified.employmentStatus} Personnel (${verified.normalizedId})`,
            employmentStatus: verified.employmentStatus,
            badgeLabel: verified.label,
            division: record?.division || 'BFAR Central Office',
            currentPositionTitle:
              record?.currentPositionTitle ||
              (verified.employmentStatus === 'Permanent'
                ? 'DA-BFAR Plantilla Personnel'
                : `DA-BFAR ${verified.employmentStatus} Personnel`),
            currentPlantillaItem:
              record?.currentPlantillaItem || `ID-${verified.normalizedId}`,
            salaryGrade: record?.salaryGrade ?? 11,
            yearsInBfar: record?.yearsInBfar ?? 1,
            eligibility: record?.eligibility || 'CSC / Agency Verified',
            ipcrPeriod: record?.ipcrPeriod || 'Latest Evaluation Record',
            latestIpcrRating: record?.latestIpcrRating ?? 4.5,
            trainingHours: record?.trainingHours ?? 8,
            email: record?.email || auth.currentUser?.email || '',
          })
        );
        setEmployeeIdInput(verified.normalizedId);
        setVerificationError(null);
        return;
      }

      setActiveEmployee(null);
      setVerificationError(
        `Invalid Employee ID format for "${rawInput}". Supported formats: COS, JO, CASUAL/CAS, PAKYAW/PKY, C- (Consultant), or ID without status prefix (Permanent).`
      );
    } catch {
      setActiveEmployee(null);
      setVerificationError(
        'Unable to verify Employee ID right now. Please try again or contact HRMD.'
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const handleBfarDomainSignIn = async () => {
    hasExitedSessionRef.current = false;
    authCheckIdRef.current += 1;
    setVerificationError(null);
    setIsVerifying(true);
    try {
      const user = await signInWithGoogle();
      const email = user.email || '';
      const resolvedProfile = await resolveAuthorizedGoogleProfile(
        email,
        user.displayName,
        employeeIdInputRef.current
      );

      if (!resolvedProfile) {
        setVerificationError(
          `Account ${email} is not an authorized @bfar.da.gov.ph or registered staff Gmail address. Enter your Employee ID (e.g. COS4513) or use an authorized account.`
        );
        return;
      }

      setActiveEmployee(resolvedProfile);
    } catch {
      setVerificationError('Google sign-in was cancelled or could not be completed.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleClearVerification = () => {
    hasExitedSessionRef.current = true;
    authCheckIdRef.current += 1;
    setActiveEmployee(null);
    setEmployeeIdInput('');
    setVerificationError(null);
  };

  if (!activeEmployee) {
    return (
      <div
        className="space-y-5 max-w-4xl mx-auto text-xs leading-normal font-normal tabular-nums text-[#0F172A]"
        style={PORTAL_SANS_STYLE}
      >
        <div className="bg-[#071A2F] text-white border-b-4 border-[#C69214] p-5 rounded-md shadow-2xs space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 bg-[#0F3557] text-[#FBF7EC] border border-[#C69214]/50 text-[10px] font-bold px-2.5 py-0.5 rounded-xs uppercase tracking-wider">
              <UserCheck className="w-3 h-3 text-[#C69214]" />
              <span>Internal Personnel Merit System</span>
            </span>
            <span className="bg-emerald-50 text-[#0D4F3C] border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-xs uppercase">
              Central Office (NCR) &bull; Quezon City
            </span>
            <span className="bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/60 text-[10px] font-bold px-2 py-0.5 rounded-xs uppercase">
              RA 7041 / CSC Compliant
            </span>
          </div>
          <h2
            className="text-xl sm:text-2xl font-bold text-white tracking-tight leading-snug"
            style={PORTAL_HEADING_STYLE}
          >
            Internal Recruitment &amp; Promotion Portal
          </h2>
          <p className="text-[11px] text-slate-200 leading-relaxed max-w-2xl font-normal">
            Strictly restricted to authorized personnel of the{' '}
            <strong className="font-semibold text-white">
              Bureau of Fisheries and Aquatic Resources (DA-BFAR)
            </strong>
            . Uses lightweight ID verification and{' '}
            <strong className="font-semibold text-[#FBF7EC]">@bfar.da.gov.ph</strong> or
            authorized Gmail authentication to conserve Firestore storage and writes.
          </p>
        </div>

        <div className="bg-white rounded-md shadow-2xs border border-[#DCE2E8] overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F6F7F9] border-b border-[#DCE2E8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xs bg-[#FBF7EC] border border-[#C69214]/60 text-[#0F3557] flex items-center justify-center shrink-0 shadow-2xs">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-[#0F172A]">
                  Employee Identity Verification
                </h3>
                <p className="text-[11px] text-[#475569] mt-0.5 leading-relaxed">
                  Enter your DA-BFAR Employee ID (e.g.{' '}
                  <strong className="font-semibold text-[#0F172A]">COS4513</strong>,{' '}
                  <strong className="font-semibold text-[#0F172A]">JO...</strong>,{' '}
                  <strong className="font-semibold text-[#0F172A]">CASUAL...</strong>,{' '}
                  <strong className="font-semibold text-[#0F172A]">PAKYAW...</strong>,{' '}
                  <strong className="font-semibold text-[#0F172A]">C-...</strong>, or Permanent ID)
                  or verify with{' '}
                  <strong className="font-semibold text-[#0F3557]">@bfar.da.gov.ph</strong> or
                  authorized Gmail.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleBfarDomainSignIn}
              disabled={isVerifying}
              className="h-8 bg-white hover:bg-[#FBF7EC] text-[#0F3557] border border-[#DCE2E8] px-3.5 rounded-xs text-[11px] font-semibold flex items-center gap-1.5 shrink-0 self-start sm:self-center shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-3.5 h-3.5 text-[#0F3557]" />
              <span>Verify @bfar.da.gov.ph</span>
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {verificationError && (
              <div className="bg-rose-50 border-l-4 border-rose-500 text-rose-800 text-[11px] p-3.5 rounded-r-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-bold block">Verification Notice</span>
                  <span className="leading-relaxed block">{verificationError}</span>
                </div>
              </div>
            )}

            <form onSubmit={handleVerifyEmployee} className="space-y-4 max-w-md mx-auto">
              <div>
                <label className="font-semibold text-[#0F172A] block mb-1.5 text-[11px]">
                  Official DA-BFAR Employee ID
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder="e.g. COS4513, C-101, or ID No."
                    value={employeeIdInput}
                    onChange={(e) => setEmployeeIdInput(e.target.value)}
                    className="w-full h-9 bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs pl-9 pr-3 text-xs font-semibold text-[#0F172A] tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:bg-white"
                  />
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                </div>
                <span className="text-[11px] text-[#475569] mt-1.5 block leading-relaxed">
                  Supports COS, JO, CASUAL, PAKYAW, C- (Consultant), and IDs without status prefix
                  as Permanent. Zero directory storage used.
                </span>
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full h-9 bg-[#0F3557] hover:bg-[#071A2F] disabled:opacity-50 text-white px-4 rounded-xs font-semibold text-xs shadow-2xs transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isVerifying ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C69214]" />
                    <span>Verifying Employee ID...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    <span>Verify Employee Identity</span>
                  </>
                )}
              </button>
            </form>

            <div className="bg-[#F6F7F9] rounded-xs p-3.5 border border-[#DCE2E8] text-[11px] text-[#475569] space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                <Building className="w-3.5 h-3.5 text-[#0F3557]" />
                <span>Assistance for DA-BFAR Personnel</span>
              </div>
              <p className="text-[11px] text-[#475569] leading-relaxed">
                For questions on ID classification or internal applications, contact the{' '}
                <strong className="font-semibold text-[#0F172A]">HRMD Personnel Section</strong> at
                the BFAR Central Office, PCA Building, Diliman, Quezon City or email{' '}
                <span className="text-[#0F172A] font-semibold">hrmd@bfar.da.gov.ph</span>.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const displayStatus = activeEmployee.employmentStatus || 'Permanent';
  const displayBadge =
    activeEmployee.badgeLabel || `${activeEmployee.employeeId} • ${displayStatus}`;

  const myApplications = applications.filter(
    (app) =>
      app.applicantType === 'internal' &&
      ((app.bfarEmployeeId &&
        app.bfarEmployeeId.trim().toUpperCase() === activeEmployee.employeeId.toUpperCase()) ||
        (app.personalInfo?.fullName &&
          app.personalInfo.fullName.trim().toLowerCase() ===
            activeEmployee.fullName.trim().toLowerCase()))
  );

  const promotionalVacancies = jobs.filter(
    (j) => j.status === 'Open' && j.salaryGrade >= activeEmployee.salaryGrade
  );

  return (
    <div
      className="space-y-5 text-xs leading-normal font-normal tabular-nums text-[#0F172A]"
      style={PORTAL_SANS_STYLE}
    >
      <div className="bg-[#071A2F] text-white rounded-md p-4 shadow-2xs border-b-2 border-[#C69214] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xs bg-[#0F3557] border border-[#C69214]/50 text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="bg-emerald-50 text-[#0D4F3C] font-bold text-[10px] px-2 py-0.5 rounded-xs uppercase">
                Verified DA-BFAR Personnel
              </span>
              <span className="bg-[#FBF7EC] text-[#071A2F] font-bold text-[10px] px-2 py-0.5 rounded-xs uppercase">
                {displayStatus}
              </span>
              <span className="text-slate-200 text-[11px] font-semibold tabular-nums">
                {displayBadge}
              </span>
            </div>
            <h3 className="text-xs sm:text-sm font-bold text-white mt-0.5">
              {activeEmployee.fullName} &bull; {activeEmployee.currentPositionTitle} (SG{' '}
              {activeEmployee.salaryGrade})
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClearVerification}
          className="h-8 bg-[#0F3557] hover:bg-slate-800 text-slate-200 border border-white/15 px-3 rounded-xs text-[11px] font-semibold flex items-center gap-1.5 transition-colors self-start sm:self-auto cursor-pointer shrink-0"
        >
          <LogOut className="w-3.5 h-3.5 text-rose-400" />
          <span>Exit Personnel Session</span>
        </button>
      </div>

      <div className="bg-white rounded-md shadow-2xs border border-[#DCE2E8] overflow-hidden">
        <div className="px-5 py-3 bg-[#F6F7F9] border-b border-[#DCE2E8] flex items-center justify-between">
          <h3 className="text-xs sm:text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0D4F3C]" />
            <span>Official Personnel Service Profile</span>
          </h3>
          <span className="bg-[#FBF7EC] text-[#0F3557] border border-[#C69214]/50 text-[10px] font-bold px-2 py-0.5 rounded-xs uppercase">
            Zero-Storage Verification
          </span>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
          <div className="space-y-2.5 border-b md:border-b-0 md:border-r border-[#DCE2E8] pb-4 md:pb-0 md:pr-5">
            <div>
              <span className="text-[#475569] text-[10px] uppercase font-bold tracking-wider block">
                Full Name
              </span>
              <span className="font-bold text-[#0F172A] text-xs sm:text-sm">
                {activeEmployee.fullName}
              </span>
            </div>
            <div>
              <span className="text-[#475569] text-[10px] uppercase font-bold tracking-wider block">
                Employee ID &amp; Status
              </span>
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                <span className="font-semibold text-[#0F3557] text-[11px] bg-[#FBF7EC] px-2 py-0.5 rounded-xs border border-[#C69214]/50 inline-block tabular-nums">
                  {activeEmployee.employeeId}
                </span>
                <span className="font-semibold text-[#0D4F3C] text-[11px] bg-emerald-50 px-2 py-0.5 rounded-xs border border-emerald-200 inline-block">
                  {displayStatus}
                </span>
              </div>
            </div>
            <div>
              <span className="text-[#475569] text-[10px] uppercase font-bold tracking-wider block">
                Division / Operating Unit
              </span>
              <span className="text-xs font-semibold text-[#0F172A]">
                {activeEmployee.division}
              </span>
            </div>
            {activeEmployee.email && (
              <div>
                <span className="text-[#475569] text-[10px] uppercase font-bold tracking-wider block">
                  Official Email
                </span>
                <span className="text-[11px] text-[#0F172A] font-medium">
                  {activeEmployee.email}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2.5 border-b md:border-b-0 md:border-r border-[#DCE2E8] pb-4 md:pb-0 md:pr-5">
            <div>
              <span className="text-[#475569] text-[10px] uppercase font-bold tracking-wider block">
                Current Position
              </span>
              <span className="font-bold text-[#0F172A] text-xs block">
                {activeEmployee.currentPositionTitle || 'DA-BFAR Personnel'}
              </span>
              {activeEmployee.currentPlantillaItem && (
                <span className="text-[11px] text-[#475569] block mt-0.5 tabular-nums">
                  {activeEmployee.currentPlantillaItem}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="bg-[#F6F7F9] p-2.5 rounded-xs border border-[#DCE2E8]">
                <span className="text-[10px] font-bold text-[#475569] uppercase tracking-wider block">
                  Salary Grade
                </span>
                <span className="text-xs sm:text-sm font-bold text-[#0F3557] block mt-0.5 tabular-nums">
                  SG {activeEmployee.salaryGrade}
                </span>
                <span className="text-[10px] text-[#475569] block">Grade Only</span>
              </div>
              <div className="bg-[#F6F7F9] p-2.5 rounded-xs border border-[#DCE2E8]">
                <span className="text-[10px] font-bold text-[#475569] uppercase tracking-wider block">
                  Employment Status
                </span>
                <span className="text-xs sm:text-sm font-bold text-[#0F172A] block mt-0.5">
                  {displayStatus}
                </span>
                <span className="text-[10px] text-[#475569] block tabular-nums">
                  {activeEmployee.yearsInBfar || 1} Yr(s) Service
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xs p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-[#0D4F3C] uppercase tracking-wider flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-[#0D4F3C] shrink-0" />
                  <span>Latest IPCR Rating</span>
                </span>
                <span className="text-xs font-bold text-[#0D4F3C] bg-white px-2 py-0.5 rounded-xs border border-emerald-200 tabular-nums">
                  {activeEmployee.latestIpcrRating
                    ? activeEmployee.latestIpcrRating.toFixed(2)
                    : 'N/A'}{' '}
                  / 5.00
                </span>
              </div>
              <div className="text-[11px] text-[#0D4F3C] font-semibold">
                {activeEmployee.ipcrPeriod || 'Latest Performance Evaluation'}
              </div>
            </div>

            <div className="text-xs text-[#475569] space-y-1 pt-0.5">
              {activeEmployee.eligibility && (
                <div>
                  <strong className="font-semibold text-[#0F172A] text-[11px]">
                    Eligibility:{' '}
                  </strong>
                  <span className="text-[#0F172A] text-[11px]">{activeEmployee.eligibility}</span>
                </div>
              )}
              {activeEmployee.trainingHours !== undefined && (
                <div>
                  <strong className="font-semibold text-[#0F172A] text-[11px]">
                    Recorded L&amp;D Hours:{' '}
                  </strong>
                  <span className="text-[#0F172A] text-[11px] tabular-nums">
                    {activeEmployee.trainingHours} Hours
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-md shadow-2xs border border-[#DCE2E8] overflow-hidden">
        <div className="px-5 py-3 bg-[#F6F7F9] border-b border-[#DCE2E8] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0F3557]" />
            <h3 className="text-xs sm:text-sm font-bold text-[#0F172A]">
              My Promotional Submissions ({myApplications.length})
            </h3>
          </div>
          <span className="text-[11px] text-[#475569] font-medium">Tracked in Cloud Firestore</span>
        </div>

        <div className="p-5">
          {myApplications.length === 0 ? (
            <div className="p-7 text-center bg-[#F6F7F9] rounded-xs border border-dashed border-[#DCE2E8] space-y-2">
              <FileText className="w-6 h-6 text-slate-400 mx-auto" />
              <div className="text-xs font-bold text-[#0F172A]">
                You have not submitted any applications yet.
              </div>
              <p className="text-[11px] text-[#475569] max-w-md mx-auto leading-relaxed">
                Select an available promotional vacancy below to prepare and submit your
                application.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {myApplications.map((app) => (
                <div
                  key={app.id}
                  className="p-4 bg-[#F6F7F9] hover:bg-[#FBF7EC] rounded-xs border border-[#DCE2E8] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[#0F3557] bg-white px-2 py-0.5 rounded-xs border border-[#DCE2E8] tabular-nums">
                        {app.trackingCode}
                      </span>
                      <span className="bg-[#FBF7EC] text-[#0F3557] border border-[#C69214]/50 font-bold text-[10px] px-2 py-0.5 rounded-xs uppercase">
                        {app.promotionTrack || 'Promotion'}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-xs uppercase ${
                          app.status.includes('Recommended')
                            ? 'bg-emerald-50 text-[#0D4F3C] border border-emerald-200'
                            : app.status.includes('Qualified')
                            ? 'bg-sky-50 text-[#0F3557] border border-sky-200'
                            : 'bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/50'
                        }`}
                      >
                        {app.status}
                      </span>
                    </div>
                    <h4 className="font-bold text-xs sm:text-sm text-[#0F172A]">
                      {app.positionTitle}
                    </h4>
                    <p className="text-[11px] text-[#475569] tabular-nums">
                      Item No: <span className="font-semibold text-[#0F172A]">{app.plantillaItemNo}</span>{' '}
                      &bull; Submitted {app.submissionDate}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onTrackApplication(app.trackingCode)}
                    className="h-8 bg-white hover:bg-[#0F3557] hover:text-white text-[#0F3557] border border-[#0F3557] text-[11px] font-semibold px-3.5 rounded-xs transition-colors shadow-2xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <span>Track Application</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-md shadow-2xs border border-[#DCE2E8] overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F6F7F9] border-b border-[#DCE2E8] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#0F172A] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#0F3557]" />
              <span>
                Available Promotional Plantilla Items (Salary Grade {activeEmployee.salaryGrade} and
                Above)
              </span>
            </h3>
            <p className="text-[11px] text-[#475569] mt-0.5">
              Synchronized from the official DA-BFAR Careers directory.
            </p>
          </div>
          <span className="bg-[#FBF7EC] text-[#0F3557] border border-[#C69214]/50 text-[11px] font-bold px-2.5 py-0.5 rounded-xs self-start sm:self-center tabular-nums">
            {promotionalVacancies.length} Positions Available
          </span>
        </div>

        <div className="p-5">
          {promotionalVacancies.length === 0 ? (
            <div className="p-7 text-center bg-[#F6F7F9] rounded-xs border border-dashed border-[#DCE2E8] space-y-1.5">
              <Briefcase className="w-6 h-6 text-slate-400 mx-auto" />
              <div className="text-xs font-bold text-[#0F172A]">
                No official job vacancies are currently available.
              </div>
              <p className="text-[11px] text-[#475569] tabular-nums">
                No open vacancies match your current salary grade (SG {activeEmployee.salaryGrade})
                at this time.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {promotionalVacancies.map((job) => {
                const sgDiff = job.salaryGrade - activeEmployee.salaryGrade;
                const plantillaCode = normalizePlantillaItemNo(job);
                const deadlineText = normalizeDeadline(job);

                return (
                  <div
                    key={job.id}
                    className="bg-[#F6F7F9] hover:bg-[#FBF7EC] rounded-xs p-4 border border-[#DCE2E8] hover:border-[#0F3557]/50 transition-all flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#0F172A] bg-white px-2 py-0.5 rounded-xs border border-[#DCE2E8] tabular-nums">
                          {plantillaCode}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-xs uppercase tabular-nums ${
                            sgDiff > 0
                              ? 'bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/60'
                              : 'bg-white text-[#475569] border border-[#DCE2E8]'
                          }`}
                        >
                          {sgDiff > 0 ? `Promotion (+SG ${sgDiff})` : 'Lateral Transfer'}
                        </span>
                      </div>

                      <div>
                        <h4 className="font-bold text-xs sm:text-sm text-[#0F3557] leading-snug">
                          {job.positionTitle}
                        </h4>
                        <div className="text-[11px] text-[#475569] mt-0.5">{job.division}</div>
                      </div>

                      <div className="bg-white p-2.5 rounded-xs border border-[#DCE2E8] text-xs space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#475569]">Official Salary Grade:</span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-xs text-[10px] font-bold bg-[#0F3557] text-white tracking-wider tabular-nums">
                            SALARY GRADE {job.salaryGrade}
                          </span>
                        </div>
                        {sgDiff > 0 && (
                          <div className="flex items-center justify-between text-[10px] text-[#0D4F3C] font-semibold border-t border-[#DCE2E8] pt-1 tabular-nums">
                            <span>Advancement:</span>
                            <span>+ {sgDiff} Salary Grade Progression</span>
                          </div>
                        )}
                      </div>

                      <div className="text-[11px] text-[#475569] space-y-0.5 leading-relaxed">
                        <div>
                          <strong className="font-semibold text-[#0F172A]">Education QS: </strong>
                          {job.qualificationStandards?.education}
                        </div>
                        <div>
                          <strong className="font-semibold text-[#0F172A]">Eligibility QS: </strong>
                          {job.qualificationStandards?.eligibility}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[#DCE2E8] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#071A2F] bg-[#FBF7EC] border border-[#C69214]/60 px-2 py-0.5 rounded-xs font-semibold tabular-nums">
                        Closes: {deadlineText}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectJobForInternalApply(job, activeEmployee)}
                        className="h-8 bg-[#0F3557] hover:bg-[#071A2F] text-white text-[11px] font-semibold px-3.5 rounded-xs transition-colors shadow-2xs flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <span>Apply Now</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};