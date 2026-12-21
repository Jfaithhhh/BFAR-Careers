import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  GoogleAuthProvider,
  EmailAuthProvider,
  linkWithCredential,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { PortalRole, PortalUserProfile } from '../types';

export const BFAR_DOMAIN = '@bfar.da.gov.ph';
export const BFAR_DOMAIN_ERROR =
  'Access restricted: Please use your official @bfar.da.gov.ph email address.';

const OTP_STORAGE_PREFIX = 'bfar_otp_session:';
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface SessionOtpRecord {
  uid: string;
  email: string;
  code: string;
  expiresAt: number;
  verified: boolean;
}

function getOtpStorageKey(email: string): string {
  return `${OTP_STORAGE_PREFIX}${email.trim().toLowerCase()}`;
}

function readSessionOtp(email: string): SessionOtpRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(getOtpStorageKey(email));
    if (!raw) return null;
    return JSON.parse(raw) as SessionOtpRecord;
  } catch {
    return null;
  }
}

function writeSessionOtp(record: SessionOtpRecord): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(getOtpStorageKey(record.email), JSON.stringify(record));
  (window as unknown as { __bfarOtpEmail?: string; __bfarOtpUid?: string }).__bfarOtpEmail =
    record.email;
  (window as unknown as { __bfarOtpEmail?: string; __bfarOtpUid?: string }).__bfarOtpUid =
    record.uid;
}

function clearSessionOtp(email: string): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(getOtpStorageKey(email));
}

function formatRoleLabel(role: PortalRole): string {
  return role === 'bfar_employee' ? '1. BFAR Employee' : '2. External Applicant';
}

async function rejectCrossRoleLogin(
  expectedRole: PortalRole,
  actualRole?: PortalRole
): Promise<never> {
  try {
    await signOut(auth);
  } catch {
    // ignore sign-out error
  }

  if (actualRole) {
    throw new Error(
      `Access denied: This account is registered under ${formatRoleLabel(
        actualRole
      )} and cannot sign in via ${formatRoleLabel(expectedRole)}.`
    );
  }

  throw new Error(
    `Access denied: No ${formatRoleLabel(
      expectedRole
    )} profile is registered for this account. Please register under your proper portal option.`
  );
}

export function assertValidSessionOtp(
  email: string,
  enteredCode: string,
  consume = false
): void {
  const cleanEmail = email.trim().toLowerCase();
  const cleanCode = enteredCode.trim();

  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('Please enter a valid 6-digit verification OTP code.');
  }

  const record = readSessionOtp(cleanEmail);
  if (!record) {
    throw new Error('No active verification code found. Please click "Send OTP" first.');
  }

  if (Date.now() > Number(record.expiresAt || 0)) {
    clearSessionOtp(cleanEmail);
    throw new Error('Verification code has expired (10-minute limit). Please resend OTP.');
  }

  if (String(record.code || '').trim() !== cleanCode) {
    throw new Error('Invalid 6-digit verification code. Please check your email and try again.');
  }

  if (consume) {
    clearSessionOtp(cleanEmail);
  } else {
    writeSessionOtp({ ...record, verified: true });
  }
}

export function isValidBfarEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(BFAR_DOMAIN);
}

export async function getPortalUserProfile(uid: string): Promise<PortalUserProfile | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return snap.data() as PortalUserProfile;
}

export async function sendExternalApplicantOtp(
  emailOrUid: string,
  fullNameOrUsernameOrEmail: string,
  optionalPasswordOrName?: string
): Promise<{
  code: string;
  devOtpCode: string;
  deliveredViaEmail: boolean;
  uid: string;
}> {
  const isFirstArgEmail = emailOrUid.includes('@');
  const cleanEmail = (isFirstArgEmail ? emailOrUid : fullNameOrUsernameOrEmail)
    .trim()
    .toLowerCase();
  const displayName = (
    isFirstArgEmail ? fullNameOrUsernameOrEmail : optionalPasswordOrName || cleanEmail.split('@')[0]
  ).trim();

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address before sending the OTP.');
  }

  const existingUid =
    !isFirstArgEmail && emailOrUid.trim()
      ? emailOrUid.trim()
      : auth.currentUser?.uid ||
        `otp_${btoa(cleanEmail).replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)}`;

  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + OTP_TTL_MS;

  writeSessionOtp({
    uid: existingUid,
    email: cleanEmail,
    code,
    expiresAt,
    verified: false,
  });

  const webhookUrl = String(import.meta.env.VITE_OTP_WEBHOOK_URL || '').trim();
  let deliveredViaEmail = false;

  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({
          email: cleanEmail,
          code,
          fullName: displayName,
        }),
      });

      if (!res.ok) {
        throw new Error(`OTP webhook returned HTTP ${res.status}.`);
      }

      const text = await res.text().catch(() => '');
      let payload: { ok?: boolean; error?: string } = { ok: true };
      if (text.trim()) {
        try {
          payload = JSON.parse(text) as { ok?: boolean; error?: string };
        } catch {
          console.error('Raw OTP webhook response:', text);
          const preview = text.replace(/\s+/g, ' ').trim().slice(0, 120);
          throw new Error(
            preview
              ? `OTP webhook returned an invalid response: ${preview}`
              : 'OTP webhook returned an invalid response.'
          );
        }
      }

      if (payload?.ok === false) {
        throw new Error(payload?.error || 'Failed to send OTP email via webhook.');
      }

      deliveredViaEmail = true;
    } catch (err: unknown) {
      throw new Error(
        err instanceof Error
          ? `Unable to send OTP email: ${err.message}`
          : 'Unable to send OTP email due to a network or webhook error.'
      );
    }
  }

  return {
    code,
    devOtpCode: code,
    deliveredViaEmail,
    uid: existingUid,
  };
}

export async function registerBfarEmployee(params: {
  email: string;
  password: string;
  fullName: string;
  division: string;
  employeeId?: string;
  currentPosition?: string;
  employmentStatus?: 'Permanent' | 'Casual' | 'Contractual' | 'Job Order / COS';
  code?: string;
  authChannel?: 'bfar_email' | 'personal_gmail';
}): Promise<PortalUserProfile> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanEmpId = (params.employeeId || '').trim().toUpperCase();
  const isOfficialBfar = isValidBfarEmail(cleanEmail);
  const isPersonalGmail = cleanEmail.endsWith('@gmail.com');

  if (!isOfficialBfar && !isPersonalGmail) {
    throw new Error(
      'Please use an official @bfar.da.gov.ph email (1st choice) or a valid @gmail.com address (2nd option).'
    );
  }

  const requiresOtp = isPersonalGmail || Boolean(params.code?.trim());
  let otpPassed = false;

  if (requiresOtp) {
    assertValidSessionOtp(cleanEmail, params.code || '', false);
    otpPassed = true;
  }

  let authUser = auth.currentUser;
  let isNewAccount = false;

  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
    authUser = cred.user;
    isNewAccount = true;
  } catch (err: unknown) {
    const firebaseErr = err as { code?: string };
    if (firebaseErr?.code === 'auth/email-already-in-use') {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({
        ...(isOfficialBfar ? { hd: 'bfar.da.gov.ph' } : {}),
        login_hint: cleanEmail,
        prompt: 'select_account',
      });
      const googleCred = await signInWithPopup(auth, provider);
      const signedEmail = (googleCred.user.email || '').trim().toLowerCase();

      if (signedEmail !== cleanEmail) {
        await signOut(auth);
        throw new Error(
          `Selected Google account (${signedEmail}) does not match ${cleanEmail}.`
        );
      }

      const existingProfile = await getPortalUserProfile(googleCred.user.uid);
      if (existingProfile && existingProfile.role !== 'bfar_employee') {
        return await rejectCrossRoleLogin('bfar_employee', existingProfile.role);
      }

      const hasPasswordProvider = googleCred.user.providerData.some(
        (p) => p.providerId === 'password'
      );

      if (!hasPasswordProvider) {
        const emailCredential = EmailAuthProvider.credential(cleanEmail, params.password);
        await linkWithCredential(googleCred.user, emailCredential);
      }

      authUser = googleCred.user;
    } else {
      throw err;
    }
  }

  if (!authUser) {
    throw new Error('Unable to complete Firebase Authentication registration.');
  }

  const existingProfile = await getPortalUserProfile(authUser.uid);
  if (existingProfile && existingProfile.role !== 'bfar_employee') {
    return await rejectCrossRoleLogin('bfar_employee', existingProfile.role);
  }

  await updateProfile(authUser, { displayName: params.fullName.trim() });

  if (isNewAccount && !otpPassed && !authUser.emailVerified) {
    try {
      await sendEmailVerification(authUser);
    } catch {
      // Non-blocking
    }
  }

  if (cleanEmpId) {
    await setDoc(
      doc(db, 'usernames', cleanEmpId.toLowerCase()),
      {
        uid: authUser.uid,
        email: cleanEmail,
        username: cleanEmpId,
        role: 'bfar_employee',
        createdAt: serverTimestamp(),
      },
      { merge: true }
    );
  }

  const profile: PortalUserProfile = {
    uid: authUser.uid,
    role: 'bfar_employee',
    email: cleanEmail,
    ...(cleanEmpId ? { employeeId: cleanEmpId } : {}),
    fullName: params.fullName.trim(),
    division: params.division.trim(),
    currentPosition: (params.currentPosition || 'BFAR Personnel').trim(),
    employmentStatus: params.employmentStatus || 'Permanent',
    emailVerified: otpPassed || isOfficialBfar || Boolean(authUser.emailVerified),
    createdAt: existingProfile?.createdAt || new Date().toISOString(),
  };

  await setDoc(doc(db, 'users', authUser.uid), profile, { merge: true });

  if (otpPassed) {
    clearSessionOtp(cleanEmail);
  }

  return profile;
}

export async function loginBfarEmployee(
  identifier: string,
  password: string
): Promise<PortalUserProfile> {
  const trimmed = identifier.trim();
  let resolvedEmail = trimmed.toLowerCase();

  if (!trimmed.includes('@')) {
    const idSnap = await getDoc(doc(db, 'usernames', resolvedEmail));
    if (!idSnap.exists()) {
      throw new Error('Employee ID not found. Please register your BFAR Employee account first.');
    }
    const idData = idSnap.data() as { email?: string; role?: PortalRole };
    if (idData.role && idData.role !== 'bfar_employee') {
      throw new Error(
        `Access denied: This ID is registered under ${formatRoleLabel(
          idData.role
        )} and cannot sign in via 1. BFAR Employee.`
      );
    }
    resolvedEmail = String(idData.email || '').trim().toLowerCase();
  }

  const cred = await signInWithEmailAndPassword(auth, resolvedEmail, password);
  const fetchedProfile = await getPortalUserProfile(cred.user.uid);

  if (!fetchedProfile) {
    return await rejectCrossRoleLogin('bfar_employee');
  }

  const verifiedProfile: PortalUserProfile = fetchedProfile;
  if (verifiedProfile.role !== 'bfar_employee') {
    return await rejectCrossRoleLogin('bfar_employee', verifiedProfile.role);
  }

  if (!verifiedProfile.emailVerified && !cred.user.emailVerified) {
    await signOut(auth);
    throw new Error(
      'Account email is not yet verified. Please complete OTP/email verification first.'
    );
  }

  return {
    ...verifiedProfile,
    uid: verifiedProfile.uid || cred.user.uid,
    email: verifiedProfile.email || resolvedEmail,
    role: 'bfar_employee',
    emailVerified: true,
  };
}

export async function signInBfarEmployeeWithGoogle(extraDetails?: {
  division?: string;
  currentPosition?: string;
  employmentStatus?: 'Permanent' | 'Casual' | 'Contractual' | 'Job Order / COS';
}): Promise<PortalUserProfile> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ hd: 'bfar.da.gov.ph', prompt: 'select_account' });

  const cred = await signInWithPopup(auth, provider);
  const email = (cred.user.email || '').trim().toLowerCase();

  if (!isValidBfarEmail(email)) {
    await signOut(auth);
    throw new Error(BFAR_DOMAIN_ERROR);
  }

  const existing = await getPortalUserProfile(cred.user.uid);
  if (existing) {
    if (existing.role !== 'bfar_employee') {
      return await rejectCrossRoleLogin('bfar_employee', existing.role);
    }
    return existing;
  }

  const profile: PortalUserProfile = {
    uid: cred.user.uid,
    role: 'bfar_employee',
    email,
    fullName: cred.user.displayName || email.split('@')[0],
    division: extraDetails?.division || 'BFAR Central Office',
    currentPosition: extraDetails?.currentPosition || 'BFAR Personnel',
    employmentStatus: extraDetails?.employmentStatus || 'Permanent',
    emailVerified: Boolean(cred.user.emailVerified),
    createdAt: new Date().toISOString(),
  };

  await setDoc(doc(db, 'users', cred.user.uid), profile);
  return profile;
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return false;
  const snap = await getDoc(doc(db, 'usernames', normalized));
  return !snap.exists();
}

export async function registerExternalApplicant(params: {
  uid?: string;
  username: string;
  email: string;
  password: string;
  code?: string;
}): Promise<{
  profile: PortalUserProfile;
  uid: string;
  email: string;
  username: string;
  code: string;
}> {
  const cleanUsername = params.username.trim();
  const normalizedUsername = cleanUsername.toLowerCase();
  const cleanEmail = params.email.trim().toLowerCase();

  if (cleanEmail.endsWith(BFAR_DOMAIN)) {
    throw new Error(
      'Official @bfar.da.gov.ph emails must register under the BFAR Employee portal.'
    );
  }

  const hasInlineCode = Boolean(params.code && params.code.trim().length > 0);
  if (hasInlineCode) {
    assertValidSessionOtp(cleanEmail, params.code!.trim(), false);
  }

  const available = await isUsernameAvailable(normalizedUsername);
  if (!available) {
    throw new Error('Username is already taken. Please choose another username.');
  }

  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
  const existingProfile = await getPortalUserProfile(cred.user.uid);
  if (existingProfile && existingProfile.role !== 'external_applicant') {
    return await rejectCrossRoleLogin('external_applicant', existingProfile.role);
  }

  await updateProfile(cred.user, { displayName: cleanUsername });

  await setDoc(doc(db, 'usernames', normalizedUsername), {
    uid: cred.user.uid,
    email: cleanEmail,
    username: cleanUsername,
    role: 'external_applicant',
    createdAt: serverTimestamp(),
  });

  const isVerifiedNow = hasInlineCode;
  const profile: PortalUserProfile = {
    uid: cred.user.uid,
    role: 'external_applicant',
    email: cleanEmail,
    username: cleanUsername,
    fullName: cleanUsername,
    emailVerified: isVerifiedNow,
    createdAt: existingProfile?.createdAt || new Date().toISOString(),
  };

  await setDoc(doc(db, 'users', cred.user.uid), profile, { merge: true });

  if (hasInlineCode) {
    clearSessionOtp(cleanEmail);
  }

  return {
    profile,
    uid: cred.user.uid,
    email: cleanEmail,
    username: cleanUsername,
    code: params.code?.trim() || '',
  };
}

export async function verifyExternalApplicantOtp(
  uid: string,
  enteredCode: string
): Promise<PortalUserProfile> {
  const userRef = doc(db, 'users', uid);
  const userSnap = await getDoc(userRef);

  if (!userSnap.exists()) {
    throw new Error('User profile not found. Please register again.');
  }

  const existingProfile = userSnap.data() as PortalUserProfile;
  if (existingProfile.role !== 'external_applicant') {
    return await rejectCrossRoleLogin('external_applicant', existingProfile.role);
  }

  assertValidSessionOtp(existingProfile.email, enteredCode, true);

  await updateDoc(userRef, { emailVerified: true });

  return {
    ...existingProfile,
    role: 'external_applicant',
    emailVerified: true,
  };
}

export async function loginExternalApplicant(
  identifier: string,
  password: string
): Promise<{
  profile: PortalUserProfile;
  requiresOtp: boolean;
}> {
  const trimmed = identifier.trim();
  let resolvedEmail = trimmed.toLowerCase();
  let resolvedUsername: string | undefined;

  if (!trimmed.includes('@')) {
    const usernameSnap = await getDoc(doc(db, 'usernames', resolvedEmail));
    if (!usernameSnap.exists()) {
      throw new Error('Username not found. Please check your username or register an account.');
    }
    const usernameData = usernameSnap.data() as {
      email?: string;
      username?: string;
      role?: PortalRole;
    };
    if (usernameData.role && usernameData.role !== 'external_applicant') {
      throw new Error(
        `Access denied: This username is registered under ${formatRoleLabel(
          usernameData.role
        )} and cannot sign in via 2. External Applicant.`
      );
    }
    resolvedEmail = String(usernameData.email || '').trim().toLowerCase();
    resolvedUsername = String(usernameData.username || trimmed).trim();
  }

  const cred = await signInWithEmailAndPassword(auth, resolvedEmail, password);
  const fetchedProfile = await getPortalUserProfile(cred.user.uid);

  if (!fetchedProfile) {
    return await rejectCrossRoleLogin('external_applicant');
  }

  const verifiedProfile: PortalUserProfile = fetchedProfile;
  if (verifiedProfile.role !== 'external_applicant') {
    return await rejectCrossRoleLogin('external_applicant', verifiedProfile.role);
  }

  const resolvedEmailFinal = verifiedProfile.email || resolvedEmail;
  const resolvedUsernameFinal =
    verifiedProfile.username || resolvedUsername || resolvedEmailFinal.split('@')[0];

  const profile: PortalUserProfile = {
    ...verifiedProfile,
    uid: verifiedProfile.uid || cred.user.uid,
    role: 'external_applicant',
    email: resolvedEmailFinal,
    username: resolvedUsernameFinal,
    fullName:
      verifiedProfile.fullName ||
      resolvedUsernameFinal ||
      cred.user.displayName ||
      resolvedEmailFinal.split('@')[0],
    emailVerified: true,
  };

  await setDoc(doc(db, 'users', cred.user.uid), profile, { merge: true });

  return { profile, requiresOtp: false };
}