import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { auth, db, signInWithGoogle, signOutUser } from '../lib/firebase';
import { PortalRole, PortalUserProfile } from '../types';
import { ActivePortalPov } from '../lib/portalSession';
import {
  loginBfarEmployee,
  loginExternalApplicant,
  registerBfarEmployee,
  registerExternalApplicant,
  sendExternalApplicantOtp,
} from '../lib/portalAuthService';
import { lookupInternalEmployee } from '../lib/firestoreService';

interface PortalSignInGateProps {
  selectedOption: ActivePortalPov;
  onSelectOption: (option: ActivePortalPov) => void;
  onAuthenticatedUser: (profile: PortalUserProfile) => void;
  onProceedToHrPortal?: () => void;
  onNavigateToFrontPage?: () => void;
}

type EmployeeEmailOption = 'bfar_email' | 'personal_gmail';
type EmployeeAppointmentCategory =
  | 'Permanent'
  | 'Casual'
  | 'Consultant'
  | 'COS'
  | 'JO'
  | 'Pakyaw';

const APPOINTMENT_TOGGLE_OPTIONS: {
  id: EmployeeAppointmentCategory;
  label: string;
  requiresId: boolean;
  prefixHint?: string;
}[] = [
  { id: 'Permanent', label: 'Permanent', requiresId: false },
  { id: 'Casual', label: 'Casual', requiresId: false },
  { id: 'Consultant', label: 'Consultant', requiresId: false },
  { id: 'COS', label: 'COS (COS****)', requiresId: true, prefixHint: 'COS****' },
  { id: 'JO', label: 'JO (JO****)', requiresId: true, prefixHint: 'JO****' },
  { id: 'Pakyaw', label: 'Pakyaw (PKYAW****)', requiresId: true, prefixHint: 'PKYAW****' },
];

const NO_ID_REQUIRED_CATEGORIES: EmployeeAppointmentCategory[] = [
  'Permanent',
  'Casual',
  'Consultant',
];

const PORTAL_HEADING_STYLE: React.CSSProperties = {
  fontFamily: "'Cormorant Garamond', Georgia, serif",
};

const PORTAL_SANS_STYLE: React.CSSProperties = {
  fontFamily:
    "'DM Sans', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

function validateEngagementEmployeeId(
  category: EmployeeAppointmentCategory,
  rawId?: string
): string {
  if (NO_ID_REQUIRED_CATEGORIES.includes(category)) {
    return '';
  }

  const normalized = (rawId || '').trim().toUpperCase().replace(/\s+/g, '');

  if (category === 'COS') {
    if (!/^COS[-_]?[A-Z0-9]{2,}$/.test(normalized)) {
      throw new Error(
        'Para sa COS, required ang Employee ID sa format na COS**** (hal. COS0001 o COS-0001).'
      );
    }
    return normalized;
  }

  if (category === 'JO') {
    if (!/^JO[-_]?[A-Z0-9]{2,}$/.test(normalized)) {
      throw new Error(
        'Para sa JO, required ang Employee ID sa format na JO**** (hal. JO0001 o JO-0001).'
      );
    }
    return normalized;
  }

  if (!/^PKYAW[-_]?[A-Z0-9]{2,}$/.test(normalized)) {
    throw new Error(
      'Para sa Pakyaw, required ang Employee ID sa format na PKYAW**** (hal. PKYAW0001 o PKYAW-0001).'
    );
  }
  return normalized;
}

function mapCategoryToEmploymentStatus(
  category: EmployeeAppointmentCategory
): 'Permanent' | 'Casual' | 'Contractual' | 'Job Order / COS' {
  if (category === 'Permanent') return 'Permanent';
  if (category === 'Casual') return 'Casual';
  if (category === 'Consultant') return 'Contractual';
  return 'Job Order / COS';
}

function getRoleLabel(role: PortalRole): string {
  return role === 'bfar_employee' ? '1. BFAR Employee' : '2. External Applicant';
}

function formatSignInErrorNotice(
  caughtError: unknown,
  identifier?: string | null
): string {
  const rawMessage =
    caughtError instanceof Error ? caughtError.message : 'Sign-in failed.';
  const normalized = rawMessage.toLowerCase();
  const trimmedId = identifier?.trim();
  const idLabel = trimmedId ? ` para sa "${trimmedId}"` : '';

  if (
    normalized.includes('auth/invalid-credential') ||
    normalized.includes('auth/wrong-password') ||
    normalized.includes('auth/user-not-found') ||
    normalized.includes('invalid login credentials')
  ) {
    return `Notice: Mali ang Employee ID/Email o Password${idLabel}. I-check ang caps lock, extra spaces, o subukan ang nakarehistrong email imbes na ID; kung bagong link lang sa usernames, siguraduhing tugma ang password sa Firebase Authentication.`;
  }

  if (normalized.includes('auth/too-many-requests')) {
    return 'Notice: Pansamantalang naka-lock ang sign-in dahil sa sunod-sunod na failed attempts. Huwag munang i-spam ang Sign In; maghintay ng ilang minuto bago subukan muli.';
  }

  if (normalized.includes('auth/network-request-failed')) {
    return 'Notice: May problema sa koneksyon habang nagbe-verify ng account. I-check ang internet connection at i-click muli ang Sign In.';
  }

  if (normalized.includes('not linked to any registered email')) {
    return `Notice: Hindi pa naka-link${idLabel} sa usernames o internal_employees. I-verify ang document ID sa Firestore o mag-sign in gamit ang nakarehistrong email.`;
  }

  return `Notice: ${rawMessage}`;
}

async function assertExpectedPortalRole(
  profile: PortalUserProfile,
  expectedRole: PortalRole
): Promise<void> {
  const registeredRole = profile?.role;

  if (!registeredRole) {
    try {
      await signOutUser();
    } catch {
      // ignore sign-out error
    }
    throw new Error(
      `Walang nakarehistrong portal role ang account na ito. Mag-register muna sa ${getRoleLabel(
        expectedRole
      )}.`
    );
  }

  if (registeredRole !== expectedRole) {
    try {
      await signOutUser();
    } catch {
      // ignore sign-out error
    }
    throw new Error(
      `Bawal ang cross-login: ang account na ito ay naka-register sa ${getRoleLabel(
        registeredRole
      )} at hindi pwedeng mag-sign in sa ${getRoleLabel(expectedRole)}.`
    );
  }
}

export const PortalSignInGate: React.FC<PortalSignInGateProps> = ({
  selectedOption,
  onSelectOption,
  onAuthenticatedUser,
  onProceedToHrPortal,
  onNavigateToFrontPage,
}) => {
  const errorBannerRef = useRef<HTMLDivElement | null>(null);

  const [gateStep, setGateStep] = useState<'front_page' | 'form'>('form');

  const [empMode, setEmpMode] = useState<'login' | 'register'>('login');
  const [empEmailOption, setEmpEmailOption] = useState<EmployeeEmailOption>('bfar_email');
  const [empAppointmentCategory, setEmpAppointmentCategory] =
    useState<EmployeeAppointmentCategory>('Permanent');
  const [isPositionPickerOpen, setIsPositionPickerOpen] = useState(false);
  const [empFullName, setEmpFullName] = useState('');
  const [empDivision, setEmpDivision] = useState('');
  const [empIdOrEmail, setEmpIdOrEmail] = useState('');
  const [empIdInput, setEmpIdInput] = useState('');
  const [empGmail, setEmpGmail] = useState('');
  const [empOtpCode, setEmpOtpCode] = useState('');
  const [empOtpSent, setEmpOtpSent] = useState(false);
  const [empOtpVerified, setEmpOtpVerified] = useState(false);
  const [isSendingEmpOtp, setIsSendingEmpOtp] = useState(false);
  const [empPassword, setEmpPassword] = useState('');
  const [empConfirmPassword, setEmpConfirmPassword] = useState('');
  const [showEmpPassword, setShowEmpPassword] = useState(false);
  const [showEmpConfirmPassword, setShowEmpConfirmPassword] = useState(false);

  const [extMode, setExtMode] = useState<'register' | 'login'>('register');
  const [extUsername, setExtUsername] = useState('');
  const [extEmail, setExtEmail] = useState('');
  const [extPassword, setExtPassword] = useState('');
  const [extConfirmPassword, setExtConfirmPassword] = useState('');
  const [showExtPassword, setShowExtPassword] = useState(false);
  const [showExtConfirmPassword, setShowExtConfirmPassword] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);

  const [adminRoleLabel, setAdminRoleLabel] = useState('Human Resource Administrative');
  const [adminEmployeeId, setAdminEmployeeId] = useState('');
  const [adminPasskey, setAdminPasskey] = useState('');
  const [showAdminPasskey, setShowAdminPasskey] = useState(false);

  const [currentUser, setCurrentUser] = useState<User | null>(auth.currentUser);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (errorMessage && errorBannerRef.current) {
      errorBannerRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [errorMessage]);

  useEffect(() => {
    if (
      selectedOption !== 'bfar_employee' &&
      selectedOption !== 'external_applicant' &&
      selectedOption !== 'hr_admin'
    ) {
      onSelectOption('bfar_employee');
      setGateStep('front_page');
    } else if (selectedOption === 'hr_admin') {
      setGateStep('form');
    }
  }, [selectedOption, onSelectOption]);

  const resetMessages = () => {
    setErrorMessage(null);
    setInfoMessage(null);
  };

  const resetEmployeeOtpState = () => {
    setEmpOtpCode('');
    setEmpOtpSent(false);
    setEmpOtpVerified(false);
  };

  const resetExternalOtpState = () => {
    setOtpCode('');
    setOtpSent(false);
    setOtpVerified(false);
  };

  const isEmployeeIdRequired = !NO_ID_REQUIRED_CATEGORIES.includes(empAppointmentCategory);

  const handleSelectAppointmentCategory = (category: EmployeeAppointmentCategory) => {
    resetMessages();
    setEmpAppointmentCategory(category);
    if (NO_ID_REQUIRED_CATEGORIES.includes(category)) {
      setEmpIdInput('');
    }
  };

  const extractPortalProfile = (authResult: unknown): PortalUserProfile => {
    if (authResult && typeof authResult === 'object' && 'profile' in authResult) {
      return (authResult as { profile: PortalUserProfile }).profile;
    }
    return authResult as PortalUserProfile;
  };

  const parseOtpResponse = (otpResult: unknown): { deliveredViaEmail: boolean } => {
    if (otpResult && typeof otpResult === 'object') {
      const maybeObj = otpResult as { deliveredViaEmail?: unknown };
      return { deliveredViaEmail: Boolean(maybeObj.deliveredViaEmail) };
    }
    return { deliveredViaEmail: false };
  };

  const checkIsAuthorizedAdmin = async (email?: string | null): Promise<boolean> => {
    const normalized = (email || '').trim().toLowerCase();
    if (!normalized) return false;
    if (normalized === 'jaiciervo7@gmail.com' || normalized.endsWith('@bfar.da.gov.ph')) {
      return true;
    }
    try {
      const staffQuery = query(
        collection(db, 'authorized_staff'),
        where('email', '==', normalized)
      );
      const staffSnap = await getDocs(staffQuery);
      if (!staffSnap.empty) {
        const staffDoc = staffSnap.docs[0].data() as { active?: boolean };
        return staffDoc.active !== false;
      }
    } catch {
      return false;
    }
    return false;
  };

  const resolveEmailFromEmployeeId = async (rawId: string): Promise<{
    email: string;
    uid?: string;
    fullName?: string;
    division?: string;
    status?: string;
  }> => {
    const trimmed = rawId.trim();
    const normalizedUpper = trimmed.toUpperCase();
    const normalizedLower = trimmed.toLowerCase();

    for (const docId of Array.from(new Set([normalizedLower, trimmed]))) {
      if (!docId) continue;
      try {
        const usernameSnap = await getDoc(doc(db, 'usernames', docId));
        if (usernameSnap.exists()) {
          const data = usernameSnap.data() as {
            email?: string;
            uid?: string;
            fullName?: string;
            division?: string;
          };
          if (data.email?.trim()) {
            return {
              email: data.email.trim().toLowerCase(),
              uid: data.uid,
              fullName: data.fullName,
              division: data.division,
            };
          }
        }
      } catch {
        // ignore lookup error and try next candidate
      }
    }

    for (const candidate of Array.from(new Set([normalizedUpper, trimmed, normalizedLower]))) {
      if (!candidate) continue;
      try {
        const q = query(collection(db, 'usernames'), where('username', '==', candidate));
        const snap = await getDocs(q);
        if (!snap.empty) {
          const data = snap.docs[0].data() as {
            email?: string;
            uid?: string;
            fullName?: string;
            division?: string;
          };
          if (data.email?.trim()) {
            return {
              email: data.email.trim().toLowerCase(),
              uid: data.uid,
              fullName: data.fullName,
              division: data.division,
            };
          }
        }
      } catch {
        // ignore query error and try next candidate
      }
    }

    const verifiedRecord = await lookupInternalEmployee(normalizedUpper);
    if (verifiedRecord?.email?.trim()) {
      return {
        email: verifiedRecord.email.trim().toLowerCase(),
        fullName: verifiedRecord.fullName,
        division: verifiedRecord.division,
        status: (verifiedRecord as unknown as { status?: string }).status,
      };
    }

    throw new Error(
      `Employee ID "${trimmed}" is not linked to any registered email in usernames or internal_employees.`
    );
  };

  const handleSendEmployeeOtp = async () => {
    resetMessages();
    setIsSendingEmpOtp(true);
    try {
      const targetEmail =
        empEmailOption === 'bfar_email'
          ? empIdOrEmail.trim().toLowerCase()
          : empGmail.trim().toLowerCase();

      if (!targetEmail) {
        throw new Error(
          empEmailOption === 'bfar_email'
            ? 'Please enter your @bfar.da.gov.ph email address first.'
            : 'Please enter your Gmail address first.'
        );
      }

      if (empEmailOption === 'bfar_email' && !targetEmail.endsWith('@bfar.da.gov.ph')) {
        throw new Error('Option 1 requires an official @bfar.da.gov.ph email address.');
      }

      if (empEmailOption === 'personal_gmail' && !targetEmail.endsWith('@gmail.com')) {
        throw new Error('Option 2 requires a valid @gmail.com email address.');
      }

      if (!empPassword || empPassword.length < 6) {
        throw new Error('Please enter a password (at least 6 characters) before sending the OTP.');
      }

      const derivedUsername = empFullName.trim() || targetEmail.split('@')[0];
      const otpResult: unknown = await sendExternalApplicantOtp(
        targetEmail,
        derivedUsername,
        empPassword
      );
      const { deliveredViaEmail } = parseOtpResponse(otpResult);

      if (!deliveredViaEmail) {
        throw new Error(
          'Unable to send OTP email. Please ensure VITE_OTP_WEBHOOK_URL is configured and deployed.'
        );
      }

      setEmpOtpSent(true);
      setEmpOtpVerified(false);
      setInfoMessage(
        `A 6-digit verification code was sent to ${targetEmail}. Please check your Inbox, or your Spam/Junk folder if you do not see it within a minute.`
      );
    } catch (caughtError: unknown) {
      setErrorMessage(
        caughtError instanceof Error ? caughtError.message : 'Unable to send 6-digit OTP.'
      );
    } finally {
      setIsSendingEmpOtp(false);
    }
  };

  const handleEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!empPassword.trim()) {
      setErrorMessage('Notice: Kailangan ang Password para sa BFAR Employee sign-in.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (empMode === 'register') {
        if (!empFullName.trim()) {
          throw new Error('Please enter your full name.');
        }
        if (!empDivision.trim()) {
          throw new Error('Please enter your BFAR office or division.');
        }
        if (empPassword.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        if (empPassword !== empConfirmPassword) {
          throw new Error('Passwords do not match.');
        }
        if (!/^\d{6}$/.test(empOtpCode.trim())) {
          throw new Error('Please enter the 6-digit OTP code sent for verification.');
        }

        const primaryEmail =
          empEmailOption === 'bfar_email'
            ? empIdOrEmail.trim().toLowerCase()
            : empGmail.trim().toLowerCase();

        if (!primaryEmail) {
          throw new Error('Please enter your email address.');
        }

        if (empEmailOption === 'bfar_email' && !primaryEmail.endsWith('@bfar.da.gov.ph')) {
          throw new Error('1st Choice requires an official @bfar.da.gov.ph email address.');
        }

        if (empEmailOption === 'personal_gmail' && !primaryEmail.endsWith('@gmail.com')) {
          throw new Error('2nd Option requires a valid @gmail.com email address.');
        }

        const validatedEmployeeId = validateEngagementEmployeeId(
          empAppointmentCategory,
          empIdInput
        );

        const regResult: unknown = await registerBfarEmployee({
          email: primaryEmail,
          password: empPassword,
          fullName: empFullName.trim(),
          division: empDivision.trim(),
          ...(validatedEmployeeId ? { employeeId: validatedEmployeeId } : {}),
          currentPosition: empAppointmentCategory,
          employmentStatus: mapCategoryToEmploymentStatus(empAppointmentCategory),
          code: empOtpCode.trim(),
          authChannel: empEmailOption,
        });
        const profile = extractPortalProfile(regResult);

        await assertExpectedPortalRole(profile, 'bfar_employee');
        setEmpOtpVerified(true);

        if (!profile.emailVerified) {
          setInfoMessage(
            `Account created for ${primaryEmail}. Complete verification before full portal entry.`
          );
          return;
        }

        onAuthenticatedUser({
          ...profile,
          role: 'bfar_employee',
          currentPosition: empAppointmentCategory,
        });
        return;
      }

      const rawInput = empIdOrEmail.trim();
      if (!rawInput) {
        setErrorMessage('Notice: Ilagay ang valid na DA-BFAR Employee ID o email address.');
        return;
      }

      if (!rawInput.includes('@')) {
        const resolved = await resolveEmailFromEmployeeId(rawInput);
        if (resolved.status === 'Inactive') {
          throw new Error('Access denied: This BFAR Employee ID is inactive.');
        }

        const loginResult: unknown = await loginBfarEmployee(resolved.email, empPassword);
        const profile = extractPortalProfile(loginResult);
        await assertExpectedPortalRole(profile, 'bfar_employee');

        if (!profile.emailVerified) {
          throw new Error(
            'Access denied: Your account email is not yet verified. Please verify your email/OTP first.'
          );
        }

        onAuthenticatedUser({
          ...profile,
          fullName: resolved.fullName || profile.fullName,
          division: resolved.division || profile.division,
          role: 'bfar_employee',
        });
        return;
      }

      const normalizedEmail = rawInput.toLowerCase();
      const loginResult: unknown = await loginBfarEmployee(normalizedEmail, empPassword);
      const profile = extractPortalProfile(loginResult);
      await assertExpectedPortalRole(profile, 'bfar_employee');

      if (!profile.emailVerified) {
        throw new Error(
          'Access denied: Your email is not yet verified. Please complete OTP or email verification first.'
        );
      }

      onAuthenticatedUser({ ...profile, role: 'bfar_employee' });
    } catch (caughtError: unknown) {
      setErrorMessage(formatSignInErrorNotice(caughtError, empIdOrEmail));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendOtp = async () => {
    resetMessages();
    setIsSendingOtp(true);
    try {
      const normalizedEmail = extEmail.trim().toLowerCase();
      if (!normalizedEmail) {
        throw new Error('Please enter your Gmail address first.');
      }
      if (!extPassword) {
        throw new Error('Please enter your password before sending the OTP.');
      }

      const derivedUsername = extUsername.trim() || normalizedEmail.split('@')[0];
      const otpResult: unknown = await sendExternalApplicantOtp(
        normalizedEmail,
        derivedUsername,
        extPassword
      );
      const { deliveredViaEmail } = parseOtpResponse(otpResult);

      if (!deliveredViaEmail) {
        throw new Error(
          'Unable to send OTP email. Please ensure VITE_OTP_WEBHOOK_URL is configured and deployed.'
        );
      }

      setOtpSent(true);
      setOtpVerified(false);
      setInfoMessage(
        `A 6-digit verification code was sent to ${normalizedEmail}. Please check your Inbox, or your Spam/Junk folder if you do not see it within a minute.`
      );
    } catch (caughtError: unknown) {
      setErrorMessage(
        caughtError instanceof Error ? caughtError.message : 'Unable to send 6-digit OTP.'
      );
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleExternalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setIsSubmitting(true);
    try {
      const normalizedEmail = extEmail.trim().toLowerCase();
      if (extMode === 'login') {
        const loginResult: unknown = await loginExternalApplicant(normalizedEmail, extPassword);
        const profile = extractPortalProfile(loginResult);
        await assertExpectedPortalRole(profile, 'external_applicant');

        if (!profile.emailVerified) {
          throw new Error('Please verify your Gmail OTP before signing in.');
        }

        onAuthenticatedUser({
          ...profile,
          role: 'external_applicant',
          email: profile.email || normalizedEmail,
          fullName:
            profile.fullName ||
            extUsername.trim() ||
            normalizedEmail.split('@')[0] ||
            'External Applicant',
          emailVerified: true,
        });
      } else {
        if (!extUsername.trim()) {
          throw new Error('Please enter a username.');
        }
        if (extPassword.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        if (extPassword !== extConfirmPassword) {
          throw new Error('Password and Confirm Password must match.');
        }
        if (!/^\d{6}$/.test(otpCode.trim())) {
          throw new Error('Please enter the 6-digit Gmail OTP code.');
        }

        const resolvedUid =
          auth.currentUser?.uid ||
          (typeof window !== 'undefined' &&
            (window as unknown as { __bfarOtpUid?: string }).__bfarOtpUid) ||
          `ext_${Date.now()}`;

        const regResult: unknown = await registerExternalApplicant({
          uid: resolvedUid,
          email: normalizedEmail,
          username: extUsername.trim(),
          password: extPassword,
          code: otpCode.trim(),
        });

        const profile = extractPortalProfile(regResult);
        await assertExpectedPortalRole(profile, 'external_applicant');
        setOtpVerified(true);

        if (!profile.emailVerified) {
          setInfoMessage('Applicant account created. Complete OTP verification to activate access.');
          return;
        }

        onAuthenticatedUser({
          ...profile,
          uid: profile.uid || resolvedUid,
          role: 'external_applicant',
          email: profile.email || normalizedEmail,
          fullName:
            profile.fullName ||
            extUsername.trim() ||
            normalizedEmail.split('@')[0] ||
            'External Applicant',
          emailVerified: true,
        });
      }
    } catch (caughtError: unknown) {
      setErrorMessage(
        extMode === 'login'
          ? formatSignInErrorNotice(caughtError, extEmail)
          : caughtError instanceof Error
          ? caughtError.message
          : 'External Applicant sign-up failed.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const completeAdminLoginRedirect = () => {
    onSelectOption('bfar_employee');
    setGateStep('front_page');
    if (onProceedToHrPortal) {
      onProceedToHrPortal();
      return;
    }
    onNavigateToFrontPage?.();
  };

  const handleAdminGoogleSignIn = async () => {
    resetMessages();
    setIsGoogleSigningIn(true);
    let signedInEmail: string | null = currentUser?.email ?? null;
    try {
      const user = await signInWithGoogle();
      signedInEmail = user.email ?? signedInEmail;
      const isAuthorized = await checkIsAuthorizedAdmin(user.email);

      if (!isAuthorized) {
        try {
          await signOutUser();
        } catch {
          // ignore sign-out error
        }
        throw new Error(
          `Gmail account ${user.email} is not authorized for HR Admin / HRMPSB access.`
        );
      }

      completeAdminLoginRedirect();
    } catch (caughtError: unknown) {
      setErrorMessage(formatSignInErrorNotice(caughtError, signedInEmail));
    } finally {
      setIsGoogleSigningIn(false);
    }
  };

  const handleHrAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const trimmedInput = adminEmployeeId.trim();
    if (!trimmedInput) {
      setErrorMessage('Notice: Ilagay ang Official Agency Employee ID o Gmail address.');
      return;
    }
    if (!adminPasskey.trim()) {
      setErrorMessage('Notice: Ilagay ang Security Passkey / Password.');
      return;
    }

    setIsSubmitting(true);
    try {
      let targetEmail = '';

      if (trimmedInput.includes('@')) {
        targetEmail = trimmedInput.toLowerCase();
      } else {
        const resolved = await resolveEmailFromEmployeeId(trimmedInput);
        if (resolved.status === 'Inactive') {
          throw new Error('Access denied: This BFAR Employee ID is inactive.');
        }
        targetEmail = resolved.email;
      }

      const loginResult: unknown = await loginBfarEmployee(targetEmail, adminPasskey);
      const profile = extractPortalProfile(loginResult);
      if (!profile.emailVerified) {
        throw new Error('Access denied: Your account email is not yet verified.');
      }

      const authorized = await checkIsAuthorizedAdmin(profile.email || targetEmail);
      if (!authorized) {
        try {
          await signOutUser();
        } catch {
          // ignore sign-out error
        }
        throw new Error('Access denied: This account is not authorized for HR Admin / HRMPSB.');
      }

      completeAdminLoginRedirect();
    } catch (caughtError: unknown) {
      setErrorMessage(formatSignInErrorNotice(caughtError, adminEmployeeId));
    } finally {
      setIsSubmitting(false);
    }
  };

  const isHrAdminActive = selectedOption === 'hr_admin';
  const currentEmailLower = (currentUser?.email || '').trim().toLowerCase();
  const isAdminSessionActive = Boolean(
    currentUser &&
      (currentEmailLower === 'jaiciervo7@gmail.com' ||
        currentEmailLower.endsWith('@bfar.da.gov.ph'))
  );

  if (isAdminSessionActive) {
    return null;
  }

  return (
    <section
      className="w-full max-w-6xl mx-auto bg-white border border-[#DCE2E8] rounded-md overflow-hidden my-3 sm:my-4 text-sm font-normal tabular-nums text-[#0F172A] shadow-2xs"
      style={PORTAL_SANS_STYLE}
    >
      <div className="w-full bg-[#071A2F] text-white px-6 sm:px-8 py-6 sm:py-7 border-b-4 border-[#C69214] text-center">
        <span className="inline-block text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#FBF7EC] bg-[#0F3557] border border-[#C69214]/50 px-3 py-1 rounded-xs mb-2.5">
          DA-BFAR Recruitment Portal &bull; Role-Based POV
        </span>

        <h2
          className="text-xl sm:text-3xl font-bold tracking-tight uppercase text-white"
          style={PORTAL_HEADING_STYLE}
        >
          {isHrAdminActive ? 'HR ADMIN (HRMPSB PORTAL)' : 'PORTAL SIGN-IN'}
        </h2>
        <p className="text-xs sm:text-sm text-slate-200 mt-1.5 font-normal">
          {isHrAdminActive
            ? 'Restricted staff verification mode enabled via header toggle.'
            : gateStep === 'front_page'
            ? 'Choose your portal category below to continue.'
            : 'Choose your role to enter with scoped permissions and isolated data access.'}
        </p>
      </div>

      <div className="w-full p-4 sm:p-6">
        {!isHrAdminActive && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 mb-5">
            <button
              type="button"
              onClick={() => {
                resetMessages();
                onSelectOption('bfar_employee');
                setGateStep('form');
              }}
              className={`group text-left p-4 sm:p-5 rounded-md border-2 transition-all cursor-pointer ${
                gateStep === 'form' && selectedOption === 'bfar_employee'
                  ? 'border-[#0F3557] bg-[#FBF7EC] shadow-2xs'
                  : 'border-[#DCE2E8] hover:border-[#0F3557]/60 hover:bg-[#F8FAFC] bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 text-[#0F3557]" />
                  <span className="text-sm sm:text-base font-bold text-[#0F172A]">
                    1. BFAR Employee
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F3557] opacity-80 group-hover:opacity-100">
                  <span>Continue</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#475569] font-normal">
                Strict Role Lock &bull; Registered BFAR Employees Only
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                resetMessages();
                onSelectOption('external_applicant');
                setGateStep('form');
              }}
              className={`group text-left p-4 sm:p-5 rounded-md border-2 transition-all cursor-pointer ${
                gateStep === 'form' && selectedOption === 'external_applicant'
                  ? 'border-[#0D4F3C] bg-emerald-50/70 shadow-2xs'
                  : 'border-[#DCE2E8] hover:border-[#0D4F3C]/60 hover:bg-[#F8FAFC] bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#0D4F3C]" />
                  <span className="text-sm sm:text-base font-bold text-[#0F172A]">
                    2. External Applicant
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0D4F3C] opacity-80 group-hover:opacity-100">
                  <span>Continue</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#475569] font-normal">
                Strict Role Lock &bull; Registered External Applicants Only
              </p>
            </button>
          </div>
        )}

        {!isHrAdminActive && gateStep === 'front_page' && (
          <div className="p-3.5 rounded-xs bg-[#F6F7F9] border border-[#DCE2E8] text-xs sm:text-sm text-[#475569] flex items-start gap-2.5">
            <HelpCircle className="w-4 h-4 text-[#0F3557] shrink-0 mt-0.5" />
            <p className="font-normal leading-relaxed">
              Select a role above to open the sign-in or registration form. Accounts are strictly
              locked to the portal role where they registered; cross-login between Option 1 and
              Option 2 is not allowed.
            </p>
          </div>
        )}

        {errorMessage && (
          <div
            ref={errorBannerRef}
            role="alert"
            className="mb-4 p-3 rounded-xs bg-rose-50 border border-rose-200 text-xs sm:text-sm font-semibold text-rose-800"
          >
            {errorMessage}
          </div>
        )}

        {infoMessage && (
          <div className="mb-4 p-3 rounded-xs bg-emerald-50 border border-emerald-200 text-xs sm:text-sm font-semibold text-[#0D4F3C]">
            {infoMessage}
          </div>
        )}

        {!isHrAdminActive && gateStep === 'form' && selectedOption === 'bfar_employee' && (
          <div className="w-full border border-[#DCE2E8] rounded-md p-4 sm:p-5 bg-[#F6F7F9]">
            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5 pb-3 border-b border-[#DCE2E8]">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#0F172A]">
                  BFAR Employee Internal Portal
                </h3>
                <p className="text-xs sm:text-sm text-[#475569] mt-0.5 font-normal">
                  {empMode === 'login' ? (
                    <>
                      Sign in only if your account was registered under{' '}
                      <span className="font-bold text-[#0F3557]">1. BFAR Employee</span>.
                    </>
                  ) : (
                    <>
                      Primary option:{' '}
                      <span className="font-bold text-[#0F3557]">@bfar.da.gov.ph</span>. Secondary
                      registration option:{' '}
                      <span className="font-bold text-[#0D4F3C]">Personal Gmail</span> with OTP
                      verification.
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setIsPositionPickerOpen(false);
                    setGateStep('front_page');
                  }}
                  className="h-9 px-3 rounded-xs border border-[#DCE2E8] bg-white hover:bg-[#F6F7F9] text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer"
                >
                  Front Page
                </button>
                <div className="inline-flex rounded-xs border border-[#DCE2E8] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      resetMessages();
                      resetEmployeeOtpState();
                      setIsPositionPickerOpen(false);
                      setEmpMode('login');
                    }}
                    className={`h-8 px-3 text-xs sm:text-sm font-bold rounded-xs cursor-pointer ${
                      empMode === 'login' ? 'bg-[#0F3557] text-white' : 'text-[#475569]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetMessages();
                      resetEmployeeOtpState();
                      setEmpMode('register');
                    }}
                    className={`h-8 px-3 text-xs sm:text-sm font-bold rounded-xs cursor-pointer ${
                      empMode === 'register' ? 'bg-[#0F3557] text-white' : 'text-[#475569]'
                    }`}
                  >
                    Register
                  </button>
                </div>
              </div>
            </div>

            <form onSubmit={handleEmployeeSubmit} className="w-full space-y-3.5">
              {empMode === 'register' && (
                <>
                  <div className="w-full flex flex-col items-center text-center py-0.5">
                    <label className="block text-sm font-bold text-[#0F172A] mb-1.5">
                      Position / Engagement Type *
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsPositionPickerOpen((prev) => !prev)}
                      className="w-full sm:w-auto min-w-[260px] h-10 px-3.5 rounded-xs border border-[#DCE2E8] bg-white hover:border-[#0F3557] text-sm font-bold text-[#0F172A] flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <span>
                        {APPOINTMENT_TOGGLE_OPTIONS.find((opt) => opt.id === empAppointmentCategory)
                          ?.label || empAppointmentCategory}
                      </span>
                      <span className="text-[#0F3557] text-xs">
                        {isPositionPickerOpen ? '▲' : '▼'}
                      </span>
                    </button>

                    {isPositionPickerOpen && (
                      <div
                        role="listbox"
                        aria-label="Select Position or Engagement Type"
                        className="mt-1.5 w-full sm:w-76 max-h-48 overflow-y-auto rounded-xs border border-[#DCE2E8] bg-white shadow-2xs divide-y divide-[#DCE2E8]"
                      >
                        {APPOINTMENT_TOGGLE_OPTIONS.map((item) => {
                          const active = empAppointmentCategory === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                handleSelectAppointmentCategory(item.id);
                                setIsPositionPickerOpen(false);
                              }}
                              className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#0F3557] text-white font-bold'
                                  : 'bg-white text-[#0F172A] font-normal hover:bg-[#FBF7EC]'
                              }`}
                            >
                              <span>{item.label}</span>
                              <span
                                className={`text-xs ${
                                  active ? 'text-[#FBF7EC]' : 'text-[#475569]'
                                }`}
                              >
                                {item.requiresId ? 'ID Required' : 'No ID Needed'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <p className="text-xs text-[#475569] mt-1 font-normal">
                      {isEmployeeIdRequired
                        ? `Required ID prefix for ${empAppointmentCategory}: ${
                            empAppointmentCategory === 'COS'
                              ? 'COS****'
                              : empAppointmentCategory === 'JO'
                              ? 'JO****'
                              : 'PKYAW****'
                          }`
                        : `${empAppointmentCategory} selected — no Employee Number required (automatically accepted).`}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        resetMessages();
                        resetEmployeeOtpState();
                        setEmpEmailOption('bfar_email');
                      }}
                      className={`p-3 rounded-xs border text-left cursor-pointer ${
                        empEmailOption === 'bfar_email'
                          ? 'border-[#0F3557] bg-[#FBF7EC]'
                          : 'border-[#DCE2E8] bg-white'
                      }`}
                    >
                      <div className="text-sm font-bold text-[#0F172A]">
                        1st Choice: Official @bfar.da.gov.ph Email
                      </div>
                      <div className="text-xs text-[#475569] font-normal mt-0.5">
                        Primary BFAR employee email with verification
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        resetMessages();
                        resetEmployeeOtpState();
                        setEmpEmailOption('personal_gmail');
                      }}
                      className={`p-3 rounded-xs border text-left cursor-pointer ${
                        empEmailOption === 'personal_gmail'
                          ? 'border-[#0D4F3C] bg-emerald-50/70'
                          : 'border-[#DCE2E8] bg-white'
                      }`}
                    >
                      <div className="text-sm font-bold text-[#0F172A]">
                        2nd Option: Personal Gmail (@gmail.com)
                      </div>
                      <div className="text-xs text-[#475569] font-normal mt-0.5">
                        Use personal Gmail + 6-digit OTP
                      </div>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="emp-full-name" className="block text-sm font-bold text-[#0F172A] mb-1">
                        Full Name *
                      </label>
                      <input
                        id="emp-full-name"
                        name="empFullName"
                        type="text"
                        required
                        value={empFullName}
                        onChange={(e) => setEmpFullName(e.target.value)}
                        placeholder="Enter full name"
                        className="w-full h-10 px-3.5 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label htmlFor="emp-division" className="block text-sm font-bold text-[#0F172A] mb-1">
                        BFAR Office / Division *
                      </label>
                      <input
                        id="emp-division"
                        name="empDivision"
                        type="text"
                        required
                        value={empDivision}
                        onChange={(e) => setEmpDivision(e.target.value)}
                        placeholder="Enter office or division"
                        className="w-full h-10 px-3.5 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                      />
                    </div>
                  </div>
                </>
              )}

              {empMode === 'register' && empEmailOption === 'personal_gmail' ? (
                <div
                  className={`grid grid-cols-1 ${
                    isEmployeeIdRequired ? 'sm:grid-cols-2' : 'sm:grid-cols-1'
                  } gap-3.5`}
                >
                  <div>
                    <label htmlFor="emp-gmail" className="block text-sm font-bold text-[#0F172A] mb-1">
                      Personal Gmail Address (@gmail.com) *
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="emp-gmail"
                          name="empGmail"
                          type="email"
                          required
                          autoComplete="off"
                          value={empGmail}
                          onChange={(e) => {
                            setEmpGmail(e.target.value);
                            setEmpOtpVerified(false);
                          }}
                          placeholder="yourname@gmail.com"
                          className="w-full h-10 pl-9 pr-3 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleSendEmployeeOtp}
                        disabled={isSendingEmpOtp || !empGmail.trim()}
                        className="h-10 px-3.5 rounded-xs bg-[#071A2F] hover:bg-[#0F3557] text-white text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {isSendingEmpOtp ? 'Sending...' : empOtpSent ? 'Resend OTP' : 'Send OTP'}
                      </button>
                    </div>
                  </div>

                  {isEmployeeIdRequired && (
                    <div>
                      <label htmlFor="emp-id-gmail" className="block text-sm font-bold text-[#0F172A] mb-1">
                        Employee ID (
                        {empAppointmentCategory === 'COS'
                          ? 'COS****'
                          : empAppointmentCategory === 'JO'
                          ? 'JO****'
                          : 'PKYAW****'}
                        ) *
                      </label>
                      <input
                        id="emp-id-gmail"
                        name="empIdGmail"
                        type="text"
                        required
                        autoComplete="off"
                        value={empIdInput}
                        onChange={(e) => setEmpIdInput(e.target.value)}
                        placeholder={
                          empAppointmentCategory === 'COS'
                            ? 'COS****'
                            : empAppointmentCategory === 'JO'
                            ? 'JO****'
                            : 'PKYAW****'
                        }
                        className="w-full h-10 px-3.5 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A] tabular-nums"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="emp-identifier" className="block text-sm font-bold text-[#0F172A] mb-1">
                      {empMode === 'register'
                        ? 'Official BFAR Email (@bfar.da.gov.ph) *'
                        : 'Official BFAR Email (@bfar.da.gov.ph) or Employee ID *'}
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="emp-identifier"
                          name="empIdentifier"
                          type="text"
                          required
                          autoComplete={empMode === 'register' ? 'email' : 'username'}
                          value={empIdOrEmail}
                          onChange={(e) => {
                            setEmpIdOrEmail(e.target.value);
                            setEmpOtpVerified(false);
                          }}
                          placeholder={
                            empMode === 'register'
                              ? 'name@bfar.da.gov.ph'
                              : 'name@bfar.da.gov.ph or Employee ID'
                          }
                          className="w-full h-10 pl-9 pr-3 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                        />
                      </div>
                      {empMode === 'register' && (
                        <button
                          type="button"
                          onClick={handleSendEmployeeOtp}
                          disabled={isSendingEmpOtp || !empIdOrEmail.trim()}
                          className="h-10 px-3.5 rounded-xs bg-[#071A2F] hover:bg-[#0F3557] text-white text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          {isSendingEmpOtp ? 'Sending...' : empOtpSent ? 'Resend OTP' : 'Send OTP'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="emp-password" className="block text-sm font-bold text-[#0F172A] mb-1">
                      Password *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="emp-password"
                        name="empPassword"
                        type={showEmpPassword ? 'text' : 'password'}
                        required
                        autoComplete={empMode === 'register' ? 'new-password' : 'current-password'}
                        value={empPassword}
                        onChange={(e) => setEmpPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full h-10 pl-9 pr-10 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEmpPassword((prev) => !prev)}
                        aria-label={showEmpPassword ? 'Hide password' : 'Show password'}
                        className="text-slate-500 hover:text-[#0F172A] absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        {showEmpPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {empMode === 'register' && empEmailOption === 'bfar_email' && isEmployeeIdRequired && (
                <div>
                  <label htmlFor="emp-id-bfar" className="block text-sm font-bold text-[#0F172A] mb-1">
                    Employee ID (
                    {empAppointmentCategory === 'COS'
                      ? 'COS****'
                      : empAppointmentCategory === 'JO'
                      ? 'JO****'
                      : 'PKYAW****'}
                    ) *
                  </label>
                  <input
                    id="emp-id-bfar"
                    name="empIdBfar"
                    type="text"
                    required
                    autoComplete="off"
                    value={empIdInput}
                    onChange={(e) => setEmpIdInput(e.target.value)}
                    placeholder={
                      empAppointmentCategory === 'COS'
                        ? 'COS****'
                        : empAppointmentCategory === 'JO'
                        ? 'JO****'
                        : 'PKYAW****'
                    }
                    className="w-full h-10 px-3.5 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A] tabular-nums"
                  />
                </div>
              )}

              {empMode === 'register' && (
                <div
                  className={`grid grid-cols-1 ${
                    empEmailOption === 'personal_gmail' ? 'sm:grid-cols-2' : 'sm:grid-cols-1'
                  } gap-3.5`}
                >
                  {empEmailOption === 'personal_gmail' && (
                    <div>
                      <label htmlFor="emp-password-gmail" className="block text-sm font-bold text-[#0F172A] mb-1">
                        Password *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="emp-password-gmail"
                          name="empPasswordGmail"
                          type={showEmpPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={empPassword}
                          onChange={(e) => setEmpPassword(e.target.value)}
                          placeholder="Enter password"
                          className="w-full h-10 pl-9 pr-10 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEmpPassword((prev) => !prev)}
                          aria-label={showEmpPassword ? 'Hide password' : 'Show password'}
                          className="text-slate-500 hover:text-[#0F172A] absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
                        >
                          {showEmpPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="emp-confirm-password" className="block text-sm font-bold text-[#0F172A] mb-1">
                      Confirm Password *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="emp-confirm-password"
                        name="empConfirmPassword"
                        type={showEmpConfirmPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={empConfirmPassword}
                        onChange={(e) => setEmpConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full h-10 pl-9 pr-10 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEmpConfirmPassword((prev) => !prev)}
                        aria-label={
                          showEmpConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                        }
                        className="text-slate-500 hover:text-[#0F172A] absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        {showEmpConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {empMode === 'register' && (
                <div className="w-full">
                  <label htmlFor="emp-otp" className="block text-sm font-bold text-[#0F172A] mb-1">
                    6-Digit Verification OTP *
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="emp-otp"
                      name="empOtp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      autoComplete="one-time-code"
                      value={empOtpCode}
                      onChange={(e) => setEmpOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      className="w-full h-10 pl-9 pr-3 text-sm tracking-widest font-semibold tabular-nums border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                    />
                  </div>
                  {empOtpSent && !empOtpVerified && (
                    <p className="text-xs text-[#475569] mt-1 font-normal">
                      Not in your Inbox? Please check your{' '}
                      <span className="font-semibold text-[#0F172A]">Spam or Junk</span> folder and
                      mark it as Not Spam.
                    </p>
                  )}
                  {empOtpVerified && (
                    <p className="text-xs text-[#0D4F3C] mt-1 inline-flex items-center gap-1 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> OTP Verified
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 inline-flex items-center gap-2 px-4 rounded-xs bg-[#0F3557] hover:bg-[#071A2F] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-[#C69214]" />
                  <span>
                    {isSubmitting
                      ? 'Verifying...'
                      : empMode === 'login'
                      ? 'Sign In as BFAR Employee'
                      : 'Register BFAR Employee Account'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}

        {!isHrAdminActive && gateStep === 'form' && selectedOption === 'external_applicant' && (
          <div className="w-full border border-[#DCE2E8] rounded-md p-4 sm:p-5 bg-[#F6F7F9]">
            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5 pb-3 border-b border-[#DCE2E8]">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#0F172A]">
                  External Applicant Portal
                </h3>
                <p className="text-xs sm:text-sm text-[#475569] mt-0.5 font-normal">
                  {extMode === 'register'
                    ? 'Register with your personal Gmail address, Username, Password, Confirm Password, and 6-Digit Gmail OTP.'
                    : 'Sign in only if your account was registered under 2. External Applicant.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setGateStep('front_page');
                  }}
                  className="h-9 px-3 rounded-xs border border-[#DCE2E8] bg-white hover:bg-[#F6F7F9] text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer"
                >
                  Front Page
                </button>
                <div className="inline-flex rounded-xs border border-[#DCE2E8] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      resetMessages();
                      resetExternalOtpState();
                      setExtMode('register');
                    }}
                    className={`h-8 px-3 text-xs sm:text-sm font-bold rounded-xs cursor-pointer ${
                      extMode === 'register' ? 'bg-[#0D4F3C] text-white' : 'text-[#475569]'
                    }`}
                  >
                    Register + OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetMessages();
                      resetExternalOtpState();
                      setExtMode('login');
                    }}
                    className={`h-8 px-3 text-xs sm:text-sm font-bold rounded-xs cursor-pointer ${
                      extMode === 'login' ? 'bg-[#0D4F3C] text-white' : 'text-[#475569]'
                    }`}
                  >
                    Sign In
                  </button>
                </div>
              </div>
            </div>

            <form onSubmit={handleExternalSubmit} className="w-full space-y-3.5">
              {extMode === 'register' && (
                <div>
                  <label htmlFor="ext-username" className="block text-sm font-bold text-[#0F172A] mb-1">
                    Username *
                  </label>
                  <input
                    id="ext-username"
                    name="extUsername"
                    type="text"
                    required
                    autoComplete="off"
                    value={extUsername}
                    onChange={(e) => setExtUsername(e.target.value)}
                    placeholder="Enter username"
                    className="w-full h-10 px-3.5 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="ext-email" className="block text-sm font-bold text-[#0F172A] mb-1">
                  Personal Gmail Address *
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="ext-email"
                      name="extEmail"
                      type="email"
                      required
                      autoComplete="email"
                      value={extEmail}
                      onChange={(e) => {
                        setExtEmail(e.target.value);
                        setOtpVerified(false);
                      }}
                      placeholder="yourname@gmail.com"
                      className="w-full h-10 pl-9 pr-3 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                    />
                  </div>
                  {extMode === 'register' && (
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={isSendingOtp || !extEmail.trim()}
                      className="h-10 px-3.5 rounded-xs bg-[#071A2F] hover:bg-[#0F3557] text-white text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {isSendingOtp
                        ? 'Sending OTP...'
                        : otpSent
                        ? 'Resend 6-Digit OTP'
                        : 'Send 6-Digit OTP'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="ext-password" className="block text-sm font-bold text-[#0F172A] mb-1">
                    Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="ext-password"
                      name="extPassword"
                      type={showExtPassword ? 'text' : 'password'}
                      required
                      autoComplete={extMode === 'register' ? 'new-password' : 'current-password'}
                      value={extPassword}
                      onChange={(e) => setExtPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full h-10 pl-9 pr-10 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowExtPassword((prev) => !prev)}
                      aria-label={showExtPassword ? 'Hide password' : 'Show password'}
                      className="text-slate-500 hover:text-[#0F172A] absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showExtPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {extMode === 'register' && (
                  <div>
                    <label htmlFor="ext-confirm-password" className="block text-sm font-bold text-[#0F172A] mb-1">
                      Confirm Password *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="ext-confirm-password"
                        name="extConfirmPassword"
                        type={showExtConfirmPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={extConfirmPassword}
                        onChange={(e) => setExtConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full h-10 pl-9 pr-10 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowExtConfirmPassword((prev) => !prev)}
                        aria-label={
                          showExtConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                        }
                        className="text-slate-500 hover:text-[#0F172A] absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        {showExtConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {extMode === 'register' && (
                <div className="w-full">
                  <label htmlFor="ext-otp" className="block text-sm font-bold text-[#0F172A] mb-1">
                    6-Digit Gmail OTP Code *
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="ext-otp"
                      name="extOtp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      autoComplete="one-time-code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      className="w-full h-10 pl-9 pr-3 text-sm tracking-widest font-semibold tabular-nums border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                    />
                  </div>
                  {otpSent && !otpVerified && (
                    <p className="text-xs text-[#475569] mt-1 font-normal">
                      Not in your Inbox? Please check your{' '}
                      <span className="font-semibold text-[#0F172A]">Spam or Junk</span> folder and
                      mark it as Not Spam.
                    </p>
                  )}
                  {otpVerified && (
                    <p className="text-xs text-[#0D4F3C] mt-1 inline-flex items-center gap-1 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> OTP Verified
                    </p>
                  )}
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 inline-flex items-center gap-2 px-4 rounded-xs bg-[#0D4F3C] hover:bg-[#071A2F] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#C69214]" />
                  <span>
                    {isSubmitting
                      ? 'Verifying...'
                      : extMode === 'register'
                      ? 'Verify OTP & Create Applicant Account'
                      : 'Sign In as External Applicant'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}

        {isHrAdminActive && !isAdminSessionActive && (
          <div className="w-full border border-[#DCE2E8] rounded-md p-4 sm:p-5 bg-[#F6F7F9]">
            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5 pb-3 border-b border-[#DCE2E8]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-[#C69214]" />
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[#0F172A]">
                    HR Admin &amp; HRMPSB Selection Portal
                  </h3>
                  <p className="text-xs sm:text-sm text-[#475569] mt-0.5 font-normal">
                    Restricted Staff Verification &amp; Selection Board &bull; BFAR Central Office
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetMessages();
                  setGateStep('front_page');
                  onSelectOption('bfar_employee');
                  onNavigateToFrontPage?.();
                }}
                className="h-9 px-3 rounded-xs border border-[#DCE2E8] bg-white hover:bg-[#F6F7F9] text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer"
              >
                Front Page
              </button>
            </div>

            <form onSubmit={handleHrAdminSubmit} className="w-full space-y-3.5">
              <div>
                <label htmlFor="admin-role" className="block text-sm font-bold text-[#0F172A] mb-1">
                  Verified System Role
                </label>
                <select
                  id="admin-role"
                  name="adminRole"
                  value={adminRoleLabel}
                  onChange={(e) => setAdminRoleLabel(e.target.value)}
                  className="w-full h-10 px-3.5 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A] cursor-pointer"
                >
                  <option value="Human Resource Administrative">
                    Human Resource Administrative
                  </option>
                  <option value="HRMPSB Selection Board Member">
                    HRMPSB Selection Board Member
                  </option>
                  <option value="Recruitment & Selection Officer">
                    Recruitment &amp; Selection Officer
                  </option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="admin-emp-id" className="block text-sm font-bold text-[#0F172A] mb-1">
                    Official Agency Employee ID or Gmail *
                  </label>
                  <input
                    id="admin-emp-id"
                    name="adminEmployeeId"
                    type="text"
                    required
                    autoComplete="off"
                    value={adminEmployeeId}
                    onChange={(e) => setAdminEmployeeId(e.target.value)}
                    placeholder="Enter Employee ID or Gmail"
                    className="w-full h-10 px-3.5 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A] tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="admin-passkey" className="block text-sm font-bold text-[#0F172A] mb-1">
                    Security Passkey / Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-passkey"
                      name="adminPasskey"
                      type={showAdminPasskey ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={adminPasskey}
                      onChange={(e) => setAdminPasskey(e.target.value)}
                      placeholder="Enter secure passkey"
                      className="w-full h-10 pl-9 pr-10 text-sm border border-[#DCE2E8] rounded-xs bg-white text-[#0F172A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPasskey((prev) => !prev)}
                      aria-label={showAdminPasskey ? 'Hide passkey' : 'Show passkey'}
                      className="text-slate-500 hover:text-[#0F172A] absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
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

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting || isGoogleSigningIn}
                  className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-xs bg-[#0F3557] hover:bg-[#071A2F] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#C69214]" />
                  <span>{isSubmitting ? 'Verifying Role...' : 'Verify Role & Enter Dashboard'}</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting || isGoogleSigningIn}
                  onClick={handleAdminGoogleSignIn}
                  className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-xs bg-white hover:bg-[#F6F7F9] text-[#0F172A] border border-[#DCE2E8] text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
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
                  <span>
                    {isGoogleSigningIn
                      ? 'Signing in with Gmail...'
                      : 'Sign in with Gmail (HR Admin)'}
                  </span>
                </button>
              </div>

              <div className="p-3 rounded-xs bg-[#FBF7EC] border border-[#C69214]/60 text-xs text-[#0F172A] leading-relaxed font-normal">
                <p className="font-bold text-xs sm:text-sm text-[#071A2F] mb-0.5">
                  Statutory Notice &amp; Warning (Republic Act No. 10173 &amp; CSC ORAOHRA):
                </p>
                <p>
                  Applicant Personal Data Sheets (CS Form 212), performance ratings (IPCR), and
                  deliberation records contain protected personal and sensitive government
                  information. Any unauthorized attempt to view, alter, or extract candidate data is
                  strictly prohibited.
                </p>
              </div>
            </form>
          </div>
        )}
      </div>
    </section>
  );
};