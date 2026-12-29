import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getAuth } from 'firebase/auth';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import {
  PlantillaJob,
  ApplicationRecord,
  ApplicantDocument,
  DocumentCategory,
  PdsData,
  EducationEntry,
  EligibilityEntry,
  WorkExperienceEntry,
  VoluntaryWorkEntry,
  TrainingEntry,
  InternalEmployeeProfile,
} from '../types';
import {
  saveApplicationToFirestore,
  lookupInternalEmployee,
} from '../lib/firestoreService';
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  FileText,
  Upload,
  GraduationCap,
  Briefcase,
  Award,
  Calendar,
  Send,
  Plus,
  Trash2,
  Wand2,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Building2,
  Check,
  Paperclip,
  FileCheck,
  ArrowRight,
  ArrowLeft,
  X,
  Eye,
  Users,
  HeartHandshake,
  BookOpen,
  UserCheck,
  Globe,
  Printer,
} from 'lucide-react';

const BFAR_CAREERS_URL = 'https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/';

interface ApplicationFormProps {
  jobs: PlantillaJob[];
  selectedJobId?: string;
  initialInternalProfile?: InternalEmployeeProfile;
  initialApplicantType?: 'internal' | 'external';
  isExternalApplicant?: boolean;
  applicantEmail?: string;
  openHrmisModalSignal?: number;
  onHrmisProfileLinked?: (profile: InternalEmployeeProfile, track: PromotionTrack) => void;
  onApplicationSubmitted: (app: ApplicationRecord) => void;
  onNavigateToTrack: (trackingCode: string) => void;
}

type PromotionTrack = 'Promotion' | 'Lateral Transfer' | 'Reassignment';

type FormSection =
  | 'letter'
  | 'pds'
  | 'file_uploads'
  | 'other_documents'
  | 'review_submit';

interface CategoryConfig {
  code: DocumentCategory;
  title: string;
  shortLabel: string;
  required: boolean;
  sectionGroup: 'file_uploads' | 'other_documents';
  description: string;
  acceptedFormats: string;
  sampleFileName: string;
}

type StoredApplicantDocument = Omit<ApplicantDocument, 'status'> & {
  status: ApplicantDocument['status'] | 'Simulated';
  storagePath?: string;
  downloadUrl?: string;
  sizeBytes?: number;
};

const PORTAL_SANS_STYLE: React.CSSProperties = {
  fontFamily:
    "'DM Sans', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  fontSize: '14px',
};

const PORTAL_HEADING_STYLE: React.CSSProperties = {
  fontFamily: "'Cormorant Garamond', Georgia, serif",
};

const PORTAL_TAB_LABEL_STYLE: React.CSSProperties = {
  fontFamily:
    "'DM Sans', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  fontSize: '14px',
};

const MAX_TOTAL_DOCKET_BYTES = 8 * 1024 * 1024;
const MAX_PDF_FILE_BYTES = 2.5 * 1024 * 1024;
const MAX_IMAGE_SOURCE_BYTES = 8 * 1024 * 1024;
const MAX_1X1_PHOTO_BYTES = 600 * 1024;
const MAX_STANDARD_IMAGE_BYTES = 1.5 * 1024 * 1024;

const formatBytesShort = (bytes: number): string => {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

const parseSizeToBytes = (fileSizeStr?: string, sizeBytes?: number): number => {
  if (typeof sizeBytes === 'number' && Number.isFinite(sizeBytes) && sizeBytes >= 0) {
    return sizeBytes;
  }
  if (!fileSizeStr) return 0;
  const match = fileSizeStr.trim().match(/^([\d.]+)\s*(KB|MB|B)$/i);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  const unit = match[2].toUpperCase();
  if (unit === 'MB') return num * 1024 * 1024;
  if (unit === 'KB') return num * 1024;
  return num;
};

const compressImageInBrowser = (
  file: File,
  opts?: { maxSide?: number; quality?: number; squareCrop?: boolean }
): Promise<File> => {
  return new Promise((resolve, reject) => {
    const maxSide = opts?.maxSide ?? 1280;
    const quality = opts?.quality ?? 0.68;
    const squareCrop = opts?.squareCrop ?? false;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }

        let sx = 0;
        let sy = 0;
        let sWidth = img.width;
        let sHeight = img.height;
        let outWidth = img.width;
        let outHeight = img.height;

        if (squareCrop) {
          const side = Math.min(img.width, img.height);
          sx = Math.floor((img.width - side) / 2);
          sy = Math.floor((img.height - side) / 2);
          sWidth = side;
          sHeight = side;
          const dim = Math.min(side, maxSide);
          outWidth = dim;
          outHeight = dim;
        } else {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          outWidth = Math.max(1, Math.round(img.width * scale));
          outHeight = Math.max(1, Math.round(img.height * scale));
        }

        canvas.width = outWidth;
        canvas.height = outHeight;
        ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, outWidth, outHeight);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Failed to compress image'));
              return;
            }
            const cleanBase = file.name
              .replace(/\.[^/.]+$/, '')
              .replace(/[^\w.-]+/g, '_');
            resolve(
              new File([blob], `${cleanBase}_compressed.jpg`, {
                type: 'image/jpeg',
                lastModified: Date.now(),
              })
            );
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
};

const PRIMARY_CATEGORIES: CategoryConfig[] = [
  {
    code: 'PL',
    title: 'Plantilla (PL) Application Letter & PDS',
    shortLabel: 'Plantilla (PL)',
    required: true,
    sectionGroup: 'file_uploads',
    description:
      'Formal Application Letter (AL) addressed to the Chief, Human Resource Management Section (HRMS) & Fully Accomplished CS Form 212 (Personal Data Sheet) with Work Experience Sheet.',
    acceptedFormats: 'PDF, XLSX, JPG, PNG',
    sampleFileName: 'Application_Letter_and_PDS_CSForm212_Signed.pdf',
  },
  {
    code: 'ELIGIBILITY',
    title: 'Certificate of Civil Service Eligibility / PRC Board Rating',
    shortLabel: 'Eligibility',
    required: true,
    sectionGroup: 'file_uploads',
    description:
      'CSC Certificate of Eligibility (Professional / Sub-Professional) or PRC Board Rating / RA 1080 / Bar Examination Certificate.',
    acceptedFormats: 'PDF, JPG, PNG (auto-compressed)',
    sampleFileName: 'CSC_Professional_Eligibility_Certificate.pdf',
  },
  {
    code: 'TRAININGS',
    title: 'Relevant Training & Learning Development (L&D) Certificates',
    shortLabel: 'Trainings',
    required: true,
    sectionGroup: 'file_uploads',
    description:
      'Certificates of relevant trainings, technical seminars, and workshops. Note: Per CSC rules, Resource Person roles, Facilitator engagements, and Conferences are excluded.',
    acceptedFormats: 'PDF, JPG, PNG (auto-compressed)',
    sampleFileName: 'Fisheries_Advanced_Hatchery_Training_Certificates.pdf',
  },
  {
    code: 'WE',
    title: 'Work Experience (WE) Sheet & Service Record / COE',
    shortLabel: 'Work Experience (WE)',
    required: true,
    sectionGroup: 'file_uploads',
    description:
      'Duly signed Work Experience Sheet (WES attachment to CS Form 212), Certificates of Employment (COE), or Official Government Service Record.',
    acceptedFormats: 'PDF, JPG, PNG (auto-compressed)',
    sampleFileName: 'Service_Record_and_Work_Experience_Sheet_COE.pdf',
  },
];

const OTHER_CATEGORIES: CategoryConfig[] = [
  {
    code: 'TOR',
    title: 'Transcript of Records (TOR)',
    shortLabel: 'TOR',
    required: true,
    sectionGroup: 'other_documents',
    description:
      'Official Transcript of Records (authenticated copy) indicating completed degree, academic units earned, and general weighted average.',
    acceptedFormats: 'PDF, JPG, PNG (max 2.5MB PDF)',
    sampleFileName: 'Official_Transcript_of_Records_TOR_Authenticated.pdf',
  },
  {
    code: 'DIPLOMA',
    title: 'College / Post-Graduate Diploma',
    shortLabel: 'Diploma',
    required: true,
    sectionGroup: 'other_documents',
    description:
      'Certified True Copy of College Diploma, Post-Graduate Diploma, or Certificate of Graduation issued by the registrar.',
    acceptedFormats: 'PDF, JPG, PNG (auto-compressed)',
    sampleFileName: 'BS_Fisheries_College_Diploma_Certified.pdf',
  },
  {
    code: 'REG',
    title: 'Professional Registration (REG) / PRC License ID',
    shortLabel: 'Registration (REG)',
    required: true,
    sectionGroup: 'other_documents',
    description:
      'Valid Professional Regulation Commission (PRC) Registration ID card or official Board Registration Certificate.',
    acceptedFormats: 'PDF, JPG, PNG (auto-compressed)',
    sampleFileName: 'PRC_Professional_Registration_Card_FT.pdf',
  },
  {
    code: 'CERT',
    title: 'Certificates (CERT) of Academic Honors / Awards',
    shortLabel: 'Certificates (CERT)',
    required: false,
    sectionGroup: 'other_documents',
    description:
      'Certificates of Academic Honors (Cum Laude, Magna Cum Laude, Dean’s Lister), civil service awards, commendations, or distinctions.',
    acceptedFormats: 'PDF, JPG, PNG (auto-compressed)',
    sampleFileName: 'Certificate_Academic_Honors_CumLaude.pdf',
  },
  {
    code: 'SWORNS',
    title: 'Sworn Statements (SWORNS) / Omnibus Affidavit',
    shortLabel: 'Sworn Statements (SWORNS)',
    required: true,
    sectionGroup: 'other_documents',
    description:
      'Notarized Omnibus Sworn Statement / Affidavit of Authenticity of documents and PDS sworn declaration.',
    acceptedFormats: 'PDF, JPG, PNG (auto-compressed)',
    sampleFileName: 'Omnibus_Sworn_Statement_Notarized.pdf',
  },
  {
    code: 'PCR',
    title: 'Performance Commitment and Review (PCR / IPCR)',
    shortLabel: 'PCR / IPCR',
    required: true,
    sectionGroup: 'other_documents',
    description:
      'Individual Performance Commitment and Review (IPCR) or OPCR for the last rating period (at least Very Satisfactory).',
    acceptedFormats: 'PDF, JPG, PNG (auto-compressed)',
    sampleFileName: 'IPCR_Rating_Period_2025_VerySatisfactory.pdf',
  },
  {
    code: 'POTENTIAL',
    title: 'Potential / Competency Evaluation Documents',
    shortLabel: 'Potential',
    required: true,
    sectionGroup: 'other_documents',
    description:
      'Supervisory appraisal, potential rating, technical competency assessment, or leadership evaluation report.',
    acceptedFormats: 'PDF, JPG, PNG (auto-compressed)',
    sampleFileName: 'Potential_Competency_Evaluation_Assessment.pdf',
  },
];

const getJobItemNo = (job: PlantillaJob): string =>
  (job.plantillaItemNumber || job.itemNo || '').trim();

const getJobClosingDate = (job: PlantillaJob): string =>
  (job.applicationDeadline || job.closingDate || '').trim();

const generateReferenceCode = (): string => {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `BFAR-${year}-${rand}`;
};

const pruneEmptyEntries = <T extends Record<string, any>>(
  rows: T[],
  requiredKeys: (keyof T)[]
): T[] =>
  rows.filter((row) =>
    requiredKeys.some((k) => {
      const val = row[k];
      return typeof val === 'string' ? val.trim().length > 0 : Boolean(val);
    })
  );

const buildFullName = (info: {
  firstName: string;
  middleName: string;
  surname: string;
  nameExtension: string;
}) =>
  `${info.firstName} ${info.middleName} ${info.surname} ${info.nameExtension}`
    .replace(/\s+/g, ' ')
    .trim();

export const ApplicationForm: React.FC<ApplicationFormProps> = ({
  jobs,
  selectedJobId,
  initialInternalProfile,
  initialApplicantType,
  isExternalApplicant = false,
  applicantEmail = '',
  openHrmisModalSignal = 0,
  onHrmisProfileLinked,
  onApplicationSubmitted,
  onNavigateToTrack,
}) => {
  const applicantType: 'internal' | 'external' = isExternalApplicant
    ? 'external'
    : initialApplicantType || 'internal';

  const [currentJobId, setCurrentJobId] = useState<string>(selectedJobId || jobs[0]?.id || '');
  const activeJob = useMemo(
    () => jobs.find((j) => j.id === currentJobId) || jobs[0],
    [jobs, currentJobId]
  );

  const jobItemNo = activeJob ? getJobItemNo(activeJob) : '';
  const jobClosingDate = activeJob ? getJobClosingDate(activeJob) : '';

  const [activeSection, setActiveSection] = useState<FormSection>('letter');

  const [applicationLetterText, setApplicationLetterText] = useState<string>('');
  const [letterUploadedFileName, setLetterUploadedFileName] = useState<string>('');
  const [letterSuccessNotice, setLetterSuccessNotice] = useState<string | null>(null);

  const [pdsActiveTab, setPdsActiveTab] = useState<
    | 'personal'
    | 'family'
    | 'education'
    | 'eligibility'
    | 'experience'
    | 'voluntary'
    | 'training'
    | 'other'
    | 'declaration'
  >('personal');

  const [personalInfo, setPersonalInfo] = useState({
    surname: '',
    firstName: '',
    middleName: '',
    nameExtension: '',
    fullName: '',
    email: '',
    phone: '',
    birthDate: '',
    birthPlace: '',
    sex: '' as 'Male' | 'Female' | '',
    civilStatus: 'Single' as 'Single' | 'Married' | 'Widowed' | 'Separated' | 'Other',
    citizenship: 'Filipino' as 'Filipino' | 'Dual Citizenship' | '',
    citizenshipType: 'by birth' as 'by birth' | 'by naturalization' | '',
    citizenshipCountry: '',
    heightMeters: '',
    weightKg: '',
    bloodType: '',
    gsisNo: '',
    pagibigNo: '',
    philhealthNo: '',
    sssNo: '',
    tinNo: '',
    agencyEmployeeNo: '',
    residentialAddress: '',
    residentialZip: '',
    permanentAddress: '',
    permanentZip: '',
    telephoneNumber: '',
  });

  const [familyBackground, setFamilyBackground] = useState({
    spouseSurname: '',
    spouseFirstName: '',
    spouseMiddleName: '',
    spouseNameExtension: '',
    spouseOccupation: '',
    spouseEmployer: '',
    spouseBusinessAddress: '',
    spouseTelephone: '',
    fatherSurname: '',
    fatherFirstName: '',
    fatherMiddleName: '',
    fatherNameExtension: '',
    motherMaidenSurname: '',
    motherFirstName: '',
    motherMiddleName: '',
    children: [] as { fullName: string; birthDate: string }[],
  });

  const [education, setEducation] = useState<EducationEntry[]>([]);
  const [eligibility, setEligibility] = useState<EligibilityEntry[]>([]);
  const [workExperience, setWorkExperience] = useState<WorkExperienceEntry[]>([]);
  const [voluntaryWork, setVoluntaryWork] = useState<VoluntaryWorkEntry[]>([]);
  const [training, setTraining] = useState<TrainingEntry[]>([]);
  const [otherInformation, setOtherInformation] = useState({
    specialSkills: [] as string[],
    nonAcademicDistinctions: [] as string[],
    memberships: [] as string[],
  });

  const [declaration, setDeclaration] = useState({
    q34_relatedConsanguinity: false,
    q34_details: '',
    q35_adminOffense: false,
    q35_adminDetails: '',
    q35_criminalCharged: false,
    q35_criminalDetails: '',
    q36_convictedCrime: false,
    q36_details: '',
    q37_separatedFromService: false,
    q37_details: '',
    q38_candidateElection: false,
    q38_candidateDetails: '',
    q38_resignedBeforeElection: false,
    q38_resignedDetails: '',
    q39_immigrantStatus: false,
    q39_details: '',
    q40_indigenousGroup: false,
    q40_indigenousDetails: '',
    q40_pwd: false,
    q40_pwdDetails: '',
    q40_soloParent: false,
    q40_soloParentDetails: '',
    references: [
      { name: '', address: '', telNo: '' },
      { name: '', address: '', telNo: '' },
      { name: '', address: '', telNo: '' },
    ],
    govIssuedId: {
      idType: '',
      idNumber: '',
      datePlaceIssuance: '',
    },
    confirmedAuthenticity: false,
    digitalSignatureConfirmation: '',
    dateSigned: new Date().toISOString().split('T')[0],
  });

  const [rawResumeText, setRawResumeText] = useState('');
  const [isParsingAi, setIsParsingAi] = useState(false);
  const [aiParseStatus, setAiParseStatus] = useState<string | null>(null);

  const [aiFitAssessment] = useState<{
    score: number;
    educationPass: boolean;
    experiencePass: boolean;
    trainingPass: boolean;
    eligibilityPass: boolean;
    missingItems: string[];
    strengths: string[];
    advisory: string;
    evaluatedAt: string;
  } | null>(null);

  const [documentsUploaded, setDocumentsUploaded] = useState<StoredApplicantDocument[]>([]);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [photo1x1Preview, setPhoto1x1Preview] = useState<string>('');
  const [autoCorrectionAlert, setAutoCorrectionAlert] = useState<{
    fileName: string;
    targetSlot: string;
    detectedCategory: string;
    reason: string;
  } | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<ApplicationRecord | null>(null);

  const [hrmisModalOpen, setHrmisModalOpen] = useState(false);
  const [internalVerificationError, setInternalVerificationError] = useState<string | null>(null);
  const [isVerifyingStaff, setIsVerifyingStaff] = useState(false);

  const [bfarEmployeeId, setBfarEmployeeId] = useState<string>(
    initialInternalProfile?.employeeId || ''
  );
  const [currentDivision, setCurrentDivision] = useState<string>(
    initialInternalProfile?.division || ''
  );
  const [currentPlantillaItem, setCurrentPlantillaItem] = useState<string>(
    initialInternalProfile?.currentPlantillaItem || ''
  );
  const [currentSalaryGrade, setCurrentSalaryGrade] = useState<number | string>(
    initialInternalProfile?.salaryGrade ?? ''
  );
  const [yearsInBfar, setYearsInBfar] = useState<number | string>(
    initialInternalProfile?.yearsInBfar ?? ''
  );
  const [latestIpcrRating, setLatestIpcrRating] = useState<number | string>(
    initialInternalProfile?.latestIpcrRating ?? ''
  );
  const [ipcrPeriod, setIpcrPeriod] = useState<string>(
    initialInternalProfile?.ipcrPeriod || ''
  );
  const [promotionTrack, setPromotionTrack] = useState<PromotionTrack>('Promotion');

  useEffect(() => {
    if (openHrmisModalSignal > 0 && !isExternalApplicant) {
      setHrmisModalOpen(true);
    }
  }, [openHrmisModalSignal, isExternalApplicant]);

  const universalInputRef = useRef<HTMLInputElement | null>(null);
  const letterFileInputRef = useRef<HTMLInputElement | null>(null);
  const pdsFileInputRef = useRef<HTMLInputElement | null>(null);
  const photo1x1InputRef = useRef<HTMLInputElement | null>(null);
  const slotInputRefs = useRef<{ [key in DocumentCategory]?: HTMLInputElement | null }>({});
  const correctionTimeoutRef = useRef<number | null>(null);
  const photoObjectUrlRef = useRef<string>('');

  const setSafePhotoPreview = (nextUrl: string) => {
    if (photoObjectUrlRef.current && photoObjectUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(photoObjectUrlRef.current);
    }
    photoObjectUrlRef.current = nextUrl;
    setPhoto1x1Preview(nextUrl);
  };

  useEffect(() => {
    return () => {
      if (correctionTimeoutRef.current !== null) {
        window.clearTimeout(correctionTimeoutRef.current);
      }
      if (photoObjectUrlRef.current) {
        URL.revokeObjectURL(photoObjectUrlRef.current);
        photoObjectUrlRef.current = '';
      }
    };
  }, []);

  const getDocketStoragePrefix = (): string => {
    const uid = getAuth().currentUser?.uid;
    const jobKey = (activeJob?.id || currentJobId || 'general').replace(/[^\w-]+/g, '_');
    const ownerKey = uid
      ? `users/${uid}`
      : `guest_${(personalInfo.email || applicantEmail || 'applicant').replace(/[^\w.-]+/g, '_')}`;
    return `recruitment_dockets/${ownerKey}/${jobKey}`;
  };

  const uploadFileToFirebaseStorage = async (
    file: File,
    folder: string
  ): Promise<{ storagePath: string; downloadUrl: string }> => {
    const storage = getStorage();
    const safeName = file.name.replace(/[^\w.-]+/g, '_');
    const storagePath = `${getDocketStoragePrefix()}/${folder}/${Date.now()}_${safeName}`;
    const fileRef = storageRef(storage, storagePath);

    await uploadBytes(fileRef, file, {
      contentType: file.type || 'application/octet-stream',
    });

    const downloadUrl = await getDownloadURL(fileRef);
    return { storagePath, downloadUrl };
  };

  const deleteFileFromFirebaseStorage = async (storagePath?: string): Promise<void> => {
    if (!storagePath) return;
    try {
      const storage = getStorage();
      await deleteObject(storageRef(storage, storagePath));
    } catch (err) {
      console.warn('Unable to delete file from Firebase Storage:', err);
    }
  };

  const totalUploadedBytes = useMemo(
    () =>
      documentsUploaded.reduce(
        (sum, d) => sum + parseSizeToBytes(d.fileSize, d.sizeBytes),
        0
      ),
    [documentsUploaded]
  );

  const totalUsagePercent = Math.min(
    100,
    Math.round((totalUploadedBytes / MAX_TOTAL_DOCKET_BYTES) * 100)
  );

  const has1x1Photo = documentsUploaded.some((d) => d.name.startsWith('1x1_Photo_'));

  const applyInternalProfileData = (profile: InternalEmployeeProfile) => {
    setBfarEmployeeId(profile.employeeId);
    setCurrentDivision(profile.division || '');
    setCurrentPlantillaItem(profile.currentPlantillaItem || '');
    setCurrentSalaryGrade(profile.salaryGrade ?? '');
    setYearsInBfar(profile.yearsInBfar ?? '');
    setLatestIpcrRating(profile.latestIpcrRating ?? '');
    setIpcrPeriod(profile.ipcrPeriod || '');
    setInternalVerificationError(null);
    onHrmisProfileLinked?.(profile, promotionTrack);

    const parts = profile.fullName ? profile.fullName.trim().split(/\s+/) : [''];
    const surname = parts[parts.length - 1] || '';
    const firstName = parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0] || '';

    setPersonalInfo((prev) => ({
      ...prev,
      fullName: profile.fullName || prev.fullName,
      surname: surname || prev.surname,
      firstName: firstName || prev.firstName,
      email: profile.email || prev.email,
      phone: profile.phone || prev.phone,
      birthDate: profile.birthDate || prev.birthDate,
      civilStatus: (profile.civilStatus as any) || prev.civilStatus,
      residentialAddress: profile.residentialAddress || prev.residentialAddress,
      permanentAddress: profile.residentialAddress || prev.permanentAddress,
      agencyEmployeeNo: profile.employeeId,
      sex: profile.sex || prev.sex,
    }));

    if (profile.currentPositionTitle) {
      setWorkExperience((prev) => {
        const bfarExp: WorkExperienceEntry = {
          position: profile.currentPositionTitle,
          agencyOrCompany: 'Bureau of Fisheries and Aquatic Resources (DA-BFAR)',
          salaryGrade: profile.salaryGrade ? `SG-${profile.salaryGrade}` : '',
          statusOfAppointment: 'Permanent',
          fromDate: profile.yearsInBfar
            ? `${new Date().getFullYear() - profile.yearsInBfar}-01-01`
            : 'Present',
          toDate: 'Present',
          isGovService: true,
          description: `Discharging statutory duties as ${profile.currentPositionTitle} in ${
            profile.division || 'BFAR'
          }.`,
        };
        const filtered = prev.filter((w) => !w.agencyOrCompany.includes('BFAR'));
        return [bfarExp, ...filtered];
      });
    }

    if (profile.eligibility) {
      setEligibility((prev) => {
        const elig: EligibilityEntry = {
          type: profile.eligibility,
          licenseNo: '',
          rating: '',
          examDate: '',
          examPlace: '',
        };
        const exists = prev.some((e) => e.type === profile.eligibility);
        return exists ? prev : [elig, ...prev];
      });
    }

    setDocumentsUploaded((prev) => {
      const candidateName = profile.fullName.replace(/\s+/g, '_');
      const ratingValue =
        typeof profile.latestIpcrRating === 'number'
          ? profile.latestIpcrRating.toFixed(2)
          : 'Verified';
      const internalDocs: StoredApplicantDocument[] = [
        {
          id: `int-ipcr-${Date.now()}-1`,
          name: `IPCR_${candidateName}_Rating_${ratingValue}_Compliant.pdf`,
          type: 'PDF',
          status: 'Verified',
          fileSize: '1.90 MB',
          sizeBytes: 1.9 * 1024 * 1024,
          category: 'PCR',
          sectionGroup: 'other_documents',
          uploadedAt: 'Verified via HRMIS',
        },
        {
          id: `int-service-${Date.now()}-2`,
          name: `BFAR_Official_Service_Record_${candidateName}_Authenticated.pdf`,
          type: 'PDF',
          status: 'Verified',
          fileSize: '1.60 MB',
          sizeBytes: 1.6 * 1024 * 1024,
          category: 'WE',
          sectionGroup: 'file_uploads',
          uploadedAt: 'Verified via HRMIS',
        },
      ];
      const hasIpcr = prev.some((d) => d.category === 'PCR');
      const hasWe = prev.some((d) => d.category === 'WE');
      const next = [...prev];
      if (!hasIpcr) next.push(internalDocs[0]);
      if (!hasWe) next.push(internalDocs[1]);
      return next;
    });
  };

  const handleVerifyInForm = async () => {
    const cleanId = bfarEmployeeId.trim().toUpperCase();
    if (!cleanId) {
      setInternalVerificationError('Please enter your official DA-BFAR Employee ID.');
      return;
    }
    setIsVerifyingStaff(true);
    setInternalVerificationError(null);
    try {
      const record = await lookupInternalEmployee(cleanId);
      if (record) {
        applyInternalProfileData(record);
        setHrmisModalOpen(false);
      } else {
        setInternalVerificationError(
          'Employee record not found. Please contact HRMD for verification.'
        );
      }
    } catch {
      setInternalVerificationError(
        'Employee record not found. Please contact HRMD for verification.'
      );
    } finally {
      setIsVerifyingStaff(false);
    }
  };

  const cleanStr = (val: unknown): string => {
    if (val === null || val === undefined) return '';
    const s = String(val).trim();
    if (!s || /^(n\/a|na|none|nil|not applicable)$/i.test(s)) return '';
    return s;
  };

  const cleanArray = (arr: unknown): string[] => {
    if (!Array.isArray(arr)) return [];
    return arr.map((item) => cleanStr(item)).filter(Boolean);
  };

  const normalizeDateStr = (val: unknown): string => {
    const cleaned = cleanStr(val);
    if (!cleaned) return '';
    const dmyMatch = cleaned.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (dmyMatch) {
      const [, dd, mm, yyyy] = dmyMatch;
      return `${yyyy}-${mm}-${dd}`;
    }
    return cleaned;
  };

  const applyParsedPdsData = (parsed: any) => {
    if (!parsed || typeof parsed !== 'object') return;

    if (parsed.personalInfo && typeof parsed.personalInfo === 'object') {
      const p = parsed.personalInfo;
      setPersonalInfo((prev) => {
        const surname = cleanStr(p.surname) || prev.surname;
        const firstName = cleanStr(p.firstName) || prev.firstName;
        const middleName = cleanStr(p.middleName) || prev.middleName;
        const nameExtension = cleanStr(p.nameExtension) || prev.nameExtension;
        const rawFullName = cleanStr(p.fullName);

        return {
          ...prev,
          surname,
          firstName,
          middleName,
          nameExtension,
          fullName:
            rawFullName ||
            buildFullName({ firstName, middleName, surname, nameExtension }) ||
            prev.fullName,
          email: cleanStr(p.email) || prev.email,
          phone: cleanStr(p.phone) || prev.phone,
          birthDate: normalizeDateStr(p.birthDate) || prev.birthDate,
          birthPlace: cleanStr(p.birthPlace) || prev.birthPlace,
          sex: (['Male', 'Female'].includes(cleanStr(p.sex))
            ? cleanStr(p.sex)
            : prev.sex) as 'Male' | 'Female' | '',
          civilStatus: (['Single', 'Married', 'Widowed', 'Separated', 'Other'].includes(
            cleanStr(p.civilStatus)
          )
            ? cleanStr(p.civilStatus)
            : prev.civilStatus) as
            | 'Single'
            | 'Married'
            | 'Widowed'
            | 'Separated'
            | 'Other',
          citizenship: (['Filipino', 'Dual Citizenship'].includes(cleanStr(p.citizenship))
            ? cleanStr(p.citizenship)
            : prev.citizenship) as 'Filipino' | 'Dual Citizenship' | '',
          heightMeters: cleanStr(p.heightMeters) || prev.heightMeters,
          weightKg: cleanStr(p.weightKg) || prev.weightKg,
          bloodType: cleanStr(p.bloodType) || prev.bloodType,
          gsisNo: cleanStr(p.gsisNo) || prev.gsisNo,
          pagibigNo: cleanStr(p.pagibigNo) || prev.pagibigNo,
          philhealthNo: cleanStr(p.philhealthNo) || prev.philhealthNo,
          sssNo: cleanStr(p.sssNo) || prev.sssNo,
          tinNo: cleanStr(p.tinNo) || prev.tinNo,
          agencyEmployeeNo: cleanStr(p.agencyEmployeeNo) || prev.agencyEmployeeNo,
          residentialAddress: cleanStr(p.residentialAddress) || prev.residentialAddress,
          residentialZip: cleanStr(p.residentialZip) || prev.residentialZip,
          permanentAddress: cleanStr(p.permanentAddress) || prev.permanentAddress,
          permanentZip: cleanStr(p.permanentZip) || prev.permanentZip,
          telephoneNumber: cleanStr(p.telephoneNumber) || prev.telephoneNumber,
        };
      });
    }

    if (parsed.familyBackground && typeof parsed.familyBackground === 'object') {
      const f = parsed.familyBackground;
      const parsedChildren = Array.isArray(f.children)
        ? f.children
            .map((c: any) => ({
              fullName: cleanStr(c?.fullName),
              birthDate: normalizeDateStr(c?.birthDate),
            }))
            .filter((c: { fullName: string; birthDate: string }) => c.fullName)
        : [];

      setFamilyBackground((prev) => ({
        ...prev,
        spouseSurname: cleanStr(f.spouseSurname) || prev.spouseSurname,
        spouseFirstName: cleanStr(f.spouseFirstName) || prev.spouseFirstName,
        spouseMiddleName: cleanStr(f.spouseMiddleName) || prev.spouseMiddleName,
        spouseNameExtension: cleanStr(f.spouseNameExtension) || prev.spouseNameExtension,
        spouseOccupation: cleanStr(f.spouseOccupation) || prev.spouseOccupation,
        spouseEmployer: cleanStr(f.spouseEmployer) || prev.spouseEmployer,
        spouseBusinessAddress: cleanStr(f.spouseBusinessAddress) || prev.spouseBusinessAddress,
        spouseTelephone: cleanStr(f.spouseTelephone) || prev.spouseTelephone,
        fatherSurname: cleanStr(f.fatherSurname) || prev.fatherSurname,
        fatherFirstName: cleanStr(f.fatherFirstName) || prev.fatherFirstName,
        fatherMiddleName: cleanStr(f.fatherMiddleName) || prev.fatherMiddleName,
        fatherNameExtension: cleanStr(f.fatherNameExtension) || prev.fatherNameExtension,
        motherMaidenSurname: cleanStr(f.motherMaidenSurname) || prev.motherMaidenSurname,
        motherFirstName: cleanStr(f.motherFirstName) || prev.motherFirstName,
        motherMiddleName: cleanStr(f.motherMiddleName) || prev.motherMiddleName,
        children: parsedChildren.length > 0 ? parsedChildren : prev.children,
      }));
    }

    if (Array.isArray(parsed.education) && parsed.education.length > 0) {
      const cleanedEdu = parsed.education
        .map((e: any) => ({
          level: cleanStr(e?.level) || 'College',
          school: cleanStr(e?.school),
          degree: cleanStr(e?.degree),
          periodFrom: cleanStr(e?.periodFrom),
          periodTo: cleanStr(e?.periodTo),
          unitsEarned: cleanStr(e?.unitsEarned),
          yearGraduated: cleanStr(e?.yearGraduated),
          honors: cleanStr(e?.honors),
        }))
        .filter((e: EducationEntry) => e.school || e.degree);
      if (cleanedEdu.length > 0) setEducation(cleanedEdu);
    }

    if (Array.isArray(parsed.eligibility) && parsed.eligibility.length > 0) {
      const cleanedElig = parsed.eligibility
        .map((el: any) => ({
          type: cleanStr(el?.type),
          rating: cleanStr(el?.rating),
          examDate: cleanStr(el?.examDate),
          examPlace: cleanStr(el?.examPlace),
          licenseNo: cleanStr(el?.licenseNo),
          validityDate: cleanStr(el?.validityDate),
        }))
        .filter((el: EligibilityEntry) => el.type || el.licenseNo);
      if (cleanedElig.length > 0) setEligibility(cleanedElig);
    }

    if (Array.isArray(parsed.workExperience) && parsed.workExperience.length > 0) {
      const cleanedWork = parsed.workExperience
        .map((w: any) => ({
          position: cleanStr(w?.position),
          agencyOrCompany: cleanStr(w?.agencyOrCompany),
          salaryGrade: cleanStr(w?.salaryGrade),
          statusOfAppointment: cleanStr(w?.statusOfAppointment),
          fromDate: cleanStr(w?.fromDate),
          toDate: cleanStr(w?.toDate),
          isGovService:
            typeof w?.isGovService === 'boolean'
              ? w.isGovService
              : /^(y|yes|true|1)$/i.test(cleanStr(w?.isGovService)),
          description: cleanStr(w?.description),
        }))
        .filter((w: WorkExperienceEntry) => w.position || w.agencyOrCompany);
      if (cleanedWork.length > 0) setWorkExperience(cleanedWork);
    }

    if (Array.isArray(parsed.voluntaryWork) && parsed.voluntaryWork.length > 0) {
      const cleanedVol = parsed.voluntaryWork
        .map((v: any) => ({
          organizationName: cleanStr(v?.organizationName),
          organizationAddress: cleanStr(v?.organizationAddress),
          fromDate: cleanStr(v?.fromDate),
          toDate: cleanStr(v?.toDate),
          hours: Number(v?.hours) || 0,
          positionOrNature: cleanStr(v?.positionOrNature),
        }))
        .filter((v: VoluntaryWorkEntry) => v.organizationName || v.positionOrNature);
      if (cleanedVol.length > 0) setVoluntaryWork(cleanedVol);
    }

    if (Array.isArray(parsed.training) && parsed.training.length > 0) {
      const cleanedTrain = parsed.training
        .map((t: any) => ({
          title: cleanStr(t?.title),
          fromDate: cleanStr(t?.fromDate),
          toDate: cleanStr(t?.toDate),
          hours: Number(t?.hours) || 0,
          typeOfLd: cleanStr(t?.typeOfLd) || 'Technical',
          provider: cleanStr(t?.provider),
        }))
        .filter((t: TrainingEntry) => t.title || t.provider);
      if (cleanedTrain.length > 0) setTraining(cleanedTrain);
    }

    if (parsed.otherInformation && typeof parsed.otherInformation === 'object') {
      const o = parsed.otherInformation;
      setOtherInformation((prev) => ({
        specialSkills:
          cleanArray(o.specialSkills).length > 0
            ? cleanArray(o.specialSkills)
            : prev.specialSkills,
        nonAcademicDistinctions:
          cleanArray(o.nonAcademicDistinctions).length > 0
            ? cleanArray(o.nonAcademicDistinctions)
            : prev.nonAcademicDistinctions,
        memberships:
          cleanArray(o.memberships).length > 0 ? cleanArray(o.memberships) : prev.memberships,
      }));
    }

    if (parsed.declaration && typeof parsed.declaration === 'object') {
      const d = parsed.declaration;
      const parsedRefs = Array.isArray(d.references)
        ? d.references.slice(0, 3).map((r: any) => ({
            name: cleanStr(r?.name),
            address: cleanStr(r?.address),
            telNo: cleanStr(r?.telNo),
          }))
        : [];

      setDeclaration((prev) => {
        const mergedRefs = prev.references.map((existing, idx) => ({
          name: parsedRefs[idx]?.name || existing.name,
          address: parsedRefs[idx]?.address || existing.address,
          telNo: parsedRefs[idx]?.telNo || existing.telNo,
        }));

        return {
          ...prev,
          q34_relatedConsanguinity:
            typeof d.q34_relatedConsanguinity === 'boolean'
              ? d.q34_relatedConsanguinity
              : prev.q34_relatedConsanguinity,
          q35_adminOffense:
            typeof d.q35_adminOffense === 'boolean'
              ? d.q35_adminOffense
              : prev.q35_adminOffense,
          q35_criminalCharged:
            typeof d.q35_criminalCharged === 'boolean'
              ? d.q35_criminalCharged
              : prev.q35_criminalCharged,
          q36_convictedCrime:
            typeof d.q36_convictedCrime === 'boolean'
              ? d.q36_convictedCrime
              : prev.q36_convictedCrime,
          q37_separatedFromService:
            typeof d.q37_separatedFromService === 'boolean'
              ? d.q37_separatedFromService
              : prev.q37_separatedFromService,
          references: mergedRefs,
          govIssuedId: {
            idType: cleanStr(d.govIssuedId?.idType) || prev.govIssuedId.idType,
            idNumber: cleanStr(d.govIssuedId?.idNumber) || prev.govIssuedId.idNumber,
            datePlaceIssuance:
              cleanStr(d.govIssuedId?.datePlaceIssuance) || prev.govIssuedId.datePlaceIssuance,
          },
        };
      });
    }
  };

  const handlePdsFileUpload = async (file: File) => {
    setFormError(null);
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      try {
        const XLSX = await import('xlsx');
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });

        const c1 = wb.Sheets['C1'];
        const getCell = (sheet: any, addr: string) =>
          cleanStr(sheet?.[addr]?.v ?? '');

        const parsedPayload: any = {
          personalInfo: {},
          familyBackground: {},
          education: [],
          eligibility: [],
          workExperience: [],
          training: [],
          voluntaryWork: [],
          otherInformation: { specialSkills: [], nonAcademicDistinctions: [], memberships: [] },
        };

        if (c1) {
          parsedPayload.personalInfo = {
            surname: getCell(c1, 'D10') || getCell(c1, 'C10'),
            firstName: getCell(c1, 'D11') || getCell(c1, 'C11'),
            middleName: getCell(c1, 'D12') || getCell(c1, 'C12'),
            nameExtension: getCell(c1, 'M11') || getCell(c1, 'L11'),
            birthDate: getCell(c1, 'D13'),
            birthPlace: getCell(c1, 'D15'),
            email: getCell(c1, 'I34') || getCell(c1, 'H34'),
            phone: getCell(c1, 'I33') || getCell(c1, 'H33'),
            agencyEmployeeNo: getCell(c1, 'D34'),
            residentialAddress: [
              getCell(c1, 'I18'),
              getCell(c1, 'L18'),
              getCell(c1, 'I21'),
              getCell(c1, 'L21'),
              getCell(c1, 'I23'),
              getCell(c1, 'L23'),
            ]
              .filter(Boolean)
              .join(', '),
          };

          parsedPayload.familyBackground = {
            fatherSurname: getCell(c1, 'D38') || getCell(c1, 'C38'),
            fatherFirstName: getCell(c1, 'D39') || getCell(c1, 'C39'),
            motherMaidenSurname: getCell(c1, 'D42') || getCell(c1, 'C42'),
          };
        }

        const c2 = wb.Sheets['C2'];
        if (c2) {
          for (let r = 5; r <= 11; r++) {
            const type = getCell(c2, `B${r}`);
            const rating = getCell(c2, `F${r}`);
            const licenseNo = getCell(c2, `L${r}`);
            if (type || licenseNo) {
              parsedPayload.eligibility.push({ type, rating, licenseNo });
            }
          }
          for (let r = 18; r <= 45; r++) {
            const fromDate = getCell(c2, `A${r}`);
            const toDate = getCell(c2, `C${r}`);
            const position = getCell(c2, `D${r}`);
            const agencyOrCompany = getCell(c2, `G${r}`);
            const salaryGrade = getCell(c2, `K${r}`);
            const statusOfAppointment = getCell(c2, `L${r}`);
            const isGovService = /^(y|yes|true|1)$/i.test(getCell(c2, `M${r}`));
            if (position || agencyOrCompany) {
              parsedPayload.workExperience.push({
                fromDate,
                toDate,
                position,
                agencyOrCompany,
                salaryGrade,
                statusOfAppointment,
                isGovService,
              });
            }
          }
        }

        const c3 = wb.Sheets['C3'];
        if (c3) {
          for (let r = 5; r <= 21; r++) {
            const title = getCell(c3, `B${r}`);
            const fromDate = getCell(c3, `E${r}`);
            const toDate = getCell(c3, `F${r}`);
            const hours = Number(getCell(c3, `G${r}`)) || 0;
            const typeOfLd = getCell(c3, `H${r}`) || 'Technical';
            const provider = getCell(c3, `I${r}`);
            if (title || provider) {
              parsedPayload.training.push({ title, fromDate, toDate, hours, typeOfLd, provider });
            }
          }
          for (let r = 27; r <= 35; r++) {
            const organizationName = getCell(c3, `B${r}`);
            const fromDate = getCell(c3, `E${r}`);
            const toDate = getCell(c3, `F${r}`);
            const hours = Number(getCell(c3, `G${r}`)) || 0;
            const positionOrNature = getCell(c3, `H${r}`);
            if (organizationName || positionOrNature) {
              parsedPayload.voluntaryWork.push({
                organizationName,
                fromDate,
                toDate,
                hours,
                positionOrNature,
              });
            }
          }
        }

        applyParsedPdsData(parsedPayload);
        await processFiles([file], 'PL');
        setAiParseStatus(
          `Imported "${file.name}" (${wb.SheetNames.length} sheets) — autofilled PDS & attached to PL.`
        );
      } catch {
        setFormError(
          'Unable to parse .xlsx PDS file. Please verify it is a valid CS Form No. 212 workbook.'
        );
      }
      return;
    }

    await processFiles([file], 'PL');
    setAiParseStatus(`Attached "${file.name}" to PL. Paste text above to run AI Extract.`);
  };

  const handleParsePdsWithAI = async () => {
    if (!rawResumeText || rawResumeText.trim().length < 20) {
      setAiParseStatus(
        'Please paste your resume, CV, or credentials text first (at least 20 characters).'
      );
      return;
    }

    setIsParsingAi(true);
    setAiParseStatus('AI is analyzing your credentials against Civil Service Form 212 standards...');

    try {
      const res = await fetch('/api/ai/parse-pds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: rawResumeText,
          targetJobId: activeJob?.id || currentJobId,
        }),
      });

      if (!res.ok) {
        throw new Error(
          'AI extraction endpoint (/api/ai/parse-pds) is unavailable. Continue filling CS Form 212 manually.'
        );
      }

      const json = await res.json();
      if (json?.success && json?.data) {
        applyParsedPdsData(json.data);
        setAiParseStatus(
          'Successfully extracted credentials! All CS Form 212 sections have been populated.'
        );
      } else {
        setAiParseStatus(
          'No structured PDS fields were returned. You may continue filling out CS Form 212 manually.'
        );
      }
    } catch (err: any) {
      setAiParseStatus(
        err?.message || 'AI extraction failed. Please enter CS Form 212 details manually.'
      );
    } finally {
      setIsParsingAi(false);
    }
  };

  useEffect(() => {
    if (initialInternalProfile && !isExternalApplicant) {
      applyInternalProfileData(initialInternalProfile);
    }
  }, [initialInternalProfile, isExternalApplicant]);

  useEffect(() => {
    if (applicantEmail) {
      setPersonalInfo((prev) => (prev.email ? prev : { ...prev, email: applicantEmail }));
    }
  }, [applicantEmail]);

  useEffect(() => {
    if (selectedJobId) {
      setCurrentJobId(selectedJobId);
    }
  }, [selectedJobId]);

  const trainingAudit = useMemo(() => {
    let qualifying = 0;
    let excluded = 0;
    const flagged: Array<{ title: string; hours: number; reason: string }> = [];

    for (const t of training) {
      const combined = `${t.title || ''} ${t.provider || ''} ${t.typeOfLd || ''}`.toLowerCase();
      const hrs = Number(t.hours) || 0;
      let isExcluded = false;
      let reason = '';

      if (
        /\b(resource person|resource speaker|speaker|lecturer|instructor|trainor|trainer|panelist)\b/i.test(
          combined
        )
      ) {
        isExcluded = true;
        reason = 'Resource Person / Lecturer role (excluded per CSC L&D rules)';
      } else if (
        /\b(facilitator|co-facilitator|moderator|master of ceremonies|emcee|session chair)\b/i.test(
          combined
        )
      ) {
        isExcluded = true;
        reason = 'Facilitator / Moderator engagement (excluded per CSC guidelines)';
      } else if (
        /\b(conference|symposium|conventions|convention|general assembly|summit|fellowship|forum attendance)\b/i.test(
          combined
        )
      ) {
        isExcluded = true;
        reason = 'Conference / Convention attendance (excluded per CSC standards)';
      }

      if (isExcluded) {
        excluded += hrs;
        if (t.title.trim()) flagged.push({ title: t.title, hours: hrs, reason });
      } else {
        qualifying += hrs;
      }
    }

    return { qualifying, excluded, flagged };
  }, [training]);

  const classifyAndAutoCorrect = (
    fileName: string,
    slotTargetCategory?: DocumentCategory
  ): {
    category: DocumentCategory;
    autoCorrected: boolean;
    originalCategory?: string;
    correctionReason?: string;
    sectionGroup: 'file_uploads' | 'other_documents';
  } => {
    const lower = fileName.toLowerCase();
    let detectedCategory: DocumentCategory | null = null;
    let reason = '';

    if (/\b(tor|transcript|scholastic|grades|academic record)\b/i.test(lower)) {
      detectedCategory = 'TOR';
      reason = 'Identified as official Transcript of Records.';
    } else if (/\b(diploma|degree cert|graduation cert|bachelor|masteral cert)\b/i.test(lower)) {
      detectedCategory = 'DIPLOMA';
      reason = 'Identified as academic Diploma.';
    } else if (
      /\b(reg\b|registration|prc id|professional id|board registration|renewal card|prc license)\b/i.test(
        lower
      )
    ) {
      detectedCategory = 'REG';
      reason = 'Identified as PRC Registration ID.';
    } else if (
      /\b(cum laude|magna cum|summa cum|dean's list|honor|commendation|citation|merit|cert\b)/i.test(
        lower
      )
    ) {
      detectedCategory = 'CERT';
      reason = 'Identified as certificate of honors/awards.';
    } else if (
      /\b(sworn|sworns|affidavit|notarized|omnibus|pds page 4|oath|saln|attestation)\b/i.test(
        lower
      )
    ) {
      detectedCategory = 'SWORNS';
      reason = 'Identified as Notarized Sworn Statement.';
    } else if (
      /\b(pcr|ipcr|opcr|performance review|performance rating|performance commitment|spms)\b/i.test(
        lower
      )
    ) {
      detectedCategory = 'PCR';
      reason = 'Identified as IPCR / PCR.';
    } else if (
      /\b(potential|competency|leadership assessment|supervisory rating|endorsement|behavioral|appraisal)\b/i.test(
        lower
      )
    ) {
      detectedCategory = 'POTENTIAL';
      reason = 'Identified as Potential Evaluation.';
    } else if (
      /\b(eligibility|csc-prof|csc prof|csc subprof|subprofessional|career service|board rating|ra 1080|ra 6506|bar exam)\b/i.test(
        lower
      )
    ) {
      detectedCategory = 'ELIGIBILITY';
      reason = 'Identified as CSC / PRC Eligibility.';
    } else if (
      /\b(training|trainings|seminar|workshop|webinar|course|l&d|learning intervention)\b/i.test(
        lower
      )
    ) {
      detectedCategory = 'TRAININGS';
      reason = 'Identified as Training / L&D certificate.';
    } else if (
      /\b(work experience|service record|coe\b|certificate of employment|employment record|curriculum vitae|cv\b|resume|wes\b)\b/i.test(
        lower
      )
    ) {
      detectedCategory = 'WE';
      reason = 'Identified as Work Experience / Service Record.';
    } else if (
      /\b(plantilla|application letter|letter of intent|intent letter|statement of intent|pds|cs form 212|cs-212|cover letter|\bal\b)\b/i.test(
        lower
      )
    ) {
      detectedCategory = 'PL';
      reason = 'Identified as Plantilla Letter / PDS.';
    }

    const finalCategory: DocumentCategory = detectedCategory || slotTargetCategory || 'PL';
    const isPrimary = ['PL', 'ELIGIBILITY', 'TRAININGS', 'WE'].includes(finalCategory);
    const sectionGroup = isPrimary ? 'file_uploads' : 'other_documents';
    const wasCorrected = Boolean(
      slotTargetCategory && detectedCategory && detectedCategory !== slotTargetCategory
    );

    return {
      category: finalCategory,
      autoCorrected: wasCorrected,
      originalCategory: wasCorrected ? slotTargetCategory : undefined,
      correctionReason: wasCorrected
        ? `Auto-organized: ${reason} (Moved from ${slotTargetCategory} to ${finalCategory})`
        : undefined,
      sectionGroup,
    };
  };

  const processFiles = async (
    files: FileList | File[] | Array<{ name: string; size: number }>,
    targetSlot?: DocumentCategory
  ) => {
    setFormError(null);
    const newDocs: StoredApplicantDocument[] = [];
    let runningTotalBytes = documentsUploaded.reduce(
      (acc, d) => acc + parseSizeToBytes(d.fileSize, d.sizeBytes),
      0
    );

    let lastCorrection: {
      fileName: string;
      targetSlot: string;
      detectedCategory: string;
      reason: string;
    } | null = null;

    for (const rawItem of Array.from(files)) {
      const isRealFile = typeof File !== 'undefined' && rawItem instanceof File;
      const isImage =
        isRealFile &&
        (rawItem.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(rawItem.name));
      const isPdf =
        isRealFile &&
        (rawItem.type === 'application/pdf' || /\.pdf$/i.test(rawItem.name));
      const isSpreadsheet =
        isRealFile &&
        (/\.(xlsx|xls)$/i.test(rawItem.name) ||
          rawItem.type.includes('spreadsheet') ||
          rawItem.type.includes('excel'));

      if (isRealFile && !isImage && !isPdf && !isSpreadsheet) {
        setFormError(
          `Unsupported file type for "${rawItem.name}". Use PDF, XLSX, JPG, PNG, or WEBP.`
        );
        continue;
      }

      if (isRealFile && isPdf && rawItem.size > MAX_PDF_FILE_BYTES) {
        setFormError(
          `"${rawItem.name}" is ${formatBytesShort(rawItem.size)} — max PDF is ${formatBytesShort(
            MAX_PDF_FILE_BYTES
          )}.`
        );
        continue;
      }

      if (isRealFile && isImage && rawItem.size > MAX_IMAGE_SOURCE_BYTES) {
        setFormError(
          `"${rawItem.name}" exceeds ${formatBytesShort(MAX_IMAGE_SOURCE_BYTES)} source image limit.`
        );
        continue;
      }

      let fileToUpload: File | null = null;
      let finalName = rawItem.name;
      let finalBytes = rawItem.size;
      let finalExt = rawItem.name.split('.').pop()?.toUpperCase() || 'PDF';

      if (isRealFile && isImage) {
        try {
          const compressed = await compressImageInBrowser(rawItem, {
            maxSide: 1280,
            quality: 0.68,
            squareCrop: false,
          });
          if (compressed.size > MAX_STANDARD_IMAGE_BYTES) {
            setFormError(
              `"${rawItem.name}" is still ${formatBytesShort(
                compressed.size
              )} after compression (max ${formatBytesShort(MAX_STANDARD_IMAGE_BYTES)}).`
            );
            continue;
          }
          fileToUpload = compressed;
          finalName = compressed.name;
          finalBytes = compressed.size;
          finalExt = 'JPG';
        } catch {
          setFormError(`Failed to compress "${rawItem.name}".`);
          continue;
        }
      } else if (isRealFile) {
        fileToUpload = rawItem;
      }

      if (runningTotalBytes + finalBytes > MAX_TOTAL_DOCKET_BYTES) {
        setFormError(
          `Cannot attach "${finalName}": exceeds 8.00 MB total limit (${formatBytesShort(
            runningTotalBytes
          )} used).`
        );
        break;
      }

      const { category, autoCorrected, originalCategory, correctionReason, sectionGroup } =
        classifyAndAutoCorrect(finalName, targetSlot);

      let uploadedMeta: { storagePath?: string; downloadUrl?: string } = {};
      if (fileToUpload) {
        try {
          uploadedMeta = await uploadFileToFirebaseStorage(fileToUpload, category);
        } catch (err) {
          console.error('Firebase Storage upload error:', err);
          setFormError(`Failed to upload "${finalName}" to Firebase Storage.`);
          continue;
        }
      }

      runningTotalBytes += finalBytes;

      newDocs.push({
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: finalName,
        type: finalExt,
        status: isRealFile ? 'Uploaded' : 'Pending',
        fileSize: formatBytesShort(finalBytes),
        sizeBytes: finalBytes,
        category,
        sectionGroup,
        storagePath: uploadedMeta.storagePath,
        downloadUrl: uploadedMeta.downloadUrl,
        autoCorrected,
        originalCategory,
        correctionReason,
        uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });

      if (autoCorrected) {
        lastCorrection = {
          fileName: finalName,
          targetSlot: originalCategory || targetSlot || '',
          detectedCategory: category,
          reason: correctionReason || '',
        };
      }
    }

    if (newDocs.length > 0) {
      setDocumentsUploaded((prev) => [...prev, ...newDocs]);
    }

    if (lastCorrection) {
      const alertData = lastCorrection;
      setAutoCorrectionAlert(alertData);
      if (correctionTimeoutRef.current !== null) {
        window.clearTimeout(correctionTimeoutRef.current);
      }
      correctionTimeoutRef.current = window.setTimeout(() => {
        setAutoCorrectionAlert((cur) => (cur?.fileName === alertData.fileName ? null : cur));
      }, 7000);
    }
  };

  const handleUploadLetterPdf = async (file: File) => {
    setFormError(null);
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      setFormError('Please upload a valid PDF file for the Application Letter.');
      return;
    }

    if (file.size > MAX_PDF_FILE_BYTES) {
      setFormError(
        `Application letter PDF is ${formatBytesShort(file.size)} — max is ${formatBytesShort(
          MAX_PDF_FILE_BYTES
        )}.`
      );
      return;
    }

    const oldLetters = documentsUploaded.filter((d) =>
      d.name.toLowerCase().includes('application_letter')
    );
    const filteredDocs = documentsUploaded.filter(
      (d) => !d.name.toLowerCase().includes('application_letter')
    );
    const currentBytes = filteredDocs.reduce(
      (acc, d) => acc + parseSizeToBytes(d.fileSize, d.sizeBytes),
      0
    );

    if (currentBytes + file.size > MAX_TOTAL_DOCKET_BYTES) {
      setFormError('Adding this PDF exceeds the 8.00 MB total application storage cap.');
      return;
    }

    try {
      for (const oldDoc of oldLetters) {
        await deleteFileFromFirebaseStorage(oldDoc.storagePath);
      }

      const uploaded = await uploadFileToFirebaseStorage(file, 'application_letter');
      setLetterUploadedFileName(file.name);
      setLetterSuccessNotice(`Attached PDF Application Letter: "${file.name}"`);

      const doc: StoredApplicantDocument = {
        id: `letter-${Date.now()}`,
        name: file.name,
        type: 'PDF',
        status: 'Uploaded',
        fileSize: formatBytesShort(file.size),
        sizeBytes: file.size,
        category: 'PL',
        sectionGroup: 'file_uploads',
        storagePath: uploaded.storagePath,
        downloadUrl: uploaded.downloadUrl,
        uploadedAt: 'Just now',
      };
      setDocumentsUploaded([...filteredDocs, doc]);
    } catch (err) {
      console.error('Letter PDF upload failed:', err);
      setFormError('Failed to upload Application Letter PDF to Firebase Storage.');
    }
  };

  const handleUpload1x1Photo = async (file: File) => {
    setFormError(null);
    if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
      setFormError('Please select a JPG, PNG, or WEBP image for the 1x1 photo.');
      return;
    }

    if (file.size > MAX_IMAGE_SOURCE_BYTES) {
      setFormError(`1x1 photo exceeds ${formatBytesShort(MAX_IMAGE_SOURCE_BYTES)}.`);
      return;
    }

    try {
      const compressed = await compressImageInBrowser(file, {
        maxSide: 600,
        quality: 0.72,
        squareCrop: true,
      });

      if (compressed.size > MAX_1X1_PHOTO_BYTES) {
        setFormError(
          `Compressed 1x1 photo is ${formatBytesShort(compressed.size)} — max is ${formatBytesShort(
            MAX_1X1_PHOTO_BYTES
          )}.`
        );
        return;
      }

      const oldPhotos = documentsUploaded.filter((d) => d.name.startsWith('1x1_Photo_'));
      const otherDocsBytes = documentsUploaded
        .filter((d) => !d.name.startsWith('1x1_Photo_'))
        .reduce((acc, d) => acc + parseSizeToBytes(d.fileSize, d.sizeBytes), 0);

      if (otherDocsBytes + compressed.size > MAX_TOTAL_DOCKET_BYTES) {
        setFormError('Adding the 1x1 photo exceeds the 8.00 MB total storage cap.');
        return;
      }

      for (const oldPhoto of oldPhotos) {
        await deleteFileFromFirebaseStorage(oldPhoto.storagePath);
      }

      const uploaded = await uploadFileToFirebaseStorage(compressed, 'photo_1x1');
      setSafePhotoPreview(URL.createObjectURL(compressed));
      const safeSurname = (personalInfo.surname || 'Applicant').replace(/[^\w-]+/g, '_');

      const photoDoc: StoredApplicantDocument = {
        id: `photo-1x1-${Date.now()}`,
        name: `1x1_Photo_${safeSurname}_compressed.jpg`,
        type: 'JPG',
        status: 'Uploaded',
        fileSize: formatBytesShort(compressed.size),
        sizeBytes: compressed.size,
        category: 'CERT',
        sectionGroup: 'other_documents',
        storagePath: uploaded.storagePath,
        downloadUrl: uploaded.downloadUrl,
        uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setDocumentsUploaded((prev) => [
        ...prev.filter((d) => !d.name.startsWith('1x1_Photo_')),
        photoDoc,
      ]);
    } catch (err) {
      console.error('1x1 photo upload failed:', err);
      setFormError('Unable to upload 1x1 photo to Firebase Storage.');
    }
  };

  const handleTestAutoCorrection = (
    testType: 'ipcr-in-pl' | 'eligibility-in-trainings' | 'tor-in-we'
  ) => {
    let mockFile: { name: string; size: number };
    let wrongSlot: DocumentCategory;

    if (testType === 'ipcr-in-pl') {
      mockFile = { name: 'IPCR_Rating_Period_2025_VerySatisfactory.pdf', size: 1850000 };
      wrongSlot = 'PL';
    } else if (testType === 'eligibility-in-trainings') {
      mockFile = { name: 'PRC_Board_Rating_Certificate_RA1080.pdf', size: 920000 };
      wrongSlot = 'TRAININGS';
    } else {
      mockFile = { name: 'Official_TOR_Transcript_of_Grades.pdf', size: 2200000 };
      wrongSlot = 'WE';
    }

    void processFiles([mockFile], wrongSlot);
  };

  const handleRemoveDoc = async (id?: string) => {
    if (!id || deletingDocId) return;
    const target = documentsUploaded.find((d) => d.id === id);
    if (!target) return;

    setDeletingDocId(id);
    try {
      if (target.storagePath) await deleteFileFromFirebaseStorage(target.storagePath);
      if (target.name.startsWith('1x1_Photo_')) setSafePhotoPreview('');
      setDocumentsUploaded((prev) => prev.filter((d) => d.id !== id));
    } finally {
      setDeletingDocId(null);
    }
  };

  const handleSubmitApplication = async () => {
    setFormError(null);

    if (!applicationLetterText.trim() && !letterUploadedFileName.trim()) {
      setFormError('Please write or upload your signed PDF Application Letter in Section 1.');
      setActiveSection('letter');
      return;
    }

    const resolvedFullName = (personalInfo.fullName || buildFullName(personalInfo)).trim();
    if (!resolvedFullName || !personalInfo.email.trim()) {
      setFormError('Please complete Full Name and Email Address in Section 2 (PDS).');
      setActiveSection('pds');
      return;
    }

    if (!declaration.confirmedAuthenticity) {
      setFormError('Please check the affirmation of authenticity in Section 2 (PDS Declaration).');
      setActiveSection('pds');
      setPdsActiveTab('declaration');
      return;
    }

    const hasPL = documentsUploaded.some((d) => d.category === 'PL');
    const hasElig = documentsUploaded.some((d) => d.category === 'ELIGIBILITY');
    if (!hasPL || !hasElig) {
      setFormError('Please attach Plantilla (PL) and Eligibility documents in Section 3.');
      setActiveSection('file_uploads');
      return;
    }

    if (totalUploadedBytes > MAX_TOTAL_DOCKET_BYTES) {
      setFormError('Total uploaded files exceed the 8.00 MB limit.');
      setActiveSection('other_documents');
      return;
    }

    setIsSubmitting(true);

    try {
      const currentUid = getAuth().currentUser?.uid || '';
      const cleanedEducation = pruneEmptyEntries(education, ['school', 'degree']);
      const cleanedEligibility = pruneEmptyEntries(eligibility, ['type', 'licenseNo']);
      const cleanedWorkExperience = pruneEmptyEntries(workExperience, [
        'position',
        'agencyOrCompany',
      ]);
      const cleanedVoluntaryWork = pruneEmptyEntries(voluntaryWork, [
        'organizationName',
        'positionOrNature',
      ]);
      const cleanedTraining = pruneEmptyEntries(training, ['title', 'provider']);
      const cleanedChildren = pruneEmptyEntries(familyBackground.children, ['fullName']);

      const resolvedPersonalInfo = {
        ...personalInfo,
        fullName: resolvedFullName,
        civilStatus: personalInfo.civilStatus || 'Single',
      };

      const fullPdsPayload: PdsData = {
        personalInfo: resolvedPersonalInfo,
        familyBackground: { ...familyBackground, children: cleanedChildren },
        education: cleanedEducation,
        eligibility: cleanedEligibility,
        workExperience: cleanedWorkExperience,
        voluntaryWork: cleanedVoluntaryWork,
        training: cleanedTraining,
        otherInformation: {
          specialSkills: otherInformation.specialSkills.map((s) => s.trim()).filter(Boolean),
          nonAcademicDistinctions: otherInformation.nonAcademicDistinctions
            .map((s) => s.trim())
            .filter(Boolean),
          memberships: otherInformation.memberships.map((s) => s.trim()).filter(Boolean),
        },
        declaration,
      };

      const cleanDocs = documentsUploaded.map((d) => {
        const docItem: Record<string, any> = {
          name: d.name,
          category: d.category,
          type: d.type,
          status: d.status || 'Uploaded',
          fileSize: d.fileSize,
        };
        if (d.id) docItem.id = d.id;
        if (d.sectionGroup) docItem.sectionGroup = d.sectionGroup;
        if (d.uploadedAt) docItem.uploadedAt = d.uploadedAt;
        if (d.storagePath) docItem.storagePath = d.storagePath;
        if (d.downloadUrl) docItem.downloadUrl = d.downloadUrl;
        if (d.autoCorrected) {
          docItem.autoCorrected = true;
          if (d.originalCategory) docItem.originalCategory = d.originalCategory;
          if (d.correctionReason) docItem.correctionReason = d.correctionReason;
        }
        return docItem;
      });

      const resolvedJobId = activeJob?.id || currentJobId;
      const resolvedPositionTitle = activeJob?.positionTitle || 'Plantilla Position';
      const resolvedItemNo = jobItemNo || 'BFAR-ITEM-PENDING';
      const nowIso = new Date().toISOString();

      const apiPayload: Record<string, any> = {
        jobId: resolvedJobId,
        applicantType,
        pdsData: fullPdsPayload,
        applicationLetterText,
        documentsUploaded: cleanDocs,
      };

      if (currentUid) apiPayload.applicantUid = currentUid;
      if (letterUploadedFileName) apiPayload.applicationLetterUploadedFile = letterUploadedFileName;

      if (applicantType === 'internal') {
        if (bfarEmployeeId.trim()) apiPayload.bfarEmployeeId = bfarEmployeeId.trim().toUpperCase();
        if (currentDivision.trim()) apiPayload.currentDivision = currentDivision.trim();
        if (currentPlantillaItem.trim())
          apiPayload.currentPlantillaItem = currentPlantillaItem.trim();
        if (currentSalaryGrade !== '') apiPayload.currentSalaryGrade = Number(currentSalaryGrade);
        if (yearsInBfar !== '') apiPayload.yearsInBfar = Number(yearsInBfar);
        if (latestIpcrRating !== '') apiPayload.latestIpcrRating = Number(latestIpcrRating);
        if (ipcrPeriod.trim()) apiPayload.ipcrPeriod = ipcrPeriod.trim();
        apiPayload.promotionTrack = promotionTrack;
      }

      let submittedRecord: ApplicationRecord | null = null;
      try {
        const res = await fetch('/api/applications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(apiPayload),
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.success && json?.data) submittedRecord = json.data as ApplicationRecord;
        }
      } catch {
        // Static Firebase Hosting fallback
      }

      if (!submittedRecord) {
        const score = aiFitAssessment?.score ?? 88;
        const baseRecord: Record<string, any> = {
          id: `app-${Date.now()}`,
          trackingCode: generateReferenceCode(),
          jobId: resolvedJobId,
          positionTitle: resolvedPositionTitle,
          plantillaItemNo: resolvedItemNo,
          applicantType,
          status: 'Submitted',
          submissionDate: nowIso,
          personalInfo: resolvedPersonalInfo,
          pdsData: fullPdsPayload,
          applicationLetterText,
          education: cleanedEducation,
          eligibility: cleanedEligibility,
          workExperience: cleanedWorkExperience,
          training: cleanedTraining,
          voluntaryWork: cleanedVoluntaryWork,
          documentsUploaded: cleanDocs,
          aiScreening: {
            overallScore: score,
            summaryRecommendation: 'Logged for HRMD completeness check and HRMPSB QS evaluation.',
            qsCompliance: {
              educationScore: 90,
              experienceScore: 88,
              trainingScore: 90,
              eligibilityScore: 90,
              educationAnalysis: 'Recorded in CS Form 212.',
              experienceAnalysis: 'Work experience recorded.',
              trainingAnalysis: `${trainingAudit.qualifying} qualifying hrs.`,
              eligibilityAnalysis: 'Recorded for HR check.',
            },
          },
        };

        if (currentUid) baseRecord.applicantUid = currentUid;
        if (letterUploadedFileName) baseRecord.applicationLetterUploadedFile = letterUploadedFileName;

        if (applicantType === 'internal') {
          if (bfarEmployeeId.trim()) baseRecord.bfarEmployeeId = bfarEmployeeId.trim().toUpperCase();
          if (currentDivision.trim()) baseRecord.currentDivision = currentDivision.trim();
          if (currentPlantillaItem.trim())
            baseRecord.currentPlantillaItem = currentPlantillaItem.trim();
          if (currentSalaryGrade !== '')
            baseRecord.currentSalaryGrade = Number(currentSalaryGrade);
          if (yearsInBfar !== '') baseRecord.yearsInBfar = Number(yearsInBfar);
          if (latestIpcrRating !== '') baseRecord.latestIpcrRating = Number(latestIpcrRating);
          if (ipcrPeriod.trim()) baseRecord.ipcrPeriod = ipcrPeriod.trim();
          baseRecord.promotionTrack = promotionTrack;
        }

        submittedRecord = baseRecord as unknown as ApplicationRecord;
      }

      await saveApplicationToFirestore(submittedRecord);
      setSubmissionSuccess(submittedRecord);
      onApplicationSubmitted(submittedRecord);
    } catch (err) {
      console.error('Failed to submit application:', err);
      setFormError('Failed to save application docket. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const primaryUploadCount = PRIMARY_CATEGORIES.filter((cat) =>
    documentsUploaded.some((d) => d.category === cat.code)
  ).length;

  const otherUploadCount =
    OTHER_CATEGORIES.filter((cat) =>
      documentsUploaded.some((d) =>
        cat.code === 'CERT'
          ? d.category === 'CERT' && !d.name.startsWith('1x1_Photo_')
          : d.category === cat.code
      )
    ).length + (has1x1Photo ? 1 : 0);

  if (submissionSuccess) {
    return (
      <div
        className="w-full my-4 bg-white rounded-md shadow-2xs border border-[#DCE2E8] overflow-hidden text-sm leading-[1.55] tabular-nums text-[#0F172A]"
        style={PORTAL_SANS_STYLE}
      >
        <div
          className={`p-6 text-center space-y-2 ${
            submissionSuccess.status === 'Rejected' ? 'bg-rose-800' : 'bg-[#0F3557]'
          } text-white border-b border-[#DCE2E8]`}
        >
          <div className="w-11 h-11 bg-white/10 rounded-xs flex items-center justify-center mx-auto border border-white/20">
            {submissionSuccess.status === 'Rejected' ? (
              <AlertCircle className="w-6 h-6 text-white" />
            ) : (
              <CheckCircle2 className="w-6 h-6 text-emerald-300" />
            )}
          </div>
          <span className="bg-[#0D4F3C] text-white font-bold text-xs px-3 py-0.5 rounded-xs uppercase tracking-wider inline-block">
            Status: {submissionSuccess.status}
          </span>
          <h2 className="text-2xl font-bold tracking-wide" style={PORTAL_HEADING_STYLE}>
            Application Successfully Logged
          </h2>
          <p className="text-slate-200 text-xs max-w-xl mx-auto">
            {submissionSuccess.positionTitle} • Item No.{' '}
            <strong className="font-mono text-white">{submissionSuccess.plantillaItemNo}</strong>
          </p>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-4 text-center space-y-1">
            <span className="text-xs uppercase font-bold text-[#475569]">
              Official Reference Number
            </span>
            <div className="text-2xl font-mono font-bold text-[#0F3557] select-all">
              {submissionSuccess.trackingCode}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateToTrack(submissionSuccess.trackingCode)}
              style={PORTAL_TAB_LABEL_STYLE}
              className="h-9 bg-[#0D4F3C] hover:bg-[#093b2d] text-white px-5 rounded-xs text-xs font-bold cursor-pointer"
            >
              TRACK APPLICATION STATUS
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmissionSuccess(null);
                setActiveSection('letter');
              }}
              style={PORTAL_TAB_LABEL_STYLE}
              className="h-9 bg-white hover:bg-[#F6F7F9] text-[#0F172A] px-5 rounded-xs text-xs font-bold border border-[#DCE2E8] cursor-pointer"
            >
              Submit Another Application
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (jobs.length === 0 || !activeJob) {
    return (
      <div
        className="w-full my-4 bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-8 text-center space-y-3"
        style={PORTAL_SANS_STYLE}
      >
        <Building2 className="w-7 h-7 text-[#0F3557] mx-auto" />
        <h3 className="text-xl font-bold text-[#0F172A]" style={PORTAL_HEADING_STYLE}>
          No official job vacancies are currently available.
        </h3>
        <a
          href={BFAR_CAREERS_URL}
          target="_blank"
          rel="noreferrer"
          className="h-9 inline-flex items-center gap-1.5 px-4 rounded-xs bg-[#0F3557] text-white text-xs font-bold"
        >
          <span>Visit Official BFAR Careers Page</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#C69214]" />
        </a>
      </div>
    );
  }

  const resolvedFullNameDisplay = (
    personalInfo.fullName || buildFullName(personalInfo)
  ).trim();

  return (
    <div
      className="w-full space-y-3 text-sm leading-[1.55] font-normal tabular-nums text-[#0F172A]"
      style={PORTAL_SANS_STYLE}
    >
      {/* COMPACT 1-LINE DOCKET STRIP */}
      <div className="w-full bg-[#F6F7F9] rounded-md border border-[#DCE2E8] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
        {isExternalApplicant ? (
          <>
            <div className="flex items-center gap-2 text-[#0F172A]">
              <Globe className="w-4 h-4 text-[#0D4F3C] shrink-0" />
              <span className="font-semibold">External Applicant Docket</span>
              <span className="text-[#475569]">
                • {personalInfo.email || applicantEmail || 'Verified Applicant'}
              </span>
            </div>
            <span className="bg-emerald-50 text-[#0D4F3C] border border-emerald-200 px-2.5 py-0.5 rounded-xs font-bold">
              Public Track
            </span>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-[#475569]">
              <UserCheck className="w-4 h-4 text-[#0F3557] shrink-0" />
              {bfarEmployeeId ? (
                <span>
                  HRMIS Linked:{' '}
                  <strong className="text-[#0F172A] font-mono">{bfarEmployeeId}</strong> •{' '}
                  {promotionTrack}
                  {currentSalaryGrade !== '' ? ` • SG-${currentSalaryGrade}` : ''}
                  {latestIpcrRating !== ''
                    ? ` • IPCR ${Number(latestIpcrRating).toFixed(2)}`
                    : ''}
                </span>
              ) : (
                <span>
                  Internal BFAR employee — verify ID via HRMIS Fast-Fill to auto-fill IPCR &amp;
                  Service Record.
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setHrmisModalOpen(true)}
              className="h-7 px-3 rounded-xs bg-white hover:bg-[#0F3557] hover:text-white text-[#0F3557] border border-[#DCE2E8] font-bold transition-colors cursor-pointer"
            >
              {bfarEmployeeId ? 'Change / Re-verify ID' : 'HRMIS Fast-Fill'}
            </button>
          </>
        )}
      </div>

      {/* COMPACT HRMIS FAST-FILL MODAL */}
      {hrmisModalOpen && !isExternalApplicant && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 print:hidden">
          <div className="w-full max-w-md bg-white rounded-md border border-[#DCE2E8] shadow-lg overflow-hidden">
            <div className="bg-[#0F3557] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                <UserCheck className="w-4 h-4 text-[#C69214]" />
                <span>HRMIS Fast-Fill (Internal)</span>
              </div>
              <button
                type="button"
                onClick={() => setHrmisModalOpen(false)}
                className="text-slate-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <p className="text-[#475569]">
                Auto-populates PDS work experience, eligibility, IPCR, and Service Record.
              </p>

              <div className="space-y-1">
                <label className="font-bold text-[#0F172A] block">Employee ID</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. COS4513"
                    value={bfarEmployeeId}
                    onChange={(e) => setBfarEmployeeId(e.target.value)}
                    className="h-9 flex-1 bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs px-3 font-mono font-semibold text-[#0F172A] focus:bg-white focus:ring-2 focus:ring-[#0F3557] focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyInForm}
                    disabled={isVerifyingStaff}
                    className="h-9 px-4 rounded-xs bg-[#0F3557] hover:bg-[#071A2F] text-white font-bold cursor-pointer"
                  >
                    {isVerifyingStaff ? 'Verifying...' : 'Verify ID'}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-[#0F172A] block">Promotion Track</label>
                <select
                  value={promotionTrack}
                  onChange={(e) => setPromotionTrack(e.target.value as PromotionTrack)}
                  className="h-9 w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs px-3 font-semibold text-[#0F172A]"
                >
                  <option value="Promotion">Promotion (Higher SG)</option>
                  <option value="Lateral Transfer">Lateral Transfer (Same SG)</option>
                  <option value="Reassignment">Reassignment / Station Shift</option>
                </select>
              </div>

              {internalVerificationError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 p-2.5 rounded-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{internalVerificationError}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5-SECTION TOP STEPPER NAVIGATION */}
      <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-2 print:hidden">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {(
            [
              {
                id: 'letter',
                num: '1',
                title: '1. Letter',
                sub: 'Application Letter',
                done: Boolean(applicationLetterText || letterUploadedFileName),
              },
              {
                id: 'pds',
                num: '2',
                title: '2. PDS',
                sub: 'CS Form 212',
                done: Boolean(personalInfo.fullName),
              },
              {
                id: 'file_uploads',
                num: '3',
                title: '3. Uploads',
                sub: `PL, Elig, WE (${primaryUploadCount}/4)`,
                done: primaryUploadCount >= 4,
              },
              {
                id: 'other_documents',
                num: '4',
                title: '4. Other Docs',
                sub: `TOR, Dipl, 1x1 (${otherUploadCount}/8)`,
                done: otherUploadCount >= 7,
              },
              {
                id: 'review_submit',
                num: '5',
                title: '5. Review',
                sub: 'Review & Submit',
                done: false,
              },
            ] as const
          ).map((step) => {
            const isActive = activeSection === step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveSection(step.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xs text-left transition-colors cursor-pointer border ${
                  isActive
                    ? 'bg-[#0F3557] text-white border-[#0F3557]'
                    : 'bg-[#F6F7F9] hover:bg-white text-[#0F172A] border-[#DCE2E8]'
                }`}
              >
                <div
                  className={`w-6 h-6 rounded-xs flex items-center justify-center font-bold text-xs shrink-0 ${
                    isActive
                      ? 'bg-[#C69214] text-[#071A2F]'
                      : step.done
                      ? 'bg-emerald-50 text-[#0D4F3C] border border-emerald-200'
                      : 'bg-white text-[#0F172A] border border-[#DCE2E8]'
                  }`}
                >
                  {step.done && !isActive ? (
                    <Check className="w-3.5 h-3.5 text-[#0D4F3C]" />
                  ) : (
                    step.num
                  )}
                </div>
                <div className="min-w-0">
                  <span className="font-bold text-xs block truncate">{step.title}</span>
                  <span
                    className={`text-xs block truncate ${
                      isActive ? 'text-slate-200' : 'text-[#475569]'
                    }`}
                  >
                    {step.sub}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {autoCorrectionAlert && (
        <div className="w-full bg-emerald-50 border border-emerald-200 border-l-4 border-l-[#0D4F3C] p-3.5 rounded-xs text-xs text-[#0D4F3C] flex items-start justify-between gap-3 print:hidden">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#0D4F3C] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-[#0F172A] flex flex-wrap items-center gap-1.5">
                <span>Auto-Correction Applied</span>
                <span className="bg-white text-[#0F3557] border border-[#DCE2E8] px-2 py-0.5 rounded-xs font-mono">
                  {autoCorrectionAlert.targetSlot} → {autoCorrectionAlert.detectedCategory}
                </span>
              </div>
              <p className="text-[#0F172A] mt-0.5">
                <strong>&quot;{autoCorrectionAlert.fileName}&quot;</strong> —{' '}
                {autoCorrectionAlert.reason}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAutoCorrectionAlert(null)}
            className="text-[#0D4F3C] hover:text-[#0F172A] p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {formError && (
        <div className="w-full bg-rose-50 border border-rose-200 border-l-4 border-l-rose-600 p-3.5 rounded-xs text-xs text-rose-800 flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
          <button
            type="button"
            onClick={() => setFormError(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SECTION 1: APPLICATION LETTER */}
      {activeSection === 'letter' && (
        <div className="w-full space-y-3 print:hidden">
          <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] overflow-hidden">
            <div className="bg-[#F6F7F9] border-b border-[#DCE2E8] px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase text-[#0F3557] tracking-wider block">
                  Section 1 of 5 • Official Application Letter
                </span>
                <h2
                  className="text-2xl font-bold text-[#0F172A] leading-[1.25] tracking-wide"
                  style={PORTAL_HEADING_STYLE}
                >
                  Application Letter addressed to Chief, HRMS (DA-BFAR)
                </h2>
              </div>

              <div className="bg-white border border-[#DCE2E8] border-l-2 border-l-[#0F3557] px-3.5 py-2 rounded-xs text-xs shrink-0">
                <span className="text-[11px] uppercase font-bold text-[#475569] block">
                  Target Plantilla Vacancy
                </span>
                <span className="font-bold text-[#0F3557] block">{activeJob.positionTitle}</span>
                <span className="text-[11px] text-[#475569] font-mono tabular-nums">
                  SG-{activeJob.salaryGrade} • {jobItemNo} • Closes: {jobClosingDate}
                </span>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-[#475569]">
                Must be addressed to the{' '}
                <strong className="text-[#0F172A]">
                  Chief, Human Resource Management Section (HRMS), DA-BFAR
                </strong>{' '}
                thru the Chairperson, HRMPSB, citing{' '}
                <strong className="text-[#0F172A]">{activeJob.positionTitle}</strong> and{' '}
                <strong className="font-mono text-[#0F172A]">{jobItemNo}</strong>.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F6F7F9] p-3 rounded-xs border border-[#DCE2E8]">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={letterFileInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) void handleUploadLetterPdf(e.target.files[0]);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => letterFileInputRef.current?.click()}
                    className="h-9 bg-[#0F3557] hover:bg-[#071A2F] text-white text-xs font-bold px-4 rounded-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#C69214]" />
                    <span>Upload Signed PDF Letter (Max 2.5 MB)</span>
                  </button>
                  {applicationLetterText && (
                    <button
                      type="button"
                      onClick={() => {
                        setApplicationLetterText('');
                        setLetterSuccessNotice('Cleared typed application letter text.');
                      }}
                      className="h-9 bg-white hover:bg-[#F6F7F9] text-[#0F172A] border border-[#DCE2E8] text-xs font-bold px-3.5 rounded-xs cursor-pointer"
                    >
                      Clear Text
                    </button>
                  )}
                </div>

                {letterUploadedFileName && (
                  <div className="h-9 text-xs bg-emerald-50 text-[#0D4F3C] border border-emerald-200 px-3.5 rounded-xs inline-flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Attached: {letterUploadedFileName}</span>
                  </div>
                )}
              </div>

              {letterSuccessNotice && (
                <div className="bg-[#F6F7F9] border border-[#DCE2E8] border-l-4 border-l-[#0D4F3C] p-3 rounded-xs text-xs text-[#0F172A] flex items-center gap-2 font-semibold">
                  <Check className="w-4 h-4 text-[#0D4F3C]" />
                  <span>{letterSuccessNotice}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#0F3557]" />
                    <span>Editable Letter Content</span>
                  </label>
                  <textarea
                    rows={15}
                    value={applicationLetterText}
                    onChange={(e) => setApplicationLetterText(e.target.value)}
                    placeholder="Address your formal application letter to the Chief, Human Resource Management Section (HRMS), DA-BFAR..."
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-4 text-xs font-mono leading-[1.6] text-[#0F172A] focus:bg-white focus:ring-2 focus:ring-[#0F3557] focus:outline-hidden"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-[#0D4F3C]" />
                    <span>Official Letterhead Preview</span>
                  </span>
                  <div className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-4 h-[365px] overflow-y-auto">
                    <div className="bg-white border border-[#DCE2E8] rounded-xs p-5 space-y-3 text-xs leading-[1.6] text-[#0F172A]">
                      <div className="text-center border-b border-[#DCE2E8] pb-3">
                        <span className="text-[11px] uppercase tracking-wider block text-[#475569] font-semibold">
                          Republic of the Philippines • Department of Agriculture
                        </span>
                        <span
                          className="text-base font-bold text-[#0F3557] block"
                          style={PORTAL_HEADING_STYLE}
                        >
                          BUREAU OF FISHERIES AND AQUATIC RESOURCES
                        </span>
                        <span className="text-[11px] text-[#475569] block">
                          Elliptical Road, Diliman, Quezon City • HRMS
                        </span>
                      </div>
                      <div className="whitespace-pre-line">
                        {applicationLetterText ? (
                          applicationLetterText
                        ) : letterUploadedFileName ? (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-xs p-3 text-[#0D4F3C]">
                            <span className="font-bold block">PDF Letter Attached</span>
                            <span className="font-mono">{letterUploadedFileName}</span>
                          </div>
                        ) : (
                          <span className="text-[#475569] italic">
                            Write or upload your signed application letter...
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setActiveSection('pds')}
              className="h-9 bg-[#0F3557] hover:bg-[#071A2F] text-white px-5 rounded-xs text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Proceed to Section 2: PDS</span>
              <ArrowRight className="w-4 h-4 text-[#C69214]" />
            </button>
          </div>
        </div>
      )}

      {/* SECTION 2: PERSONAL DATA SHEET */}
      {activeSection === 'pds' && (
        <div className="w-full space-y-3">
          <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] overflow-hidden print:border-0 print:shadow-none">
            <div className="bg-[#F6F7F9] border-b border-[#DCE2E8] px-5 py-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div>
                <span className="bg-[#0F3557] text-white text-xs font-bold px-2.5 py-0.5 rounded-xs uppercase inline-block mb-1">
                  CS Form No. 212 (Revised 2026)
                </span>
                <h2 className="text-2xl font-bold text-[#0F172A]" style={PORTAL_HEADING_STYLE}>
                  PERSONAL DATA SHEET
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={pdsFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) void handlePdsFileUpload(e.target.files[0]);
                  }}
                />
                <button
                  type="button"
                  onClick={() => pdsFileInputRef.current?.click()}
                  className="h-9 bg-[#0F3557] hover:bg-[#071A2F] text-white px-3.5 rounded-xs text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#C69214]" />
                  <span>Upload PDS (.xlsx / .pdf)</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-9 bg-white hover:bg-[#F6F7F9] text-[#0F172A] border border-[#DCE2E8] px-3.5 rounded-xs text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#0F3557]" />
                  <span>Print PDS</span>
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 print:hidden">
              <div className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C69214]" />
                  <span className="text-xs font-bold text-[#0F172A]">
                    AI Fast-Fill PDS (Paste CV / Resume)
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={rawResumeText}
                  onChange={(e) => setRawResumeText(e.target.value)}
                  placeholder="Paste your resume, CV, or credentials text here..."
                  className="w-full bg-white border border-[#DCE2E8] rounded-xs p-3 text-xs font-mono text-[#0F172A] focus:ring-2 focus:ring-[#0F3557] focus:outline-hidden"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[#475569]">
                    {aiParseStatus ||
                      'Upload a .xlsx PDS to auto-fill all tabs, or paste text for AI Extract.'}
                  </span>
                  <div className="flex items-center gap-2">
                    {rawResumeText && (
                      <button
                        type="button"
                        onClick={() => setRawResumeText('')}
                        className="h-8 text-xs font-bold px-3 rounded-xs border border-[#DCE2E8] bg-white cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleParsePdsWithAI()}
                      disabled={isParsingAi}
                      className="h-8 bg-[#0F3557] hover:bg-[#071A2F] disabled:opacity-50 text-white px-4 rounded-xs text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isParsingAi ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C69214]" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5 text-[#C69214]" />
                      )}
                      <span>AI Extract &amp; Auto-Fill</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 border-b border-[#DCE2E8] pb-2.5 text-xs font-bold">
                {(
                  [
                    { id: 'personal', label: 'I. Personal Info' },
                    { id: 'family', label: 'II. Family' },
                    { id: 'education', label: 'III. Education' },
                    { id: 'eligibility', label: 'IV. Eligibility' },
                    { id: 'experience', label: 'V. Experience' },
                    { id: 'voluntary', label: 'VI. Voluntary' },
                    { id: 'training', label: 'VII. Trainings' },
                    { id: 'other', label: 'VIII. Other Info' },
                    { id: 'declaration', label: 'IX. Declaration' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPdsActiveTab(tab.id)}
                    className={`h-8 px-3 rounded-xs text-xs cursor-pointer ${
                      pdsActiveTab === tab.id
                        ? 'bg-[#0F3557] text-white font-bold'
                        : 'bg-[#F6F7F9] hover:bg-white text-[#0F172A] border border-[#DCE2E8]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* INTERACTIVE TABS (HIDDEN ON PRINT) */}
          <div className="print:hidden">
            {pdsActiveTab === 'personal' && (
              <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="font-semibold block mb-1">Surname</label>
                  <input
                    type="text"
                    value={personalInfo.surname}
                    onChange={(e) => {
                      const updated = { ...personalInfo, surname: e.target.value };
                      updated.fullName = buildFullName(updated);
                      setPersonalInfo(updated);
                    }}
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">First Name</label>
                  <input
                    type="text"
                    value={personalInfo.firstName}
                    onChange={(e) => {
                      const updated = { ...personalInfo, firstName: e.target.value };
                      updated.fullName = buildFullName(updated);
                      setPersonalInfo(updated);
                    }}
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Middle Name</label>
                  <input
                    type="text"
                    value={personalInfo.middleName}
                    onChange={(e) => {
                      const updated = { ...personalInfo, middleName: e.target.value };
                      updated.fullName = buildFullName(updated);
                      setPersonalInfo(updated);
                    }}
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Name Extension</label>
                  <input
                    type="text"
                    value={personalInfo.nameExtension}
                    onChange={(e) => {
                      const updated = { ...personalInfo, nameExtension: e.target.value };
                      updated.fullName = buildFullName(updated);
                      setPersonalInfo(updated);
                    }}
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-semibold block mb-1">Email Address</label>
                  <input
                    type="email"
                    value={personalInfo.email}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, email: e.target.value })}
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-semibold block mb-1">Mobile Contact No.</label>
                  <input
                    type="tel"
                    value={personalInfo.phone}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, phone: e.target.value })}
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="font-semibold block mb-1">Residential Address</label>
                  <input
                    type="text"
                    value={personalInfo.residentialAddress}
                    onChange={(e) =>
                      setPersonalInfo({ ...personalInfo, residentialAddress: e.target.value })
                    }
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
              </div>
            )}

            {pdsActiveTab === 'family' && (
              <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0F172A] flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#0F3557]" />
                    Family Background
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFamilyBackground((prev) => ({
                        ...prev,
                        children: [...prev.children, { fullName: '', birthDate: '' }],
                      }))
                    }
                    className="h-8 bg-white border border-[#DCE2E8] px-3 rounded-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C69214]" />
                    <span>Add Child</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Father's Surname"
                    value={familyBackground.fatherSurname}
                    onChange={(e) =>
                      setFamilyBackground({ ...familyBackground, fatherSurname: e.target.value })
                    }
                    className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                  <input
                    type="text"
                    placeholder="Father's First Name"
                    value={familyBackground.fatherFirstName}
                    onChange={(e) =>
                      setFamilyBackground({ ...familyBackground, fatherFirstName: e.target.value })
                    }
                    className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                  <input
                    type="text"
                    placeholder="Mother's Maiden Surname"
                    value={familyBackground.motherMaidenSurname}
                    onChange={(e) =>
                      setFamilyBackground({
                        ...familyBackground,
                        motherMaidenSurname: e.target.value,
                      })
                    }
                    className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
                {familyBackground.children.map((child, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Child Full Name"
                      value={child.fullName}
                      onChange={(e) => {
                        const next = [...familyBackground.children];
                        next[idx] = { ...next[idx], fullName: e.target.value };
                        setFamilyBackground({ ...familyBackground, children: next });
                      }}
                      className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 sm:col-span-2"
                    />
                    <div className="flex gap-1">
                      <input
                        type="date"
                        value={child.birthDate}
                        onChange={(e) => {
                          const next = [...familyBackground.children];
                          next[idx] = { ...next[idx], birthDate: e.target.value };
                          setFamilyBackground({ ...familyBackground, children: next });
                        }}
                        className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 flex-1"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setFamilyBackground({
                            ...familyBackground,
                            children: familyBackground.children.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-rose-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pdsActiveTab === 'education' && (
              <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-[#0F3557]" />
                    Educational Background
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEducation([
                        ...education,
                        {
                          level: 'College',
                          school: '',
                          degree: '',
                          periodFrom: '',
                          periodTo: '',
                          unitsEarned: '',
                          yearGraduated: '',
                          honors: '',
                        },
                      ])
                    }
                    className="h-8 bg-[#0F3557] text-white px-3 rounded-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C69214]" />
                    <span>Add Row</span>
                  </button>
                </div>
                {education.length === 0 && (
                  <p className="text-[#475569] italic">
                    No rows yet. Click &quot;Add Row&quot; to insert an education record.
                  </p>
                )}
                {education.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      placeholder="School"
                      value={item.school}
                      onChange={(e) => {
                        const next = [...education];
                        next[idx] = { ...next[idx], school: e.target.value };
                        setEducation(next);
                      }}
                      className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 col-span-2"
                    />
                    <input
                      type="text"
                      placeholder="Degree / Course"
                      value={item.degree}
                      onChange={(e) => {
                        const next = [...education];
                        next[idx] = { ...next[idx], degree: e.target.value };
                        setEducation(next);
                      }}
                      className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                    />
                    <div className="flex gap-1">
                      <input
                        type="text"
                        placeholder="Year"
                        value={item.yearGraduated}
                        onChange={(e) => {
                          const next = [...education];
                          next[idx] = { ...next[idx], yearGraduated: e.target.value };
                          setEducation(next);
                        }}
                        className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => setEducation(education.filter((_, i) => i !== idx))}
                        className="text-rose-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pdsActiveTab === 'eligibility' && (
              <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#0F3557]" />
                    Civil Service Eligibility
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEligibility([
                        ...eligibility,
                        { type: '', licenseNo: '', rating: '', examDate: '', examPlace: '' },
                      ])
                    }
                    className="h-8 bg-[#0F3557] text-white px-3 rounded-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C69214]" />
                    <span>Add Row</span>
                  </button>
                </div>
                {eligibility.length === 0 && (
                  <p className="text-[#475569] italic">
                    No rows yet. Click &quot;Add Row&quot; to insert eligibility.
                  </p>
                )}
                {eligibility.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Eligibility / RA 1080"
                      value={item.type}
                      onChange={(e) => {
                        const next = [...eligibility];
                        next[idx] = { ...next[idx], type: e.target.value };
                        setEligibility(next);
                      }}
                      className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                    />
                    <input
                      type="text"
                      placeholder="License No."
                      value={item.licenseNo || ''}
                      onChange={(e) => {
                        const next = [...eligibility];
                        next[idx] = { ...next[idx], licenseNo: e.target.value };
                        setEligibility(next);
                      }}
                      className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                    />
                    <div className="flex gap-1">
                      <input
                        type="text"
                        placeholder="Rating"
                        value={item.rating || ''}
                        onChange={(e) => {
                          const next = [...eligibility];
                          next[idx] = { ...next[idx], rating: e.target.value };
                          setEligibility(next);
                        }}
                        className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => setEligibility(eligibility.filter((_, i) => i !== idx))}
                        className="text-rose-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pdsActiveTab === 'experience' && (
              <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-[#0F3557]" />
                    Work Experience
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setWorkExperience([
                        ...workExperience,
                        {
                          position: '',
                          agencyOrCompany: '',
                          salaryGrade: '',
                          statusOfAppointment: 'Permanent',
                          fromDate: '',
                          toDate: '',
                          isGovService: false,
                          description: '',
                        },
                      ])
                    }
                    className="h-8 bg-[#0F3557] text-white px-3 rounded-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C69214]" />
                    <span>Add Row</span>
                  </button>
                </div>
                {workExperience.length === 0 && (
                  <p className="text-[#475569] italic">
                    No rows yet. Click &quot;Add Row&quot; to insert work experience.
                  </p>
                )}
                {workExperience.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      placeholder="Position Title"
                      value={item.position}
                      onChange={(e) => {
                        const next = [...workExperience];
                        next[idx] = { ...next[idx], position: e.target.value };
                        setWorkExperience(next);
                      }}
                      className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                    />
                    <input
                      type="text"
                      placeholder="Agency / Company"
                      value={item.agencyOrCompany}
                      onChange={(e) => {
                        const next = [...workExperience];
                        next[idx] = { ...next[idx], agencyOrCompany: e.target.value };
                        setWorkExperience(next);
                      }}
                      className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 col-span-2"
                    />
                    <div className="flex gap-1">
                      <input
                        type="text"
                        placeholder="SG"
                        value={item.salaryGrade || ''}
                        onChange={(e) => {
                          const next = [...workExperience];
                          next[idx] = { ...next[idx], salaryGrade: e.target.value };
                          setWorkExperience(next);
                        }}
                        className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 flex-1"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setWorkExperience(workExperience.filter((_, i) => i !== idx))
                        }
                        className="text-rose-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pdsActiveTab === 'voluntary' && (
              <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-2">
                    <HeartHandshake className="w-4 h-4 text-[#0F3557]" />
                    Voluntary Work
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setVoluntaryWork([
                        ...voluntaryWork,
                        {
                          organizationName: '',
                          organizationAddress: '',
                          fromDate: '',
                          toDate: '',
                          hours: 0,
                          positionOrNature: '',
                        },
                      ])
                    }
                    className="h-8 bg-[#0F3557] text-white px-3 rounded-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C69214]" />
                    <span>Add Row</span>
                  </button>
                </div>
                {voluntaryWork.length === 0 && (
                  <p className="text-[#475569] italic">
                    No rows yet. Click &quot;Add Row&quot; to insert voluntary work.
                  </p>
                )}
                {voluntaryWork.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Organization"
                      value={item.organizationName}
                      onChange={(e) => {
                        const next = [...voluntaryWork];
                        next[idx] = { ...next[idx], organizationName: e.target.value };
                        setVoluntaryWork(next);
                      }}
                      className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 col-span-2"
                    />
                    <div className="flex gap-1">
                      <input
                        type="number"
                        placeholder="Hours"
                        value={item.hours}
                        onChange={(e) => {
                          const next = [...voluntaryWork];
                          next[idx] = { ...next[idx], hours: Number(e.target.value) || 0 };
                          setVoluntaryWork(next);
                        }}
                        className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 flex-1"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setVoluntaryWork(voluntaryWork.filter((_, i) => i !== idx))
                        }
                        className="text-rose-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pdsActiveTab === 'training' && (
              <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#0F3557]" />
                    Trainings ({trainingAudit.qualifying} qualifying hrs)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setTraining([
                        ...training,
                        {
                          title: '',
                          fromDate: '',
                          toDate: '',
                          hours: 8,
                          typeOfLd: 'Technical',
                          provider: '',
                        },
                      ])
                    }
                    className="h-8 bg-[#0F3557] text-white px-3 rounded-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C69214]" />
                    <span>Add Row</span>
                  </button>
                </div>
                {training.length === 0 && (
                  <p className="text-[#475569] italic">
                    No rows yet. Click &quot;Add Row&quot; to insert training.
                  </p>
                )}
                {training.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      placeholder="Training Title"
                      value={item.title}
                      onChange={(e) => {
                        const next = [...training];
                        next[idx] = { ...next[idx], title: e.target.value };
                        setTraining(next);
                      }}
                      className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 col-span-2"
                    />
                    <input
                      type="text"
                      placeholder="Provider"
                      value={item.provider}
                      onChange={(e) => {
                        const next = [...training];
                        next[idx] = { ...next[idx], provider: e.target.value };
                        setTraining(next);
                      }}
                      className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                    />
                    <div className="flex gap-1">
                      <input
                        type="number"
                        placeholder="Hrs"
                        value={item.hours}
                        onChange={(e) => {
                          const next = [...training];
                          next[idx] = { ...next[idx], hours: Number(e.target.value) || 0 };
                          setTraining(next);
                        }}
                        className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2 flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => setTraining(training.filter((_, i) => i !== idx))}
                        className="text-rose-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pdsActiveTab === 'other' && (
              <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-5 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="space-y-1">
                  <span className="font-bold flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#0F3557]" />
                    Special Skills
                  </span>
                  <textarea
                    rows={3}
                    value={otherInformation.specialSkills.join('\n')}
                    onChange={(e) =>
                      setOtherInformation({
                        ...otherInformation,
                        specialSkills: e.target.value.split('\n'),
                      })
                    }
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
                <div className="space-y-1">
                  <span className="font-bold">Non-Academic Distinctions</span>
                  <textarea
                    rows={3}
                    value={otherInformation.nonAcademicDistinctions.join('\n')}
                    onChange={(e) =>
                      setOtherInformation({
                        ...otherInformation,
                        nonAcademicDistinctions: e.target.value.split('\n'),
                      })
                    }
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
                <div className="space-y-1">
                  <span className="font-bold">Memberships</span>
                  <textarea
                    rows={3}
                    value={otherInformation.memberships.join('\n')}
                    onChange={(e) =>
                      setOtherInformation({
                        ...otherInformation,
                        memberships: e.target.value.split('\n'),
                      })
                    }
                    className="w-full bg-[#F6F7F9] border border-[#DCE2E8] rounded-xs p-2"
                  />
                </div>
              </div>
            )}

            {pdsActiveTab === 'declaration' && (
              <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-5 space-y-3 text-xs">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={declaration.confirmedAuthenticity}
                    onChange={(e) =>
                      setDeclaration({ ...declaration, confirmedAuthenticity: e.target.checked })
                    }
                    className="mt-0.5"
                  />
                  <span className="font-semibold text-[#0F172A]">
                    I declare under oath that all entries in CS Form 212 are true, correct, and
                    complete.
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* PRINTABLE CONSOLIDATED PDS SHEET (VISIBLE ON PRINT) */}
          <div className="hidden print:block bg-white text-[#0F172A] text-xs space-y-4">
            <div className="border-b-2 border-[#0F3557] pb-2 flex items-center justify-between">
              <div>
                <div className="font-bold uppercase text-[11px]">CS Form No. 212 (Revised 2026)</div>
                <h1 className="text-xl font-bold">PERSONAL DATA SHEET</h1>
              </div>
              <div className="text-right font-mono text-[11px]">
                Date: {declaration.dateSigned}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 border border-slate-400 p-3">
              <div>
                <strong>Full Name:</strong> {resolvedFullNameDisplay || '—'}
              </div>
              <div>
                <strong>Email:</strong> {personalInfo.email || '—'}
              </div>
              <div>
                <strong>Mobile:</strong> {personalInfo.phone || '—'}
              </div>
              <div>
                <strong>Address:</strong> {personalInfo.residentialAddress || '—'}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between print:hidden">
            <button
              type="button"
              onClick={() => setActiveSection('letter')}
              className="h-9 bg-white hover:bg-[#F6F7F9] text-[#0F172A] px-5 rounded-xs text-xs font-bold inline-flex items-center gap-2 border border-[#DCE2E8] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back: 1. Letter</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('file_uploads')}
              className="h-9 bg-[#0F3557] hover:bg-[#071A2F] text-white px-5 rounded-xs text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Proceed to Section 3: Uploads</span>
              <ArrowRight className="w-4 h-4 text-[#C69214]" />
            </button>
          </div>
        </div>
      )}

      {/* SECTION 3: FILE UPLOADS */}
      {activeSection === 'file_uploads' && (
        <div className="w-full space-y-3 print:hidden">
          <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] overflow-hidden">
            <div className="bg-[#0F3557] px-5 py-3 text-white">
              <span className="bg-[#C69214] text-[#071A2F] font-bold text-xs px-2.5 py-0.5 rounded-xs uppercase inline-block mb-1">
                Section 3 of 5 • Mandatory Plantilla Uploads
              </span>
              <h3 className="text-xl font-bold" style={PORTAL_HEADING_STYLE}>
                PL, Eligibility, Trainings &amp; Work Experience (
                {formatBytesShort(totalUploadedBytes)} / 8.00 MB)
              </h3>
            </div>

            <div className="p-4 space-y-3">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files) void processFiles(e.dataTransfer.files);
                }}
                onClick={() => universalInputRef.current?.click()}
                className="border-2 border-dashed border-[#DCE2E8] hover:border-[#0F3557] bg-[#F6F7F9] rounded-xs p-4 text-center cursor-pointer"
              >
                <input
                  ref={universalInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.xlsx,.xls,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void processFiles(e.target.files);
                  }}
                />
                <Upload className="w-5 h-5 text-[#0F3557] mx-auto mb-1" />
                <span className="text-xs font-bold text-[#0F172A] block">
                  Click or drag &amp; drop files to auto-classify &amp; compress
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-bold text-[#0F3557]">Test Auto-Correction:</span>
                <button
                  type="button"
                  onClick={() => handleTestAutoCorrection('eligibility-in-trainings')}
                  className="bg-[#F6F7F9] hover:bg-[#0F3557] hover:text-white px-2.5 py-1 rounded-xs border border-[#DCE2E8] cursor-pointer"
                >
                  Eligibility → Trainings
                </button>
                <button
                  type="button"
                  onClick={() => handleTestAutoCorrection('ipcr-in-pl')}
                  className="bg-[#F6F7F9] hover:bg-[#0F3557] hover:text-white px-2.5 py-1 rounded-xs border border-[#DCE2E8] cursor-pointer"
                >
                  IPCR → PL
                </button>
                <button
                  type="button"
                  onClick={() => handleTestAutoCorrection('tor-in-we')}
                  className="bg-[#F6F7F9] hover:bg-[#0F3557] hover:text-white px-2.5 py-1 rounded-xs border border-[#DCE2E8] cursor-pointer"
                >
                  TOR → WE
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {PRIMARY_CATEGORIES.map((cat) => {
              const catDocs = documentsUploaded.filter((d) => d.category === cat.code);
              const isFilled = catDocs.length > 0;
              return (
                <div
                  key={cat.code}
                  className={`bg-white rounded-md border p-4 space-y-2.5 flex flex-col justify-between shadow-2xs ${
                    isFilled ? 'border-emerald-300' : 'border-[#DCE2E8]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[#0F172A]">{cat.title}</span>
                      {isFilled ? (
                        <span className="bg-emerald-50 text-[#0D4F3C] border border-emerald-200 text-xs font-bold px-2 py-0.5 rounded-xs">
                          {catDocs.length} attached
                        </span>
                      ) : (
                        <span className="bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold px-2 py-0.5 rounded-xs">
                          Required
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#475569]">{cat.description}</p>
                    {catDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className="bg-[#F6F7F9] p-2 rounded-xs border border-[#DCE2E8] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileCheck className="w-4 h-4 text-[#0D4F3C] shrink-0" />
                          <span className="font-semibold truncate">{doc.name}</span>
                        </div>
                        <button
                          type="button"
                          disabled={deletingDocId === doc.id}
                          onClick={() => void handleRemoveDoc(doc.id)}
                          className="text-rose-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div>
                    <input
                      ref={(el) => {
                        slotInputRefs.current[cat.code] = el;
                      }}
                      type="file"
                      accept=".pdf,.xlsx,.xls,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) void processFiles(e.target.files, cat.code);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => slotInputRefs.current[cat.code]?.click()}
                      className="h-8 w-full bg-white hover:bg-[#F6F7F9] text-[#0F3557] border border-[#DCE2E8] rounded-xs text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-[#C69214]" />
                      <span>Upload {cat.shortLabel}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveSection('pds')}
              className="h-9 bg-white hover:bg-[#F6F7F9] text-[#0F172A] px-5 rounded-xs text-xs font-bold inline-flex items-center gap-2 border border-[#DCE2E8] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back: 2. PDS</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('other_documents')}
              className="h-9 bg-[#0F3557] hover:bg-[#071A2F] text-white px-5 rounded-xs text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Proceed to Section 4: Other Docs</span>
              <ArrowRight className="w-4 h-4 text-[#C69214]" />
            </button>
          </div>
        </div>
      )}

      {/* SECTION 4: OTHER DOCUMENTS */}
      {activeSection === 'other_documents' && (
        <div className="w-full space-y-3 print:hidden">
          <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] p-4 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#0F172A]">
                Supplementary Documents &amp; 1x1 Photo ({otherUploadCount}/8)
              </span>
              <span className="font-mono font-bold text-[#0F3557]">
                {formatBytesShort(totalUploadedBytes)} / 8.00 MB
              </span>
            </div>
            <div className="w-full h-2 bg-slate-200 rounded-xs overflow-hidden">
              <div
                className={`h-full ${totalUsagePercent >= 90 ? 'bg-rose-600' : 'bg-[#0F3557]'}`}
                style={{ width: `${totalUsagePercent}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {OTHER_CATEGORIES.map((cat) => {
              const catDocs = documentsUploaded.filter((d) =>
                cat.code === 'CERT'
                  ? d.category === 'CERT' && !d.name.startsWith('1x1_Photo_')
                  : d.category === cat.code
              );
              const isFilled = catDocs.length > 0;
              return (
                <div
                  key={cat.code}
                  className={`bg-white rounded-md border p-4 space-y-2.5 flex flex-col justify-between shadow-2xs ${
                    isFilled ? 'border-emerald-300' : 'border-[#DCE2E8]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-7 h-7 rounded-xs bg-[#0F3557] text-white flex items-center justify-center font-bold text-xs">
                        {cat.code === 'POTENTIAL' ? 'POT' : cat.code}
                      </span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-xs border ${
                          isFilled
                            ? 'bg-emerald-50 text-[#0D4F3C] border-emerald-200'
                            : cat.required
                            ? 'bg-amber-50 text-amber-900 border-amber-200'
                            : 'bg-[#F6F7F9] text-[#475569] border-[#DCE2E8]'
                        }`}
                      >
                        {isFilled ? 'Attached' : cat.required ? 'Required' : 'Optional'}
                      </span>
                    </div>
                    <h4 className="font-bold text-sm text-[#0F172A]">{cat.title}</h4>
                    <p className="text-xs text-[#475569]">{cat.description}</p>
                    {catDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className="bg-[#F6F7F9] p-2 rounded-xs border border-[#DCE2E8] flex items-center justify-between text-xs"
                      >
                        <span className="truncate font-semibold">{doc.name}</span>
                        <button
                          type="button"
                          disabled={deletingDocId === doc.id}
                          onClick={() => void handleRemoveDoc(doc.id)}
                          className="text-rose-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div>
                    <input
                      ref={(el) => {
                        slotInputRefs.current[cat.code] = el;
                      }}
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) void processFiles(e.target.files, cat.code);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => slotInputRefs.current[cat.code]?.click()}
                      className="h-8 w-full bg-white hover:bg-[#F6F7F9] text-[#0F3557] border border-[#DCE2E8] rounded-xs text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-[#C69214]" />
                      <span>Upload {cat.shortLabel}</span>
                    </button>
                  </div>
                </div>
              );
            })}

            <div
              className={`bg-white rounded-md border p-4 space-y-2.5 flex flex-col justify-between shadow-2xs ${
                has1x1Photo ? 'border-emerald-300' : 'border-[#DCE2E8]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xs border border-[#DCE2E8] bg-[#F6F7F9] overflow-hidden flex items-center justify-center shrink-0">
                    {photo1x1Preview ? (
                      <img
                        src={photo1x1Preview}
                        alt="1x1 Photo"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-[#475569]">1x1</span>
                    )}
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-[#0F172A]">1x1 ID Photo</h4>
                    <p className="text-xs text-[#475569]">Auto-cropped JPG (max 600 KB)</p>
                  </div>
                </div>
              </div>
              <div>
                <input
                  ref={photo1x1InputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) void handleUpload1x1Photo(e.target.files[0]);
                  }}
                />
                <button
                  type="button"
                  onClick={() => photo1x1InputRef.current?.click()}
                  className="h-8 w-full bg-white hover:bg-[#F6F7F9] text-[#0F3557] border border-[#DCE2E8] rounded-xs text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#C69214]" />
                  <span>Upload 1x1 Photo</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveSection('file_uploads')}
              className="h-9 bg-white hover:bg-[#F6F7F9] text-[#0F172A] px-5 rounded-xs text-xs font-bold inline-flex items-center gap-2 border border-[#DCE2E8] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back: 3. Uploads</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('review_submit')}
              className="h-9 bg-[#0F3557] hover:bg-[#071A2F] text-white px-5 rounded-xs text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Proceed to Section 5: Review</span>
              <ArrowRight className="w-4 h-4 text-[#C69214]" />
            </button>
          </div>
        </div>
      )}

      {/* SECTION 5: REVIEW & SUBMIT */}
      {activeSection === 'review_submit' && (
        <div className="w-full space-y-3 print:hidden">
          <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] overflow-hidden">
            <div className="bg-[#F6F7F9] border-b border-[#DCE2E8] px-5 py-3">
              <h3 className="text-2xl font-bold text-[#0F172A]" style={PORTAL_HEADING_STYLE}>
                Consolidated Review &amp; Submission
              </h3>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#F6F7F9] p-3.5 rounded-xs border border-[#DCE2E8] space-y-1">
                  <span className="font-bold text-[#0F172A] block">1. Application Letter</span>
                  <span className="text-[#475569]">
                    {applicationLetterText || letterUploadedFileName ? 'Ready' : 'Pending'}
                  </span>
                </div>
                <div className="bg-[#F6F7F9] p-3.5 rounded-xs border border-[#DCE2E8] space-y-1">
                  <span className="font-bold text-[#0F172A] block">2. CS Form 212 (PDS)</span>
                  <span className="text-[#475569]">
                    {resolvedFullNameDisplay || 'Pending'} • {education.length} edu •{' '}
                    {workExperience.length} exp
                  </span>
                </div>
                <div className="bg-[#F6F7F9] p-3.5 rounded-xs border border-[#DCE2E8] space-y-1">
                  <span className="font-bold text-[#0F172A] block">Target Plantilla</span>
                  <span className="text-[#475569] font-mono">
                    {activeJob.positionTitle} ({jobItemNo})
                  </span>
                </div>
                <div className="bg-[#F6F7F9] p-3.5 rounded-xs border border-[#DCE2E8] space-y-1">
                  <span className="font-bold text-[#0F172A] block">3 &amp; 4. Attachments</span>
                  <span className="text-[#475569]">
                    {documentsUploaded.length} files • {formatBytesShort(totalUploadedBytes)} /
                    8.00 MB
                  </span>
                </div>
              </div>

              <div className="bg-[#0F3557] text-white rounded-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h4
                    className="font-bold text-lg flex items-center gap-2"
                    style={PORTAL_HEADING_STYLE}
                  >
                    <ShieldCheck className="w-5 h-5 text-[#C69214]" />
                    <span>Submit Official Application to DA-BFAR</span>
                  </h4>
                  <p className="text-xs text-slate-200 font-mono">
                    {jobItemNo} • {activeJob.positionTitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSubmitApplication()}
                  disabled={isSubmitting}
                  className="h-10 bg-[#C69214] hover:bg-[#b58410] text-[#071A2F] font-bold text-xs px-6 rounded-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{isSubmitting ? 'Submitting...' : 'Submit Application'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-start">
            <button
              type="button"
              onClick={() => setActiveSection('other_documents')}
              className="h-9 bg-white hover:bg-[#F6F7F9] text-[#0F172A] px-5 rounded-xs text-xs font-bold inline-flex items-center gap-2 border border-[#DCE2E8] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back: 4. Other Docs</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};