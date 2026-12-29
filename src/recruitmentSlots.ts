export type UploadSection = 1 | 2 | 3 | 4;

export type RecruitmentSlotKey =
  // Section 1: Application Letter
  | "application_letter"
  // Section 2: CS Form 212 (PDS)
  | "pds_file"
  // Section 3: Mandatory Plantilla Uploads (0/4)
  | "plantilla_letter_pds"
  | "eligibility"
  | "trainings"
  | "work_experience"
  // Section 4: Supplementary Documents & 1x1 Photo (0/8)
  | "tor"
  | "diploma"
  | "registration_prc"
  | "certificates"
  | "sworn_statements"
  | "pcr_ipcr"
  | "potential"
  | "photo_1x1";

export interface SlotRule {
  section: UploadSection;
  label: string;
  maxBytes: number;
  allowedMimeTypes: string[];
  required: boolean;
}

const MB = 1024 * 1024;
const KB = 1024;

export const RECRUITMENT_SLOTS: Record<RecruitmentSlotKey, SlotRule> = {
  application_letter: {
    section: 1,
    label: "Application Letter PDF",
    maxBytes: 2.5 * MB,
    allowedMimeTypes: ["application/pdf"],
    required: true,
  },
  pds_file: {
    section: 2,
    label: "CS Form 212 (PDS)",
    maxBytes: 5 * MB,
    allowedMimeTypes: [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
    ],
    required: true,
  },
  plantilla_letter_pds: {
    section: 3,
    label: "Plantilla Application Letter & PDS",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf"],
    required: true,
  },
  eligibility: {
    section: 3,
    label: "Certificate of Eligibility / PRC Rating",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
    required: true,
  },
  trainings: {
    section: 3,
    label: "Relevant Training & L&D Certificates",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
    required: true,
  },
  work_experience: {
    section: 3,
    label: "Work Experience Sheet & Service Record / COE",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
    required: true,
  },
  tor: {
    section: 4,
    label: "Transcript of Records (TOR)",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf"],
    required: true,
  },
  diploma: {
    section: 4,
    label: "College / Post-Graduate Diploma",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf"],
    required: true,
  },
  registration_prc: {
    section: 4,
    label: "PRC License / Registration ID",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
    required: true,
  },
  certificates: {
    section: 4,
    label: "Certificates of Academic Honors / Awards",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
    required: false,
  },
  sworn_statements: {
    section: 4,
    label: "Sworn Statements / Omnibus Affidavit",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf"],
    required: true,
  },
  pcr_ipcr: {
    section: 4,
    label: "Performance Commitment & Review (PCR / IPCR)",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf"],
    required: true,
  },
  potential: {
    section: 4,
    label: "Potential / Competency Evaluation Documents",
    maxBytes: 8 * MB,
    allowedMimeTypes: ["application/pdf"],
    required: true,
  },
  photo_1x1: {
    section: 4,
    label: "1x1 ID Photo",
    maxBytes: 600 * KB,
    allowedMimeTypes: ["image/jpeg"],
    required: true,
  },
};