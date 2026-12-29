import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "./lib/firebase";
import {
  RECRUITMENT_SLOTS,
  RecruitmentSlotKey,
  UploadSection,
} from "./recruitmentSlots";

const SUPABASE_BUCKET = "recruitment-docs";

let supabaseClient: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!supabaseClient) {
    const url = import.meta.env.VITE_SUPABASE_URL as string;
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
    if (!url || !anonKey) {
      throw new Error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.");
    }
    supabaseClient = createClient(url, anonKey);
  }
  return supabaseClient;
}

export interface AttachmentMetadata {
  slotKey: RecruitmentSlotKey;
  section: UploadSection;
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  provider: "supabase-storage";
  bucket: string;
  storagePath: string;
  publicUrl: string;
  applicantUid: string;
  updatedAt?: unknown;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function validateFile(slotKey: RecruitmentSlotKey, file: File): void {
  const rule = RECRUITMENT_SLOTS[slotKey];
  if (!rule.allowedMimeTypes.includes(file.type)) {
    throw new Error(
      `Invalid file type para sa ${rule.label}. Tinatanggap: ${rule.allowedMimeTypes.join(", ")}`
    );
  }
  if (file.size > rule.maxBytes) {
    const maxMb = (rule.maxBytes / (1024 * 1024)).toFixed(1);
    throw new Error(`Lampas sa limit (${maxMb} MB) ang ${rule.label}.`);
  }
}

export async function uploadRecruitmentDoc(params: {
  applicationId: string;
  applicantUid: string;
  slotKey: RecruitmentSlotKey;
  file: File;
}): Promise<AttachmentMetadata> {
  const { applicationId, applicantUid, slotKey, file } = params;
  validateFile(slotKey, file);

  const rule = RECRUITMENT_SLOTS[slotKey];
  const supabase = getSupabase();
  const safeName = sanitizeFileName(file.name);
  const storagePath = `applications/${applicantUid}/${applicationId}/${slotKey}/${Date.now()}_${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Supabase upload failed (${slotKey}): ${uploadError.message}`);
  }

  const { data: urlData } = supabase.storage
    .from(SUPABASE_BUCKET)
    .getPublicUrl(storagePath);

  const metadata: AttachmentMetadata = {
    slotKey,
    section: rule.section,
    label: rule.label,
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    provider: "supabase-storage",
    bucket: SUPABASE_BUCKET,
    storagePath,
    publicUrl: urlData.publicUrl,
    applicantUid,
  };

  const metaRef = doc(db, "applications", applicationId, "attachments", slotKey);
  await setDoc(metaRef, { ...metadata, updatedAt: serverTimestamp() }, { merge: true });
  await syncSectionCounters(applicationId);

  return metadata;
}

export async function getSignedAttachmentUrl(
  storagePath: string,
  expiresInSeconds = 3600
): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Failed to generate signed URL.");
  }
  return data.signedUrl;
}

export async function getApplicationAttachments(
  applicationId: string
): Promise<Partial<Record<RecruitmentSlotKey, AttachmentMetadata>>> {
  const colRef = collection(db, "applications", applicationId, "attachments");
  const snap = await getDocs(colRef);
  const result: Partial<Record<RecruitmentSlotKey, AttachmentMetadata>> = {};

  snap.forEach((d) => {
    const data = d.data() as AttachmentMetadata;
    result[data.slotKey] = data;
  });

  return result;
}

export async function removeRecruitmentDoc(params: {
  applicationId: string;
  slotKey: RecruitmentSlotKey;
  storagePath: string;
}): Promise<void> {
  const { applicationId, slotKey, storagePath } = params;
  const supabase = getSupabase();

  const { error } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .remove([storagePath]);

  if (error) {
    throw new Error(`Failed to remove file from Supabase: ${error.message}`);
  }

  await deleteDoc(doc(db, "applications", applicationId, "attachments", slotKey));
  await syncSectionCounters(applicationId);
}

export async function syncSectionCounters(applicationId: string): Promise<void> {
  const attachments = await getApplicationAttachments(applicationId);
  const values = Object.values(attachments).filter(
    (x): x is AttachmentMetadata => Boolean(x)
  );

  const section3Count = values.filter((x) => x.section === 3).length;
  const section4Count = values.filter((x) => x.section === 4).length;
  const totalBytes = values.reduce((sum, x) => sum + x.sizeBytes, 0);

  await setDoc(
    doc(db, "applications", applicationId),
    {
      uploadSummary: {
        hasLetter: Boolean(attachments.application_letter),
        hasPds: Boolean(attachments.pds_file),
        section3Count,
        section4Count,
        totalBytes,
      },
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}