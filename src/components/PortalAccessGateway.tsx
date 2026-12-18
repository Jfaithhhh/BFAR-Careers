import React, { useState, useEffect } from 'react';
import {
  Shield,
  UserCheck,
  Briefcase,
  Mail,
  Lock,
  User,
  Building2,
  AlertCircle,
  KeyRound,
  RefreshCw,
  LogOut,
  X,
  Eye,
  EyeOff,
  ArrowLeft,
  IdCard,
  LogIn,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { auth, db, signInWithGoogle } from '../lib/firebase';
import { PortalUserProfile } from '../types';
import {
  BFAR_DOMAIN_ERROR,
  isValidBfarEmail,
  registerBfarEmployee,
  loginBfarEmployee,
  signInBfarEmployeeWithGoogle,
  registerExternalApplicant,
  loginExternalApplicant,
  verifyExternalApplicantOtp,
  sendExternalApplicantOtp,
} from '../lib/portalAuthService';

interface PortalAccessGatewayProps {
  portalUser: PortalUserProfile | null;
  onPortalUserChange: (user: PortalUserProfile | null) => void;
  onPortalSignOut: () => Promise<void>;
  onOpenAdminPortal: () => void;
  onNavigateTab: (tab: 'jobs' | 'apply' | 'internal' | 'track') => void;
}

type SelectedOption = 'bfar_employee' | 'external_applicant' | 'admin';
type EmployeeStatus = 'COS' | 'JO' | 'PERMANENT' | 'CASUAL' | 'CONSULTANT';
type LegacyEmployeeStatus = 'Permanent' | 'Casual' | 'Contractual' | 'Job Order / COS';
type EmployeeEmailChoice = 'bfar_email' | 'personal_gmail';
type AdminSignInMethod = 'credentials' | 'google';
type AdminRole = 'HR_Specialist' | 'HR_Supervisor' | 'HR_Chief';

const APPOINTMENT_STATUS_OPTIONS: EmployeeStatus[] = [
  'COS',
  'JO',
  'PERMANENT',
  'CASUAL',
  'CONSULTANT',
];

const SERIF_HEADING_STYLE: React.CSSProperties = {
  fontFamily: "'Cormorant Garamond', Georgia, serif",
};

const PORTAL_SANS_STYLE: React.CSSProperties = {
  fontFamily:
    "'DM Sans', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

function mapAppointmentStatusForAuth(status: EmployeeStatus): LegacyEmployeeStatus {
  switch (status) {
    case 'PERMANENT':
      return 'Permanent';
    case 'CASUAL':
      return 'Casual';
    case 'CONSULTANT':
      return 'Contractual';
    case 'COS':
    case 'JO':
    default:
      return 'Job Order / COS';
  }
}

export const PortalAccessGateway: React.FC<PortalAccessGatewayProps> = ({
  portalUser,
  onPortalUserChange,
  onPortalSignOut,
  onOpenAdminPortal,
  onNavigateTab,
}) => {
  const [selectedOption, setSelectedOption] = useState<SelectedOption>('bfar_employee');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // BFAR Employee state
  const [empEmailChoice, setEmpEmailChoice] = useState<EmployeeEmailChoice>('bfar_email');
  const [empEmail, setEmpEmail] = useState('');
  const [empPersonalGmail, setEmpPersonalGmail] = useState('');
  const [empEmployeeId, setEmpEmployeeId] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [empConfirmPassword, setEmpConfirmPassword] = useState('');
  const [showEmpPassword, setShowEmpPassword] = useState(false);
  const [empFullName, setEmpFullName] = useState('');
  const [empDivision, setEmpDivision] = useState('');
  const [empPosition, setEmpPosition] = useState('');
  const [empStatus, setEmpStatus] = useState<EmployeeStatus>('COS');

  // External Applicant state
  const [extIdentifier, setExtIdentifier] = useState('');
  const [extUsername, setExtUsername] = useState('');
  const [extEmail, setExtEmail] = useState('');
  const [extPassword, setExtPassword] = useState('');
  const [extConfirmPassword, setExtConfirmPassword] = useState('');
  const [showExtPassword, setShowExtPassword] = useState(false);

  // HR Admin / HRMPSB state
  const [adminSignInMethod, setAdminSignInMethod] = useState<AdminSignInMethod>('credentials');
  const [adminVerifiedRole, setAdminVerifiedRole] = useState<AdminRole>('HR_Specialist');
  const [adminEmployeeId, setAdminEmployeeId] = useState('');
  const [adminPasskey, setAdminPasskey] = useState('');
  const [showAdminPasskey, setShowAdminPasskey] = useState(false);

  // OTP Modal state
  const [otpModalData, setOtpModalData] = useState<{
    uid: string;
    email: string;
    username: string;
    generatedCode?: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const extractOtpCode = (otpResult: unknown): string | undefined => {
    if (typeof otpResult === 'string') return otpResult;
    if (otpResult && typeof otpResult === 'object') {
      const obj = otpResult as { code?: unknown; devOtpCode?: unknown };
      if (typeof obj.code === 'string') return obj.code;
      if (typeof obj.devOtpCode === 'string') return obj.devOtpCode;
    }
    return undefined;
  };

  const handleSelectOption = (option: SelectedOption) => {
    setErrorMsg('');
    setSelectedOption(option);
  };

  const handleEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const usingPersonalGmail = authMode === 'register' && empEmailChoice === 'personal_gmail';
    const targetEmail = (usingPersonalGmail ? empPersonalGmail : empEmail).trim().toLowerCase();

    if (authMode === 'register') {
      if (!usingPersonalGmail && !isValidBfarEmail(targetEmail)) {
        setErrorMsg(BFAR_DOMAIN_ERROR);
        return;
      }
      if (usingPersonalGmail && !targetEmail.endsWith('@gmail.com')) {
        setErrorMsg('Please enter a valid @gmail.com address for the 2nd registration option.');
        return;
      }
      if (!empFullName.trim() || !empDivision.trim() || !empPosition.trim()) {
        setErrorMsg('Please fill out Full Name, Division/Office, and Current Position.');
        return;
      }
      if (!empEmployeeId.trim()) {
        setErrorMsg('Please enter your Verified BFAR Employee ID.');
        return;
      }
      if (empPassword.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
      if (empPassword !== empConfirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    } else if (!targetEmail.trim()) {
      setErrorMsg('Please enter your official BFAR email, Gmail, or Employee ID.');
      return;
    }

    try {
      setLoading(true);
      if (authMode === 'register') {
        const cleanEmployeeId = empEmployeeId.trim().toUpperCase();
        const profile = await registerBfarEmployee({
          email: targetEmail,
          password: empPassword,
          fullName: empFullName,
          division: empDivision,
          currentPosition: `${empPosition.trim()} (${empStatus} - ID: ${cleanEmployeeId})`,
          employmentStatus: mapAppointmentStatusForAuth(empStatus),
          authChannel: usingPersonalGmail ? 'personal_gmail' : 'bfar_email',
        });

        const otpInfo = await sendExternalApplicantOtp(
          profile.uid,
          targetEmail,
          empFullName.trim() || targetEmail.split('@')[0]
        );

        setOtpCode('');
        setOtpError('');
        setResendCooldown(60);
        setOtpModalData({
          uid: profile.uid,
          email: targetEmail,
          username: empFullName.trim() || targetEmail.split('@')[0],
          generatedCode: extractOtpCode(otpInfo),
        });
      } else {
        const profile = await loginBfarEmployee(targetEmail, empPassword);
        onPortalUserChange(profile);
        onNavigateTab('jobs');
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Sign in failed. Please check your credentials.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  const handleEmployeeGoogleSignIn = async () => {
    setErrorMsg('');
    try {
      setLoading(true);
      const profile = await signInBfarEmployeeWithGoogle({
        division: empDivision || undefined,
        currentPosition: empPosition || undefined,
        employmentStatus: mapAppointmentStatusForAuth(empStatus),
      });
      onPortalUserChange(profile);
      onNavigateTab('jobs');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : BFAR_DOMAIN_ERROR;
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  const handleExternalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (authMode === 'register') {
      if (!extUsername.trim() || extUsername.trim().length < 3) {
        setErrorMsg('Username must be at least 3 characters.');
        return;
      }
      if (!extEmail.trim().includes('@')) {
        setErrorMsg('Please enter a valid Gmail or personal email address.');
        return;
      }
      if (extPassword.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
      if (extPassword !== extConfirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    }

    try {
      setLoading(true);
      if (authMode === 'register') {
        const pending = await registerExternalApplicant({
          username: extUsername,
          email: extEmail,
          password: extPassword,
        });

        setOtpCode('');
        setOtpError('');
        setResendCooldown(60);
        setOtpModalData({
          uid: pending.uid,
          email: pending.email,
          username: pending.username,
          generatedCode: extractOtpCode(pending),
        });
      } else {
        const { profile, requiresOtp } = await loginExternalApplicant(extIdentifier, extPassword);
        if (requiresOtp) {
          const nextCode = await sendExternalApplicantOtp(
            profile.uid,
            profile.email,
            profile.username || profile.email
          );
          setOtpCode('');
          setOtpError('');
          setResendCooldown(60);
          setOtpModalData({
            uid: profile.uid,
            email: profile.email,
            username: profile.username || profile.email,
            generatedCode: extractOtpCode(nextCode),
          });
        } else {
          onPortalUserChange(profile);
          onNavigateTab('jobs');
        }
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to process applicant authentication.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  const handleAdminCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const empId = adminEmployeeId.trim().toUpperCase();
    const passkey = adminPasskey.trim();

    if (!empId) {
      setErrorMsg('Please enter your authorized Government Employee ID / Account.');
      return;
    }
    if (!passkey) {
      setErrorMsg('Please enter your authorized HRMIS security passkey.');
      return;
    }

    try {
      setLoading(true);
      const staffRef = doc(db, 'authorized_staff', empId);
      const staffSnap = await getDoc(staffRef);

      if (!staffSnap.exists()) {
        setErrorMsg('Invalid Employee ID or security passkey.');
        return;
      }

      const staffData = staffSnap.data() as {
        active?: boolean;
        passkey?: string;
        role?: AdminRole;
      };

      if (staffData.active === false) {
        setErrorMsg('This Employee ID is inactive or suspended. Contact HR Admin.');
        return;
      }

      if (!staffData.passkey || staffData.passkey !== passkey) {
        setErrorMsg('Invalid Employee ID or security passkey.');
        return;
      }

      if (
        staffData.role === 'HR_Specialist' ||
        staffData.role === 'HR_Supervisor' ||
        staffData.role === 'HR_Chief'
      ) {
        setAdminVerifiedRole(staffData.role);
      }

      setAdminPasskey('');
      onOpenAdminPortal();
    } catch (err) {
      console.error('Firestore HR Admin verification error:', err);
      setErrorMsg('Unable to verify credentials right now. Check connection or Firestore rules.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminGoogleSignIn = async () => {
    setErrorMsg('');
    try {
      setLoading(true);
      const user = await signInWithGoogle();
      const normalizedEmail = (user.email || '').toLowerCase();

      let isAuthorized =
        normalizedEmail === 'jaiciervo7@gmail.com' ||
        normalizedEmail.endsWith('@bfar.da.gov.ph');

      if (!isAuthorized && normalizedEmail) {
        const staffQuery = query(
          collection(db, 'authorized_staff'),
          where('email', '==', normalizedEmail)
        );
        const staffSnap = await getDocs(staffQuery);
        if (!staffSnap.empty) {
          const staffDoc = staffSnap.docs[0].data() as {
            role?: AdminRole;
            active?: boolean;
          };
          if (staffDoc.active !== false) {
            isAuthorized = true;
            if (
              staffDoc.role === 'HR_Specialist' ||
              staffDoc.role === 'HR_Supervisor' ||
              staffDoc.role === 'HR_Chief'
            ) {
              setAdminVerifiedRole(staffDoc.role);
            }
          }
        }
      }

      if (!isAuthorized) {
        setErrorMsg(
          `Gmail account ${user.email} is not in the authorized HR/HRMPSB admin registry.`
        );
        return;
      }

      onOpenAdminPortal();
    } catch (err) {
      console.error('Admin Google Sign-in failed:', err);
      setErrorMsg('Gmail sign-in was cancelled or encountered an error.');
    } finally {
      setLoading(false);
    }
  };

  const renderAdminGmailButton = (labelText = 'Sign in with Gmail (HR Admin)') => (
    <button
      type="button"
      disabled={loading}
      onClick={handleAdminGoogleSignIn}
      className="w-full h-12 bg-white hover:bg-[#F6F7F9] disabled:opacity-60 text-[#0F172A] border border-[#DCE2E8] px-4 rounded-xs font-bold text-base transition-colors flex items-center justify-center gap-2.5 shadow-2xs cursor-pointer"
    >
      <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
        />
      </svg>
      <span>{labelText}</span>
    </button>
  );

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpModalData) return;
    setOtpError('');

    if (otpCode.trim().length !== 6) {
      setOtpError('Enter the 6-digit verification code.');
      return;
    }

    try {
      setOtpLoading(true);
      const verifiedProfile = await verifyExternalApplicantOtp(otpModalData.uid, otpCode);
      setOtpModalData(null);
      onPortalUserChange(verifiedProfile);
      onNavigateTab('jobs');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'OTP verification failed.';
      setOtpError(message);
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpModalData || resendCooldown > 0) return;
    setOtpError('');
    try {
      setOtpLoading(true);
      const nextCode = await sendExternalApplicantOtp(
        otpModalData.uid,
        otpModalData.email,
        otpModalData.username
      );
      setResendCooldown(60);
      setOtpModalData((prev) =>
        prev
          ? { ...prev, generatedCode: extractOtpCode(nextCode) || prev.generatedCode }
          : prev
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to resend OTP.';
      setOtpError(message);
    } finally {
      setOtpLoading(false);
    }
  };

  if (portalUser) {
    const isEmployee = portalUser.role === 'bfar_employee';
    return (
      <div
        className="w-full mb-4 bg-white border border-[#DCE2E8] rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-2xs tabular-nums"
        style={PORTAL_SANS_STYLE}
      >
        <div className="flex items-center gap-2.5 text-base">
          <span
            className={`px-2.5 py-0.5 rounded-xs font-bold text-xs uppercase tracking-wider border ${
              isEmployee
                ? 'bg-emerald-50 text-[#0D4F3C] border-emerald-200'
                : 'bg-[#FBF7EC] text-[#0F3557] border-[#C69214]/50'
            }`}
          >
            {isEmployee ? 'BFAR Employee' : 'External Applicant'}
          </span>
          <span className="font-bold text-lg text-[#0F172A]" style={SERIF_HEADING_STYLE}>
            {portalUser.fullName}
          </span>
          <span className="text-sm text-[#475569] hidden sm:inline">({portalUser.email})</span>
        </div>

        <button
          type="button"
          onClick={onPortalSignOut}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#475569] hover:text-rose-700 px-3 py-1.5 rounded-xs hover:bg-rose-50 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className="w-full py-5 sm:py-8 text-[#0F172A] tabular-nums"
      style={PORTAL_SANS_STYLE}
    >
      <div className="w-full bg-white border border-[#DCE2E8] rounded-md shadow-xs overflow-hidden transition-all">
        {/* Dark Navy + Gold Banner */}
        <div className="bg-[#071A2F] px-6 py-5 text-white flex items-center justify-between gap-3 border-b-2 border-[#C69214]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <div className="inline-block bg-[#0F3557] border border-[#C69214]/50 text-[#FBF7EC] text-xs font-bold px-2.5 py-0.5 rounded-xs uppercase tracking-widest mb-1.5">
                {selectedOption === 'admin'
                  ? 'DA-BFAR HRMIS • ROLE-BASED HRMPSB ACCESS'
                  : 'DA-BFAR RECRUITMENT PORTAL • ROLE-BASED POV'}
              </div>
              <h1
                className="text-2xl sm:text-3xl font-bold tracking-wide text-white truncate"
                style={SERIF_HEADING_STYLE}
              >
                {selectedOption === 'admin'
                  ? 'HR ADMIN (HRMPSB PORTAL)'
                  : authMode === 'login'
                  ? 'PORTAL SIGN-IN'
                  : 'CREATE PORTAL ACCOUNT'}
              </h1>
              <p className="text-sm sm:text-base text-slate-200 mt-1 truncate">
                {selectedOption === 'admin'
                  ? 'Restricted Staff Verification & Selection Board • BFAR Central Office'
                  : 'Choose your role to enter with scoped permissions and isolated data access.'}
              </p>
            </div>
          </div>

          {selectedOption === 'admin' && (
            <button
              type="button"
              onClick={() => handleSelectOption('bfar_employee')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xs border border-[#C69214]/60 bg-[#0F3557] hover:bg-[#C69214] hover:text-[#071A2F] text-sm font-bold text-[#FBF7EC] transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Front Page</span>
            </button>
          )}
        </div>

        <div className="p-5 sm:p-7">
          {/* 3-Card Role Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
            <button
              type="button"
              onClick={() => handleSelectOption('bfar_employee')}
              className={`p-4 rounded-xs border text-left transition-all cursor-pointer ${
                selectedOption === 'bfar_employee'
                  ? 'bg-[#FBF7EC] border-[#0F3557] ring-1 ring-[#0F3557]'
                  : 'bg-white border-[#DCE2E8] hover:border-[#0F3557]/50'
              }`}
            >
              <div
                className="flex items-center gap-2 text-lg sm:text-xl font-bold text-[#0F3557]"
                style={SERIF_HEADING_STYLE}
              >
                <UserCheck className="w-4 h-4 text-[#0F3557] shrink-0" />
                <span>1. BFAR Employee</span>
              </div>
              <p className="text-xs sm:text-sm text-[#475569] mt-1 leading-snug">
                1st Choice: @bfar.da.gov.ph • 2nd Option: Personal Gmail
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleSelectOption('external_applicant')}
              className={`p-4 rounded-xs border text-left transition-all cursor-pointer ${
                selectedOption === 'external_applicant'
                  ? 'bg-[#FBF7EC] border-[#0F3557] ring-1 ring-[#0F3557]'
                  : 'bg-white border-[#DCE2E8] hover:border-[#0F3557]/50'
              }`}
            >
              <div
                className="flex items-center gap-2 text-lg sm:text-xl font-bold text-[#0F3557]"
                style={SERIF_HEADING_STYLE}
              >
                <Briefcase className="w-4 h-4 text-[#0F3557] shrink-0" />
                <span>2. External Applicant</span>
              </div>
              <p className="text-xs sm:text-sm text-[#475569] mt-1 leading-snug">
                Personal Gmail • 6-Digit OTP • Public Openings
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleSelectOption('admin')}
              className={`p-4 rounded-xs border text-left transition-all cursor-pointer ${
                selectedOption === 'admin'
                  ? 'bg-[#FBF7EC] border-[#C69214] ring-1 ring-[#C69214]'
                  : 'bg-[#FBF7EC]/70 border-[#C69214]/50 hover:bg-[#FBF7EC]'
              }`}
            >
              <div
                className="flex items-center gap-2 text-lg sm:text-xl font-bold text-[#071A2F]"
                style={SERIF_HEADING_STYLE}
              >
                <Shield className="w-4 h-4 text-[#C69214] shrink-0" />
                <span>3. HR Admin (HRMPSB)</span>
              </div>
              <p className="text-xs sm:text-sm text-[#475569] mt-1 leading-snug">
                Restricted Staff Verification &amp; Selection Board
              </p>
            </button>
          </div>

          {/* Sign In / Sign Up Tabs for Employee & External Applicant */}
          {selectedOption !== 'admin' && (
            <div className="flex border-b border-[#DCE2E8] mb-5">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setAuthMode('login');
                }}
                className={`flex-1 pb-3 text-base font-bold border-b-2 transition-colors cursor-pointer ${
                  authMode === 'login'
                    ? 'border-[#0F3557] text-[#0F3557]'
                    : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setAuthMode('register');
                }}
                className={`flex-1 pb-3 text-base font-bold border-b-2 transition-colors cursor-pointer ${
                  authMode === 'register'
                    ? 'border-[#0F3557] text-[#0F3557]'
                    : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="mb-5 p-3.5 rounded-xs bg-rose-50 border border-rose-200 text-rose-800 text-sm sm:text-base flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. BFAR Employee Form */}
          {selectedOption === 'bfar_employee' && (
            <form onSubmit={handleEmployeeSubmit} className="space-y-4">
              {authMode === 'register' && (
                <>
                  <div className="grid grid-cols-2 gap-2 bg-[#F6F7F9] p-1.5 rounded-xs border border-[#DCE2E8]">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setEmpEmailChoice('bfar_email');
                      }}
                      className={`py-2.5 px-3 rounded-xs text-sm font-bold transition-colors cursor-pointer ${
                        empEmailChoice === 'bfar_email'
                          ? 'bg-[#0F3557] text-white'
                          : 'text-[#0F3557] hover:bg-white'
                      }`}
                    >
                      1st: @bfar.da.gov.ph
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setEmpEmailChoice('personal_gmail');
                      }}
                      className={`py-2.5 px-3 rounded-xs text-sm font-bold transition-colors cursor-pointer ${
                        empEmailChoice === 'personal_gmail'
                          ? 'bg-[#0F3557] text-white'
                          : 'text-[#0F3557] hover:bg-white'
                      }`}
                    >
                      2nd: Personal Gmail
                    </button>
                  </div>

                  <div>
                    <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                      Full Name <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={empFullName}
                        onChange={(e) => setEmpFullName(e.target.value)}
                        placeholder="Juan Dela Cruz"
                        className="w-full h-12 pl-11 pr-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                        Division / Office <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={empDivision}
                          onChange={(e) => setEmpDivision(e.target.value)}
                          placeholder="Aquaculture Div."
                          className="w-full h-12 pl-11 pr-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                        Current Position <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={empPosition}
                        onChange={(e) => setEmpPosition(e.target.value)}
                        placeholder="Aquaculturist I"
                        className="w-full h-12 px-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                        Appointment / Status
                      </label>
                      <select
                        value={empStatus}
                        onChange={(e) => setEmpStatus(e.target.value as EmployeeStatus)}
                        className="w-full h-12 px-4 text-base text-[#0F172A] border border-[#DCE2E8] rounded-xs focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557] bg-white cursor-pointer"
                      >
                        {APPOINTMENT_STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                        BFAR Employee ID <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <IdCard className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={empEmployeeId}
                          onChange={(e) => setEmpEmployeeId(e.target.value.toUpperCase())}
                          placeholder="COS4513"
                          className="w-full h-12 pl-11 pr-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557] uppercase tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className={authMode === 'login' ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'space-y-4'}>
                {authMode === 'register' && empEmailChoice === 'personal_gmail' ? (
                  <div>
                    <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                      Personal Gmail (@gmail.com) <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={empPersonalGmail}
                        onChange={(e) => setEmpPersonalGmail(e.target.value)}
                        placeholder="yourname@gmail.com"
                        className="w-full h-12 pl-11 pr-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                      {authMode === 'login' ? (
                        <>
                          Official BFAR Email (@bfar.da.gov.ph) or Employee ID{' '}
                          <span className="text-rose-600">*</span>
                        </>
                      ) : (
                        <>
                          Official Email (@bfar.da.gov.ph) <span className="text-rose-600">*</span>
                        </>
                      )}
                    </label>
                    <div className="relative">
                      <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={authMode === 'login' ? 'text' : 'email'}
                        required
                        value={empEmail}
                        onChange={(e) => setEmpEmail(e.target.value)}
                        placeholder={
                          authMode === 'login'
                            ? 'name@bfar.da.gov.ph or COS4513'
                            : 'name@bfar.da.gov.ph'
                        }
                        className="w-full h-12 pl-11 pr-4 text-base font-medium text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                    Password <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showEmpPassword ? 'text' : 'password'}
                      required
                      value={empPassword}
                      onChange={(e) => setEmpPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full h-12 pl-11 pr-12 text-base font-medium text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEmpPassword(!showEmpPassword)}
                      aria-label={showEmpPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#0F172A] cursor-pointer"
                    >
                      {showEmpPassword ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {authMode === 'register' && (
                <div>
                  <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                    Confirm Password <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showEmpPassword ? 'text' : 'password'}
                      required
                      value={empConfirmPassword}
                      onChange={(e) => setEmpConfirmPassword(e.target.value)}
                      placeholder="Confirm password"
                      className="w-full h-12 pl-11 pr-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                    />
                  </div>
                </div>
              )}

              <div className="pt-1 space-y-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 bg-[#0F3557] hover:bg-[#071A2F] disabled:opacity-60 text-white text-base font-bold rounded-xs shadow-2xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserCheck className="w-5 h-5 text-[#C69214]" />
                  <span>
                    {loading
                      ? 'Please wait...'
                      : authMode === 'login'
                      ? 'Sign In as BFAR Employee'
                      : 'Sign Up & Verify 6-Digit OTP'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleEmployeeGoogleSignIn}
                  className="w-full h-12 bg-white hover:bg-[#F6F7F9] disabled:opacity-60 text-[#0F172A] border border-[#DCE2E8] text-base font-bold rounded-xs transition-colors cursor-pointer"
                >
                  Continue with BFAR Google
                </button>
              </div>
            </form>
          )}

          {/* 2. External Applicant Form */}
          {selectedOption === 'external_applicant' && (
            <form onSubmit={handleExternalSubmit} className="space-y-4">
              {authMode === 'login' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                      Gmail or Username <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={extIdentifier}
                        onChange={(e) => setExtIdentifier(e.target.value)}
                        placeholder="you@gmail.com or username"
                        className="w-full h-12 pl-11 pr-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                      Password <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showExtPassword ? 'text' : 'password'}
                        required
                        value={extPassword}
                        onChange={(e) => setExtPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full h-12 pl-11 pr-12 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowExtPassword(!showExtPassword)}
                        aria-label={showExtPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#0F172A] cursor-pointer"
                      >
                        {showExtPassword ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                      Username <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={extUsername}
                        onChange={(e) => setExtUsername(e.target.value)}
                        placeholder="unique_username"
                        className="w-full h-12 pl-11 pr-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                      Gmail Address <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={extEmail}
                        onChange={(e) => setExtEmail(e.target.value)}
                        placeholder="you@gmail.com"
                        className="w-full h-12 pl-11 pr-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                        Password <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showExtPassword ? 'text' : 'password'}
                          required
                          value={extPassword}
                          onChange={(e) => setExtPassword(e.target.value)}
                          placeholder="Enter password"
                          className="w-full h-12 pl-11 pr-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-base font-bold text-[#0F172A] mb-1.5">
                        Confirm Password <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showExtPassword ? 'text' : 'password'}
                          required
                          value={extConfirmPassword}
                          onChange={(e) => setExtConfirmPassword(e.target.value)}
                          placeholder="Confirm password"
                          className="w-full h-12 pl-11 pr-4 text-base text-[#0F172A] bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 bg-[#0F3557] hover:bg-[#071A2F] disabled:opacity-60 text-white text-base font-bold rounded-xs shadow-2xs transition-colors cursor-pointer"
              >
                {loading
                  ? 'Processing...'
                  : authMode === 'login'
                  ? 'Sign In & View Vacancies'
                  : 'Sign Up & Generate 6-Digit OTP'}
              </button>
            </form>
          )}

          {/* 3. HR Admin / HRMPSB Selection Portal Section */}
          {selectedOption === 'admin' && (
            <div className="bg-white rounded-xs border border-[#C69214]/60 p-4 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#DCE2E8]">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xs bg-[#FBF7EC] border border-[#C69214]/60 text-[#0F3557] flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h2
                      className="text-xl font-bold tracking-wide text-[#0F172A]"
                      style={SERIF_HEADING_STYLE}
                    >
                      Authorized Personnel Verification
                    </h2>
                    <p className="text-sm text-[#475569] leading-snug">
                      Sign in with your verified DA-BFAR credentials or authorized Google account.
                    </p>
                  </div>
                </div>

                <div
                  role="tablist"
                  aria-label="Staff sign-in method"
                  className="inline-flex items-center bg-[#F6F7F9] p-1 rounded-xs border border-[#DCE2E8] shrink-0 self-start sm:self-center"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={adminSignInMethod === 'credentials'}
                    onClick={() => {
                      setAdminSignInMethod('credentials');
                      setErrorMsg('');
                    }}
                    className={`px-3.5 py-2 rounded-xs text-sm font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                      adminSignInMethod === 'credentials'
                        ? 'bg-[#0F3557] text-white shadow-2xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <KeyRound
                      className={`w-4 h-4 ${
                        adminSignInMethod === 'credentials' ? 'text-[#C69214]' : 'text-[#0F3557]'
                      }`}
                    />
                    <span>Employee ID</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={adminSignInMethod === 'google'}
                    onClick={() => {
                      setAdminSignInMethod('google');
                      setErrorMsg('');
                    }}
                    className={`px-3.5 py-2 rounded-xs text-sm font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                      adminSignInMethod === 'google'
                        ? 'bg-[#0F3557] text-white shadow-2xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <LogIn
                      className={`w-4 h-4 ${
                        adminSignInMethod === 'google' ? 'text-[#C69214]' : 'text-[#0F3557]'
                      }`}
                    />
                    <span>Google Admin</span>
                  </button>
                </div>
              </div>

              {adminSignInMethod === 'google' ? (
                <div className="space-y-4">
                  <div className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-4 text-sm text-[#0F172A] space-y-1">
                    <span
                      className="font-bold text-lg text-[#0F3557] block"
                      style={SERIF_HEADING_STYLE}
                    >
                      DA-BFAR Google Workspace / HR Admin SSO
                    </span>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      Use your official <strong className="text-[#0F172A]">@bfar.da.gov.ph</strong>{' '}
                      email or pre-registered HR Admin Google account for single sign-on access.
                    </p>
                  </div>

                  {renderAdminGmailButton('Sign in with Gmail (HR Admin)')}

                  {auth.currentUser &&
                    (auth.currentUser.email === 'jaiciervo7@gmail.com' ||
                      auth.currentUser.email?.endsWith('@bfar.da.gov.ph')) && (
                      <button
                        type="button"
                        onClick={onOpenAdminPortal}
                        className="w-full h-12 bg-emerald-50 hover:bg-[#0D4F3C] text-[#0D4F3C] hover:text-white border border-emerald-200 px-4 rounded-xs font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4" />
                        <span>Enter as {auth.currentUser.email}</span>
                      </button>
                    )}
                </div>
              ) : (
                <form onSubmit={handleAdminCredentialSubmit} className="space-y-4">
                  <div>
                    <label className="text-base font-bold text-[#0F172A] block mb-1.5">
                      Verified System Role
                    </label>
                    <select
                      value={adminVerifiedRole}
                      onChange={(e) => setAdminVerifiedRole(e.target.value as AdminRole)}
                      className="w-full h-12 bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs px-4 text-base font-semibold text-[#0F172A] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557] cursor-pointer"
                    >
                      <option value="HR_Specialist">Human Resource Administrative</option>
                      <option value="HR_Supervisor">Human Resource Supervisor</option>
                      <option value="HR_Chief">Human Resource Chief</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-base font-bold text-[#0F172A] block mb-1.5">
                        Official Agency Employee ID <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={adminEmployeeId}
                        onChange={(e) => setAdminEmployeeId(e.target.value)}
                        placeholder="Enter authorized Employee ID"
                        className="w-full h-12 bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs px-4 text-base font-semibold text-[#0F172A] tabular-nums focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                      />
                    </div>

                    <div>
                      <label className="text-base font-bold text-[#0F172A] block mb-1.5">
                        Security Passkey / Password <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showAdminPasskey ? 'text' : 'password'}
                          required
                          value={adminPasskey}
                          onChange={(e) => setAdminPasskey(e.target.value)}
                          placeholder="Enter secure passkey"
                          className="w-full h-12 bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs px-4 pr-12 text-base font-semibold text-[#0F172A] tabular-nums focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPasskey(!showAdminPasskey)}
                          aria-label={showAdminPasskey ? 'Hide passkey' : 'Show passkey'}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#0F172A] cursor-pointer"
                        >
                          {showAdminPasskey ? (
                            <EyeOff className="w-5 h-5" />
                          ) : (
                            <Eye className="w-5 h-5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 bg-[#0F3557] hover:bg-[#071A2F] disabled:opacity-60 text-white px-4 rounded-xs font-bold text-base shadow-2xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Lock className="w-4 h-4 text-[#C69214]" />
                    <span>{loading ? 'Verifying...' : 'Verify Role & Enter Dashboard'}</span>
                  </button>

                  <div className="pt-1">{renderAdminGmailButton('Sign in with Gmail (HR Admin)')}</div>
                </form>
              )}

              {/* Statutory Notice & Warning */}
              <div className="bg-[#FBF7EC] border border-[#C69214]/60 p-4 rounded-xs text-sm space-y-1.5 text-[#0F172A]">
                <div className="flex items-center gap-1.5 text-[#071A2F] font-bold">
                  <Lock className="w-4 h-4 text-[#C69214] shrink-0" />
                  <span style={SERIF_HEADING_STYLE} className="text-lg">
                    Statutory Notice &amp; Warning (Republic Act No. 10173 &amp; CSC ORAOHRA):
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  Applicant Personal Data Sheets (CS Form 212), performance ratings (IPCR), and
                  deliberation records contain protected personal and sensitive government
                  information. Any unauthorized attempt to view, alter, or extract candidate data is
                  strictly prohibited and subject to administrative and criminal sanctions under the
                  Cybercrime Prevention Act and Data Privacy Act of 2012.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 6-Digit OTP Modal */}
      {otpModalData && (
        <div
          className="fixed inset-0 z-50 bg-[#071A2F]/60 backdrop-blur-xs flex items-center justify-center p-4 tabular-nums"
          style={PORTAL_SANS_STYLE}
        >
          <div className="bg-white rounded-md max-w-sm w-full border border-[#DCE2E8] shadow-xl overflow-hidden">
            <div className="bg-[#071A2F] text-white px-4 py-3 flex items-center justify-between border-b-2 border-[#C69214]">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#C69214]" />
                <h3 className="font-bold text-lg" style={SERIF_HEADING_STYLE}>
                  6-Digit Account Verification
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOtpModalData(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleVerifyOtp} className="p-4 space-y-3">
              <p className="text-sm text-[#475569] leading-relaxed">
                Verification code for <strong>{otpModalData.email}</strong> (expires in 10 mins).
                The portal does not access applicant Gmail accounts.
              </p>

              {otpModalData.generatedCode && (
                <div className="p-2.5 rounded-xs bg-[#FBF7EC] border border-[#C69214]/60 text-[#071A2F] text-sm flex items-center justify-between">
                  <span>Verification Code:</span>
                  <strong className="text-base tracking-widest tabular-nums">
                    {otpModalData.generatedCode}
                  </strong>
                </div>
              )}

              {otpError && (
                <div className="p-2.5 rounded-xs bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                  {otpError}
                </div>
              )}

              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full text-center tracking-[0.45em] text-xl font-bold tabular-nums py-2.5 bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:border-[#0F3557]"
              />

              <button
                type="submit"
                disabled={otpLoading || otpCode.length !== 6}
                className="w-full h-12 bg-[#0F3557] hover:bg-[#071A2F] disabled:opacity-60 text-white text-sm font-bold rounded-xs shadow-2xs cursor-pointer"
              >
                {otpLoading ? 'Verifying...' : 'Verify & Continue to Vacancies'}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-[#475569]">Need a new code?</span>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || otpLoading}
                  onClick={handleResendOtp}
                  className="font-bold text-[#0F3557] hover:underline disabled:text-slate-400 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend OTP'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};