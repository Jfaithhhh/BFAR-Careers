import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ApplicationRecord } from '../types';
import { subscribeToSingleApplication } from '../lib/firestoreService';
import {
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  GraduationCap,
  Briefcase,
  Award,
  Sparkles,
  Copy,
  Check,
  AlertTriangle,
  BadgeCheck,
  Radio,
  UserCheck,
  FileCheck2,
  ShieldCheck,
} from 'lucide-react';

interface ApplicationTrackerProps {
  initialTrackingCode?: string;
  recentApplications?: ApplicationRecord[];
}

const PORTAL_SANS_STYLE: React.CSSProperties = {
  fontFamily: "'DM Sans', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

const PORTAL_HEADING_STYLE: React.CSSProperties = {
  fontFamily: "'Cormorant Garamond', Georgia, serif",
};

export const ApplicationTracker: React.FC<ApplicationTrackerProps> = ({
  initialTrackingCode = '',
  recentApplications = [],
}) => {
  const [trackingInput, setTrackingInput] = useState(initialTrackingCode);
  const [currentApp, setCurrentApp] = useState<ApplicationRecord | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isLiveConnected, setIsLiveConnected] = useState(false);

  const unsubscribeRef = useRef<(() => void) | null>(null);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const notFoundTimerRef = useRef<number | null>(null);
  const recentAppsRef = useRef(recentApplications);

  useEffect(() => {
    recentAppsRef.current = recentApplications;
  }, [recentApplications]);

  const clearTimersAndSubscription = useCallback(() => {
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }
    if (notFoundTimerRef.current !== null) {
      window.clearTimeout(notFoundTimerRef.current);
      notFoundTimerRef.current = null;
    }
  }, []);

  const trackApplicationWithRealtime = useCallback(
    async (code: string) => {
      const cleanCode = code.trim().toUpperCase();
      if (!cleanCode) return;

      const currentRequestId = ++requestIdRef.current;
      clearTimersAndSubscription();

      setIsLoading(true);
      setErrorMessage(null);
      setIsLiveConnected(false);

      let matchedInitialApp: ApplicationRecord | null =
        recentAppsRef.current.find(
          (a) =>
            a.trackingCode?.toUpperCase() === cleanCode ||
            a.id?.toUpperCase() === cleanCode
        ) || null;

      if (matchedInitialApp) {
        setCurrentApp(matchedInitialApp);
      }

      try {
        const res = await fetch(
          `/api/applications/track/${encodeURIComponent(cleanCode)}`
        );
        if (res.ok) {
          const json = await res.json();
          if (currentRequestId !== requestIdRef.current) return;

          if (json?.success && json?.data) {
            matchedInitialApp = json.data;
            setCurrentApp(json.data);
            setErrorMessage(null);
          }
        }
      } catch {
        // Optional API route may not exist on static hosting; fall through to Firestore
      }

      if (currentRequestId !== requestIdRef.current) return;

      let receivedFirestoreSnapshot = false;

      try {
        const unsub = subscribeToSingleApplication(cleanCode, (updatedApp) => {
          if (currentRequestId !== requestIdRef.current) return;
          receivedFirestoreSnapshot = true;

          if (notFoundTimerRef.current !== null) {
            window.clearTimeout(notFoundTimerRef.current);
            notFoundTimerRef.current = null;
          }

          if (updatedApp) {
            matchedInitialApp = updatedApp;
            setCurrentApp((prev) => ({
              ...(prev || ({} as ApplicationRecord)),
              ...updatedApp,
            }));
            setIsLiveConnected(true);
            setErrorMessage(null);
            setIsLoading(false);
          } else if (!matchedInitialApp) {
            setCurrentApp(null);
            setErrorMessage(
              'No application record found for this tracking number. Please verify the reference code and try again.'
            );
            setIsLoading(false);
          }
        });

        if (currentRequestId !== requestIdRef.current) {
          if (typeof unsub === 'function') unsub();
          return;
        }

        unsubscribeRef.current = typeof unsub === 'function' ? unsub : null;
        setIsLiveConnected(true);

        notFoundTimerRef.current = window.setTimeout(() => {
          if (currentRequestId !== requestIdRef.current) return;
          setIsLoading(false);
          if (!receivedFirestoreSnapshot && !matchedInitialApp) {
            setCurrentApp(null);
            setErrorMessage(
              'No application record found for this tracking number. Please check your reference code.'
            );
          }
        }, 3500);
      } catch (err) {
        if (currentRequestId === requestIdRef.current) {
          console.warn('Could not connect real-time Firestore listener:', err);
          setIsLiveConnected(false);
          setIsLoading(false);
          if (!matchedInitialApp) {
            setCurrentApp(null);
            setErrorMessage(
              'No application record found for this tracking number.'
            );
          }
        }
      }
    },
    [clearTimersAndSubscription]
  );

  useEffect(() => {
    const codeToTrack =
      initialTrackingCode ||
      (recentAppsRef.current.length > 0 ? recentAppsRef.current[0].trackingCode : '');

    if (codeToTrack) {
      setTrackingInput(codeToTrack);
      trackApplicationWithRealtime(codeToTrack);
    }

    return () => {
      requestIdRef.current += 1;
      clearTimersAndSubscription();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, [initialTrackingCode, trackApplicationWithRealtime, clearTimersAndSubscription]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    trackApplicationWithRealtime(trackingInput);
  };

  const handleCopyCode = async () => {
    if (!currentApp?.trackingCode) return;

    const triggerCopiedFeedback = () => {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    };

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(currentApp.trackingCode);
        triggerCopiedFeedback();
        return;
      }
    } catch {
      // Fallback to execCommand if Clipboard API is restricted
    }

    try {
      const textArea = document.createElement('textarea');
      textArea.value = currentApp.trackingCode;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      if (successful) {
        triggerCopiedFeedback();
      } else {
        setErrorMessage('Unable to copy reference number automatically.');
      }
    } catch {
      setErrorMessage('Unable to copy reference number automatically.');
    }
  };

  const timelineSteps = Array.isArray(currentApp?.statusTimeline)
    ? currentApp.statusTimeline
    : [];
  const attachedDocs = Array.isArray(currentApp?.documentsUploaded)
    ? currentApp.documentsUploaded
    : [];
  const appStatus = currentApp?.status || 'Submitted';

  return (
    <div
      className="w-full space-y-4 text-xs leading-normal font-normal tabular-nums text-slate-900"
      style={PORTAL_SANS_STYLE}
    >
      {/* Search Header */}
      <div className="w-full bg-white rounded-md shadow-2xs border border-slate-200 overflow-hidden">
        <div className="bg-[#024794] text-white px-5 py-4 border-b-2 border-[#C69214] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 bg-white/10 text-sky-100 border border-white/20 text-[10px] font-bold px-2.5 py-0.5 rounded-xs uppercase tracking-wider">
              <Radio className="w-3 h-3 text-emerald-300 animate-pulse" />
              <span>Official Application Tracker &bull; Real-Time Database</span>
            </div>
            <h2
              className="text-lg sm:text-xl font-bold text-white tracking-wide leading-snug"
              style={PORTAL_HEADING_STYLE}
            >
              Track Your Plantilla Application Status
            </h2>
            <p className="text-[11px] leading-relaxed font-normal text-sky-100 max-w-2xl">
              Enter your official BFAR Application Reference Number (e.g.{' '}
              <strong className="font-mono font-bold text-amber-300">
                BFAR-2026-894210
              </strong>
              ) to monitor real-time document verification, AI pre-screening advisory evaluation, and
              HRMPSB deliberation updates.
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-slate-50/70 space-y-3">
          <form
            onSubmit={handleSearch}
            className="max-w-xl mx-auto flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="e.g. BFAR-2026-894210"
                value={trackingInput}
                onChange={(e) => setTrackingInput(e.target.value)}
                className="w-full h-9 bg-white border border-slate-300 rounded-xs pl-9 pr-3 text-xs font-mono font-bold uppercase tracking-wider text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#024794]"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            </div>
            <button
              type="submit"
              disabled={isLoading || !trackingInput.trim()}
              className="h-9 bg-[#024794] hover:bg-[#033b7a] disabled:opacity-50 text-white px-4 rounded-xs text-xs font-bold shadow-2xs transition-colors cursor-pointer shrink-0"
            >
              {isLoading ? 'Checking...' : 'Check Status'}
            </button>
          </form>

          {recentApplications.length > 0 ? (
            <div className="max-w-xl mx-auto pt-0.5 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
              <span className="text-slate-600 font-bold">Recent Submissions:</span>
              {recentApplications.slice(0, 3).map((app) => (
                <button
                  key={app.id || app.trackingCode}
                  type="button"
                  onClick={() => {
                    setTrackingInput(app.trackingCode);
                    trackApplicationWithRealtime(app.trackingCode);
                  }}
                  className={`font-mono text-[11px] font-bold px-2.5 py-1 rounded-xs border transition-colors cursor-pointer ${
                    trackingInput.trim().toUpperCase() === app.trackingCode.toUpperCase()
                      ? 'bg-[#024794] text-white border-[#024794]'
                      : 'bg-white hover:bg-slate-100 text-[#024794] border-slate-300'
                  }`}
                >
                  {app.trackingCode} {app.applicantType === 'internal' && '(Internal)'}
                </button>
              ))}
            </div>
          ) : (
            <div className="max-w-xl mx-auto pt-0.5 text-center text-[11px] text-slate-600 font-normal">
              <span>You have not submitted any applications in this session yet.</span>
            </div>
          )}
        </div>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="w-full bg-rose-50 border border-rose-200 border-l-4 border-l-rose-600 rounded-md p-3.5 flex items-center gap-3 text-rose-900 text-xs leading-relaxed shadow-2xs">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <div className="flex-1">
            <strong className="font-bold block text-rose-950">Application Not Found</strong>
            <span className="font-normal">{errorMessage}</span>
          </div>
        </div>
      )}

      {/* Empty / Initial Instructions Card */}
      {!currentApp && !errorMessage && !isLoading && (
        <div className="w-full bg-white rounded-md shadow-2xs border border-slate-200 p-8 sm:p-10 text-center space-y-3">
          <div className="w-11 h-11 bg-sky-50 border border-blue-200 text-[#024794] rounded-xs flex items-center justify-center mx-auto">
            <Search className="w-5 h-5 text-[#024794]" />
          </div>
          <div className="max-w-lg mx-auto space-y-1">
            <h3
              className="text-base sm:text-lg font-bold text-slate-900 leading-snug"
              style={PORTAL_HEADING_STYLE}
            >
              Track Your Application Status
            </h3>
            <p className="text-[11px] leading-relaxed font-normal text-slate-600">
              Enter your BFAR Application Reference Number (e.g.{' '}
              <span className="font-mono text-[#024794] font-bold">BFAR-2026-XXXXXX</span>) in
              the search box above to view your real-time CSC milestone progress, document audit,
              and AI qualification assessment.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-800 bg-slate-50 px-3 py-1.5 rounded-xs border border-slate-200">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            <span>Connected to DA-BFAR Firestore Live Database</span>
          </div>
        </div>
      )}

      {/* Application Details Card */}
      {currentApp && (
        <div className="w-full space-y-4">
          <div className="w-full bg-white rounded-md shadow-2xs border border-slate-200 overflow-hidden">
            {/* Header Status Bar */}
            <div className="bg-[#024794] text-white px-4 py-3.5 border-b-2 border-[#C69214] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs sm:text-sm font-bold text-amber-300">
                    {currentApp.trackingCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="text-sky-100 hover:text-white p-1 rounded-xs hover:bg-white/10 transition-colors cursor-pointer"
                    title="Copy Reference Number"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {isLiveConnected && (
                    <span className="inline-flex items-center gap-1.5 bg-emerald-500/20 text-emerald-200 border border-emerald-300/30 text-[10px] font-bold px-2 py-0.5 rounded-xs uppercase tracking-wider">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                      <span>Real-Time Sync Active</span>
                    </span>
                  )}
                </div>
                <h3
                  className="text-base sm:text-lg font-bold text-white mt-0.5 leading-snug tracking-wide"
                  style={PORTAL_HEADING_STYLE}
                >
                  {currentApp.positionTitle || 'Plantilla Position'}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-sky-100 mt-0.5 font-normal">
                  <span>
                    Plantilla Item:{' '}
                    <strong className="font-mono font-bold text-white">
                      {currentApp.plantillaItemNo || 'N/A'}
                    </strong>
                  </span>
                  {currentApp.region && (
                    <>
                      <span>&bull;</span>
                      <span>Region: {currentApp.region}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {currentApp.applicantType === 'internal' && (
                    <span className="bg-white/15 text-white border border-white/25 text-[10px] font-bold px-2 py-0.5 rounded-xs flex items-center gap-1 uppercase">
                      <UserCheck className="w-3 h-3 text-amber-300" />
                      <span>BFAR Internal Track</span>
                    </span>
                  )}
                  <span
                    className={`font-bold text-[10px] px-2.5 py-1 rounded-xs uppercase tracking-wider shadow-2xs ${
                      appStatus === 'Rejected' || appStatus === 'Regret / Not Qualified'
                        ? 'bg-rose-600 text-white'
                        : appStatus.includes('Qualified')
                        ? 'bg-emerald-700 text-white'
                        : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {appStatus}
                  </span>
                </div>
                {currentApp.submissionDate && (
                  <span className="text-[11px] text-sky-100 font-normal">
                    Submitted: {currentApp.submissionDate}
                  </span>
                )}
              </div>
            </div>

            {/* Internal BFAR Employee Metadata Banner */}
            {currentApp.applicantType === 'internal' && (
              <div className="bg-sky-50/70 border-b border-slate-200 px-4 py-3 text-xs text-slate-900 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-xs bg-[#024794] text-white flex items-center justify-center shrink-0">
                    <UserCheck className="w-3.5 h-3.5 text-amber-300" />
                  </div>
                  <div>
                    <span className="font-bold text-xs block text-[#024794]">
                      DA-BFAR Personnel Internal Promotional Docket
                    </span>
                    <span className="text-[11px] text-slate-600 font-normal">
                      Employee ID:{' '}
                      <strong className="font-mono font-bold text-slate-900">
                        {currentApp.bfarEmployeeId || 'BFAR-EMP-VERIFIED'}
                      </strong>{' '}
                      &bull; Track:{' '}
                      <strong className="font-bold text-slate-900">
                        {currentApp.promotionTrack || 'Promotion'}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {currentApp.currentSalaryGrade !== undefined && (
                    <span className="bg-white px-2 py-0.5 rounded-xs border border-slate-300 font-bold text-[#024794]">
                      Current Grade: SG {currentApp.currentSalaryGrade}
                    </span>
                  )}
                  {currentApp.yearsInBfar !== undefined && (
                    <span className="bg-white px-2 py-0.5 rounded-xs border border-slate-300 font-semibold text-slate-800">
                      Service: {currentApp.yearsInBfar} Years
                    </span>
                  )}
                  {currentApp.latestIpcrRating !== undefined && (
                    <span className="bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded-xs border border-emerald-200 font-bold flex items-center gap-1">
                      <BadgeCheck className="w-3 h-3 text-emerald-700" />
                      <span>
                        IPCR Rating: {Number(currentApp.latestIpcrRating).toFixed(2)}/5.00
                      </span>
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Rejection / Non-Selection Advisory Notice */}
            {(appStatus === 'Rejected' || appStatus === 'Regret / Not Qualified') && (
              <div className="bg-rose-50 border-b border-rose-200 px-4 py-3 text-xs leading-relaxed text-rose-900 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <strong className="block font-bold text-rose-950">
                    Notice of Disqualification / Non-Compliance
                  </strong>
                  <p className="text-rose-800 font-normal">
                    {currentApp.adminRemarks ||
                      'The applicant does not meet the minimum Civil Service Qualification Standards or mandatory documentary requirements for this Plantilla position.'}
                  </p>
                </div>
              </div>
            )}

            {/* Candidate Info Grid */}
            <div className="p-4 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs leading-relaxed bg-white">
              <div>
                <span className="text-slate-500 block uppercase font-bold text-[10px] tracking-wider">
                  Applicant Name:
                </span>
                <strong className="text-slate-900 font-bold text-sm block mt-0.5">
                  {currentApp.personalInfo?.fullName || 'Applicant'}
                </strong>
                {currentApp.personalInfo?.civilStatus && (
                  <span className="text-slate-600 text-[11px] font-normal">
                    {currentApp.personalInfo.civilStatus}
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-500 block uppercase font-bold text-[10px] tracking-wider">
                  Contact Details:
                </span>
                <span className="text-slate-900 block mt-0.5 font-semibold text-xs">
                  {currentApp.personalInfo?.email || 'N/A'}
                </span>
                {currentApp.personalInfo?.phone && (
                  <span className="text-slate-600 font-mono text-[11px] font-normal">
                    {currentApp.personalInfo.phone}
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-500 block uppercase font-bold text-[10px] tracking-wider">
                  Residential Address:
                </span>
                <span className="text-slate-800 block mt-0.5 line-clamp-2 text-[11px] font-normal">
                  {currentApp.personalInfo?.residentialAddress || 'Not specified'}
                </span>
              </div>
            </div>

            {/* 5-STAGE MILESTONE PIPELINE TRACKER */}
            <div className="p-4 sm:p-5 bg-slate-50/70">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                <h4
                  className="font-bold text-sm sm:text-base text-slate-900 flex items-center gap-2 leading-snug"
                  style={PORTAL_HEADING_STYLE}
                >
                  <Clock className="w-4 h-4 text-[#024794]" />
                  <span>Civil Service Recruitment &amp; Selection Milestone Pipeline</span>
                </h4>
                <span className="text-[11px] text-slate-600 font-semibold">
                  DA-BFAR Merit Selection Plan (MSP)
                </span>
              </div>

              {timelineSteps.length === 0 ? (
                <div className="bg-white p-3.5 rounded-xs border border-slate-200 text-[11px] text-slate-600">
                  Application logged under status <strong className="text-slate-900">{appStatus}</strong>.
                  Milestone updates will appear here automatically once HRMD begins docket
                  verification.
                </div>
              ) : (
                <div className="relative pl-6 sm:pl-8 space-y-4 before:absolute before:left-2.5 sm:before:left-3.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-300">
                  {timelineSteps.map((step, idx) => {
                    const isDone = step.isCompleted;
                    const isCur = step.isCurrent;

                    return (
                      <div key={idx} className="relative group">
                        <div
                          className={`absolute -left-6 sm:-left-8 top-0.5 w-5 h-5 sm:w-6 sm:h-6 rounded-xs flex items-center justify-center font-bold text-[11px] transition-all ${
                            isDone
                              ? 'bg-emerald-700 text-white'
                              : isCur
                              ? 'bg-[#024794] text-white ring-2 ring-blue-200'
                              : 'bg-white border border-slate-300 text-slate-600'
                          }`}
                        >
                          {isDone ? (
                            <Check className="w-3 h-3 text-white" />
                          ) : (
                            <span>{idx + 1}</span>
                          )}
                        </div>

                        <div className="bg-white p-3 rounded-xs border border-slate-200 shadow-2xs space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h5
                              className={`font-bold text-xs ${
                                isCur
                                  ? 'text-[#024794]'
                                  : isDone
                                  ? 'text-slate-900'
                                  : 'text-slate-600'
                              }`}
                            >
                              {step.step}
                            </h5>
                            <div className="flex items-center gap-2">
                              {isCur && (
                                <span className="bg-amber-50 text-amber-950 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-xs uppercase tracking-wider">
                                  In Progress
                                </span>
                              )}
                              {step.date && (
                                <span className="text-[11px] text-slate-600 font-mono font-normal">
                                  {step.date}
                                </span>
                              )}
                            </div>
                          </div>

                          {step.notes && (
                            <p className="text-[11px] leading-relaxed font-normal text-slate-600">
                              {step.notes}
                            </p>
                          )}
                          {step.by && (
                            <div className="text-[11px] text-slate-600 pt-0.5 font-normal">
                              Evaluated by:{' '}
                              <strong className="font-bold text-slate-900">{step.by}</strong>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* GEMINI AI AUTOMATED QUALIFICATION STANDARDS (QS) ADVISORY EVALUATION */}
          {currentApp.aiScreening && (
            <div className="w-full bg-white rounded-md shadow-2xs border border-slate-200 overflow-hidden space-y-3">
              <div className="bg-[#024794] text-white px-4 py-3 border-b-2 border-[#C69214] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-xs bg-white/15 flex items-center justify-center shrink-0">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  </div>
                  <div>
                    <h4
                      className="font-bold text-sm sm:text-base text-white leading-snug"
                      style={PORTAL_HEADING_STYLE}
                    >
                      Automated Qualification Standards (QS) Fit Evaluation
                    </h4>
                    <span className="text-[11px] text-sky-100 font-normal">
                      Powered by Gemini AI Engine &bull; Generated at submission
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-sky-100 font-semibold">QS Fit Score:</span>
                  <span className="bg-amber-400 text-slate-950 font-bold text-xs px-2.5 py-0.5 rounded-xs shadow-2xs">
                    {currentApp.aiScreening.overallScore} / 100
                  </span>
                </div>
              </div>

              {/* MANDATORY LEGAL & CSC ADVISORY DISCLAIMER */}
              <div className="px-4 pt-1">
                <div className="bg-amber-50/80 border border-amber-300 rounded-xs p-3 flex items-start gap-2 text-[11px] leading-relaxed text-slate-900">
                  <AlertTriangle className="w-4 h-4 text-[#C69214] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <strong className="font-bold block text-slate-950">
                      Notice of Advisory Status:
                    </strong>
                    <span className="font-normal text-slate-700">
                      This AI-generated evaluation represents an automated preliminary
                      pre-screening recommendation based strictly on CSC Qualification Standards (QS).{' '}
                      <strong className="font-bold text-slate-900">
                        It is NOT a final or binding hiring decision.
                      </strong>{' '}
                      Official review, comparative ranking, and final hiring recommendations remain
                      exclusively under the authority of the DA-BFAR Human Resource Merit Promotion
                      and Selection Board (HRMPSB) and the National Director.
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-xs p-3 space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Initial Advisory Recommendation:
                  </span>
                  <div className="font-bold text-slate-900 text-xs sm:text-sm">
                    {currentApp.aiScreening.summaryRecommendation}
                  </div>
                  {currentApp.aiScreening.recommendedStatus && (
                    <div className="text-[11px] text-slate-600 pt-0.5 font-normal">
                      Recommended Preliminary Status:{' '}
                      <strong className="font-bold text-[#024794]">
                        {currentApp.aiScreening.recommendedStatus}
                      </strong>
                    </div>
                  )}
                </div>

                {currentApp.aiScreening.qsCompliance && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {/* Education */}
                    <div className="p-3 bg-slate-50 rounded-xs border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5 text-[11px]">
                          <GraduationCap className="w-3.5 h-3.5 text-[#024794]" />
                          <span>Education QS</span>
                        </span>
                        <span
                          className={`font-bold text-[10px] px-2 py-0.5 rounded-xs border ${
                            currentApp.aiScreening.qsCompliance.educationMatch
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {currentApp.aiScreening.qsCompliance.educationMatch
                            ? 'Passed'
                            : 'Review Needed'}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed font-normal text-slate-600">
                        {currentApp.aiScreening.qsCompliance.educationAnalysis}
                      </p>
                    </div>

                    {/* Experience */}
                    <div className="p-3 bg-slate-50 rounded-xs border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5 text-[11px]">
                          <Briefcase className="w-3.5 h-3.5 text-[#024794]" />
                          <span>Experience QS</span>
                        </span>
                        <span
                          className={`font-bold text-[10px] px-2 py-0.5 rounded-xs border ${
                            currentApp.aiScreening.qsCompliance.experienceMatch
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {currentApp.aiScreening.qsCompliance.experienceMatch
                            ? 'Passed'
                            : 'Review Needed'}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed font-normal text-slate-600">
                        {currentApp.aiScreening.qsCompliance.experienceAnalysis}
                      </p>
                    </div>

                    {/* Training Hours */}
                    <div className="p-3 bg-slate-50 rounded-xs border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5 text-[11px]">
                          <Award className="w-3.5 h-3.5 text-[#024794]" />
                          <span>Training Hours QS</span>
                        </span>
                        <span
                          className={`font-bold text-[10px] px-2 py-0.5 rounded-xs border ${
                            currentApp.aiScreening.qsCompliance.trainingMatch
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {currentApp.aiScreening.qsCompliance.trainingMatch
                            ? 'Passed'
                            : 'Review Needed'}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed font-normal text-slate-600">
                        {currentApp.aiScreening.qsCompliance.trainingAnalysis}
                      </p>
                      <div className="pt-1 flex flex-wrap gap-1.5 text-[10px]">
                        <span className="bg-emerald-50 text-emerald-800 font-bold px-2 py-0.5 rounded-xs border border-emerald-200">
                          Qualifying:{' '}
                          {currentApp.aiScreening.qsCompliance.qualifyingTrainingHours || 0} Hours
                        </span>
                        {(currentApp.aiScreening.qsCompliance.excludedTrainingHours ?? 0) > 0 && (
                          <span className="bg-amber-50 text-amber-950 font-bold px-2 py-0.5 rounded-xs border border-amber-300">
                            Excluded non-qualifying:{' '}
                            {currentApp.aiScreening.qsCompliance.excludedTrainingHours} Hours
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Eligibility */}
                    <div className="p-3 bg-slate-50 rounded-xs border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5 text-[11px]">
                          <BadgeCheck className="w-3.5 h-3.5 text-[#024794]" />
                          <span>Civil Service Eligibility QS</span>
                        </span>
                        <span
                          className={`font-bold text-[10px] px-2 py-0.5 rounded-xs border ${
                            currentApp.aiScreening.qsCompliance.eligibilityMatch
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {currentApp.aiScreening.qsCompliance.eligibilityMatch
                            ? 'Passed'
                            : 'Review Needed'}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed font-normal text-slate-600">
                        {currentApp.aiScreening.qsCompliance.eligibilityAnalysis}
                      </p>
                    </div>
                  </div>
                )}

                {Array.isArray(currentApp.aiScreening.strengths) &&
                  currentApp.aiScreening.strengths.length > 0 && (
                    <div className="pt-1">
                      <span className="font-bold text-slate-900 block mb-1 text-[11px]">
                        Key Strengths Identified:
                      </span>
                      <ul className="space-y-1">
                        {currentApp.aiScreening.strengths.map((str, i) => (
                          <li
                            key={i}
                            className="text-slate-700 flex items-start gap-2 text-[11px] leading-relaxed font-normal"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                            <span>{str}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            </div>
          )}

          {/* Uploaded Documents Verification Status */}
          <div className="w-full bg-white rounded-md shadow-2xs border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h4
                className="font-bold text-sm sm:text-base text-slate-900 flex items-center gap-2 leading-snug"
                style={PORTAL_HEADING_STYLE}
              >
                <FileCheck2 className="w-4 h-4 text-[#024794]" />
                <span>
                  Mandatory Application Documents Attached ({attachedDocs.length})
                </span>
              </h4>
            </div>

            {attachedDocs.length === 0 ? (
              <div className="p-4 text-[11px] text-slate-600">
                No attached document records found for this submission.
              </div>
            ) : (
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {attachedDocs.map((doc, idx) => (
                  <div
                    key={doc.id || idx}
                    className="p-3 bg-slate-50 rounded-xs border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-[#024794] shrink-0" />
                      <div className="truncate">
                        <span className="font-bold text-slate-900 block truncate text-[11px]">
                          {doc.name}
                        </span>
                        <span className="text-[10px] text-slate-600 font-normal">
                          Category: {doc.category} &bull; {doc.fileSize || 'PDF'}
                        </span>
                      </div>
                    </div>
                    <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px] px-2 py-0.5 rounded-xs shrink-0">
                      {doc.status || 'Verified'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};