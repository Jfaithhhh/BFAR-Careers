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
import { doc, getDoc } from 'firebase/firestore';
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

  // HR Admin state (same design & layout as AdminPortal.tsx)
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
      const isAuthorized =
        user.email === 'jaiciervo7@gmail.com' || user.email?.endsWith('@bfar.da.gov.ph');

      if (!isAuthorized) {
        setErrorMsg(
          `Google account ${user.email} is not in the authorized HR/HRMPSB admin registry.`
        );
        return;
      }

      onOpenAdminPortal();
    } catch (err) {
      console.error('Admin Google Sign-in failed:', err);
      setErrorMsg('Google sign-in was cancelled or encountered an error.');
    } finally {
      setLoading(false);
    }
  };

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
      <div className="mb-4 bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-2 text-xs">
          <span
            className={`px-2.5 py-0.5 rounded-md font-bold text-[10px] uppercase border ${
              isEmployee
                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                : 'bg-blue-100 text-[#024794] border-blue-200'
            }`}
          >
            {isEmployee ? 'BFAR Employee' : 'External Applicant'}
          </span>
          <span className="font-bold text-slate-800">{portalUser.fullName}</span>
          <span className="text-slate-500 hidden sm:inline">({portalUser.email})</span>
        </div>

        <button
          type="button"
          onClick={onPortalSignOut}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-rose-700 px-2.5 py-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    );
  }

  return (
    <div className="py-6 sm:py-10 flex items-center justify-center">
      <div
        className={`w-full bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden transition-all ${
          selectedOption === 'admin' ? 'max-w-2xl' : 'max-w-md'
        }`}
      >
        <div className="bg-[#024794] px-6 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {selectedOption === 'admin' && (
              <div className="w-9 h-9 rounded-lg bg-white/15 border border-white/25 text-amber-300 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              {selectedOption === 'admin' ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-wider">
                    Restricted Console
                  </span>
                  <span className="text-sky-100 text-[10px] font-mono">HRMD &amp; HRMPSB</span>
                </div>
              ) : (
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
                  DA-BFAR Careers Portal
                </p>
              )}
              <h1 className="text-sm sm:text-base font-black text-white mt-0.5 truncate">
                {selectedOption === 'admin'
                  ? 'DA-BFAR HRMIS Administrative & HRMPSB Selection Portal'
                  : authMode === 'login'
                  ? 'Portal Sign In'
                  : 'Create Portal Account'}
              </h1>
            </div>
          </div>

          {selectedOption === 'admin' && (
            <button
              type="button"
              onClick={() => handleSelectOption('bfar_employee')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-amber-300" />
              <span>Front Page</span>
            </button>
          )}
        </div>

        <div className="p-6">
          <div className="grid grid-cols-3 gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200 mb-5">
            <button
              type="button"
              onClick={() => handleSelectOption('bfar_employee')}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                selectedOption === 'bfar_employee'
                  ? 'bg-white text-emerald-800 shadow-2xs ring-1 ring-emerald-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>BFAR Employee</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectOption('external_applicant')}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                selectedOption === 'external_applicant'
                  ? 'bg-white text-[#024794] shadow-2xs ring-1 ring-blue-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Briefcase className="w-4 h-4" />
              <span>External Applicant</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectOption('admin')}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                selectedOption === 'admin'
                  ? 'bg-white text-amber-950 shadow-2xs ring-1 ring-amber-300'
                  : 'text-amber-950 hover:bg-amber-50'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>HR Admin</span>
            </button>
          </div>

          {selectedOption !== 'admin' && (
            <div className="flex border-b border-slate-200 mb-4">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setAuthMode('login');
                }}
                className={`flex-1 pb-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  authMode === 'login'
                    ? 'border-[#024794] text-[#024794]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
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
                className={`flex-1 pb-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  authMode === 'register'
                    ? 'border-[#024794] text-[#024794]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {selectedOption === 'bfar_employee' && (
            <form onSubmit={handleEmployeeSubmit} className="space-y-3">
              {authMode === 'register' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5 bg-emerald-50/70 p-1 rounded-lg border border-emerald-200">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setEmpEmailChoice('bfar_email');
                      }}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                        empEmailChoice === 'bfar_email'
                          ? 'bg-emerald-700 text-white'
                          : 'text-emerald-900 hover:bg-emerald-100'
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
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                        empEmailChoice === 'personal_gmail'
                          ? 'bg-emerald-700 text-white'
                          : 'text-emerald-900 hover:bg-emerald-100'
                      }`}
                    >
                      2nd: Personal Gmail
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={empFullName}
                        onChange={(e) => setEmpFullName(e.target.value)}
                        placeholder="Juan Dela Cruz"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Division / Office
                      </label>
                      <div className="relative">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          value={empDivision}
                          onChange={(e) => setEmpDivision(e.target.value)}
                          placeholder="Aquaculture Div."
                          className="w-full pl-8 pr-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Current Position
                      </label>
                      <input
                        type="text"
                        required
                        value={empPosition}
                        onChange={(e) => setEmpPosition(e.target.value)}
                        placeholder="Aquaculturist I"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Appointment / Status
                      </label>
                      <select
                        value={empStatus}
                        onChange={(e) => setEmpStatus(e.target.value as EmployeeStatus)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 bg-white cursor-pointer"
                      >
                        {APPOINTMENT_STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        BFAR Employee ID
                      </label>
                      <div className="relative">
                        <IdCard className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          value={empEmployeeId}
                          onChange={(e) => setEmpEmployeeId(e.target.value.toUpperCase())}
                          placeholder="COS4513"
                          className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 uppercase"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {authMode === 'register' && empEmailChoice === 'personal_gmail' ? (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Personal Gmail (@gmail.com)
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      required
                      value={empPersonalGmail}
                      onChange={(e) => setEmpPersonalGmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    {authMode === 'login'
                      ? 'Official BFAR Email, Gmail, or Employee ID'
                      : 'Official Email (@bfar.da.gov.ph)'}
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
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
                      className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={empPassword}
                    onChange={(e) => setEmpPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                  />
                </div>
              </div>

              {authMode === 'register' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      required
                      value={empConfirmPassword}
                      onChange={(e) => setEmpConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-bold py-2.5 rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                {loading
                  ? 'Please wait...'
                  : authMode === 'login'
                  ? 'Sign In & View Vacancies'
                  : 'Sign Up & Verify 6-Digit OTP'}
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={handleEmployeeGoogleSignIn}
                className="w-full bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 border border-slate-300 text-xs font-bold py-2 rounded-lg transition-colors cursor-pointer"
              >
                Continue with BFAR Google
              </button>
            </form>
          )}

          {selectedOption === 'external_applicant' && (
            <form onSubmit={handleExternalSubmit} className="space-y-3">
              {authMode === 'login' ? (
                <>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Gmail or Username
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={extIdentifier}
                        onChange={(e) => setExtIdentifier(e.target.value)}
                        placeholder="you@gmail.com or username"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#024794] focus:border-[#024794]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="password"
                        required
                        value={extPassword}
                        onChange={(e) => setExtPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#024794] focus:border-[#024794]"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Username
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={extUsername}
                        onChange={(e) => setExtUsername(e.target.value)}
                        placeholder="unique_username"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#024794] focus:border-[#024794]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Gmail Address
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        required
                        value={extEmail}
                        onChange={(e) => setExtEmail(e.target.value)}
                        placeholder="you@gmail.com"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#024794] focus:border-[#024794]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="password"
                          required
                          value={extPassword}
                          onChange={(e) => setExtPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-8 pr-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#024794] focus:border-[#024794]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Confirm
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="password"
                          required
                          value={extConfirmPassword}
                          onChange={(e) => setExtConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-8 pr-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#024794] focus:border-[#024794]"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#024794] hover:bg-[#033b7a] disabled:opacity-60 text-white text-xs font-bold py-2.5 rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                {loading
                  ? 'Processing...'
                  : authMode === 'login'
                  ? 'Sign In & View Vacancies'
                  : 'Sign Up & Generate 6-Digit OTP'}
              </button>
            </form>
          )}

          {selectedOption === 'admin' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-sky-50 border border-blue-200 text-[#024794] flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Authorized Personnel Verification
                    </h2>
                    <p className="text-xs text-slate-600">
                      Sign in with your verified DA-BFAR credentials or authorized Google account.
                    </p>
                  </div>
                </div>

                <div
                  role="tablist"
                  aria-label="Staff sign-in method"
                  className="inline-flex items-center bg-slate-50 p-1 rounded-lg border border-slate-200 shrink-0 self-start sm:self-center"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={adminSignInMethod === 'credentials'}
                    onClick={() => {
                      setAdminSignInMethod('credentials');
                      setErrorMsg('');
                    }}
                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                      adminSignInMethod === 'credentials'
                        ? 'bg-[#024794] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <KeyRound className="w-3 h-3 text-amber-300" />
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
                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
                      adminSignInMethod === 'google'
                        ? 'bg-[#024794] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LogIn className="w-3 h-3 text-amber-300" />
                    <span>Google Admin</span>
                  </button>
                </div>
              </div>

              {adminSignInMethod === 'google' ? (
                <div className="space-y-3.5">
                  <div className="bg-sky-50 border border-blue-200 rounded-xl p-3.5 text-xs text-slate-900 space-y-1">
                    <span className="font-bold text-[#024794] block">
                      DA-BFAR Google Workspace / HR Admin SSO
                    </span>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Use your official <strong className="text-slate-900">@bfar.da.gov.ph</strong>{' '}
                      email or pre-registered HR Admin Google account for single sign-on access.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleAdminGoogleSignIn}
                    className="w-full bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-900 border border-slate-300 py-2.5 rounded-lg font-bold text-xs transition-colors flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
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
                    <span>Sign in with Google (Authorized HR Admin)</span>
                  </button>

                  {auth.currentUser &&
                    (auth.currentUser.email === 'jaiciervo7@gmail.com' ||
                      auth.currentUser.email?.endsWith('@bfar.da.gov.ph')) && (
                      <button
                        type="button"
                        onClick={onOpenAdminPortal}
                        className="w-full bg-emerald-50 hover:bg-emerald-700 text-emerald-800 hover:text-white border border-emerald-200 py-2 rounded-lg font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4" />
                        <span>Enter as {auth.currentUser.email}</span>
                      </button>
                    )}
                </div>
              ) : (
                <form onSubmit={handleAdminCredentialSubmit} className="space-y-3.5 text-xs">
                  <div>
                    <label className="font-semibold text-slate-800 block mb-1">
                      Verified System Role:
                    </label>
                    <select
                      value={adminVerifiedRole}
                      onChange={(e) => setAdminVerifiedRole(e.target.value as AdminRole)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 font-semibold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#024794] focus:border-[#024794] cursor-pointer"
                    >
                      <option value="HR_Specialist">Human Resource Administrative</option>
                      <option value="HR_Supervisor">Human Resource Supervisor</option>
                      <option value="HR_Chief">Human Resource Chief</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-800 block mb-1">
                        Official Agency Employee ID:
                      </label>
                      <input
                        type="text"
                        required
                        value={adminEmployeeId}
                        onChange={(e) => setAdminEmployeeId(e.target.value)}
                        placeholder="Enter authorized Employee ID"
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#024794] focus:border-[#024794]"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-800 block mb-1">
                        Security Passkey / Password:
                      </label>
                      <div className="relative">
                        <input
                          type={showAdminPasskey ? 'text' : 'password'}
                          required
                          value={adminPasskey}
                          onChange={(e) => setAdminPasskey(e.target.value)}
                          placeholder="Enter secure passkey"
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 pr-9 font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#024794] focus:border-[#024794]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPasskey(!showAdminPasskey)}
                          className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          {showAdminPasskey ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-[#024794] hover:bg-[#033b7a] disabled:opacity-60 text-white py-2.5 rounded-lg font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5 text-amber-300" />
                    <span>{loading ? 'Verifying...' : 'Verify Role & Enter Dashboard'}</span>
                  </button>
                </form>
              )}

              <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-xl text-xs space-y-1 text-slate-700">
                <div className="flex items-center gap-1.5 text-amber-950 font-bold text-[11px]">
                  <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>
                    Statutory Notice &amp; Warning (Republic Act No. 10173 &amp; CSC ORAOHRA):
                  </span>
                </div>
                <p className="text-[11px] text-amber-900 leading-relaxed">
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

      {otpModalData && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full border border-slate-200 shadow-xl overflow-hidden">
            <div className="bg-[#024794] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-300" />
                <h3 className="font-bold text-xs">6-Digit Account Verification</h3>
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
              <p className="text-xs text-slate-600 leading-relaxed">
                Verification code for <strong>{otpModalData.email}</strong> (expires in 10 mins).
                The portal does not access applicant Gmail accounts.
              </p>

              {otpModalData.generatedCode && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-center justify-between">
                  <span>Verification Code:</span>
                  <strong className="font-mono text-sm tracking-widest">
                    {otpModalData.generatedCode}
                  </strong>
                </div>
              )}

              {otpError && (
                <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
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
                className="w-full text-center tracking-[0.45em] font-mono text-lg font-black py-2 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#024794] focus:border-[#024794]"
              />

              <button
                type="submit"
                disabled={otpLoading || otpCode.length !== 6}
                className="w-full bg-[#024794] hover:bg-[#033b7a] disabled:opacity-60 text-white text-xs font-bold py-2.5 rounded-lg shadow-xs cursor-pointer"
              >
                {otpLoading ? 'Verifying...' : 'Verify & Continue to Vacancies'}
              </button>

              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-slate-500">Need a new code?</span>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || otpLoading}
                  onClick={handleResendOtp}
                  className="font-bold text-[#024794] hover:underline disabled:text-slate-400 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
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