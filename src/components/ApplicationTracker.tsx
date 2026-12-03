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

const INTER_FONT_STYLE: React.CSSProperties = {
  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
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
      className="w-full space-y-6 text-sm leading-relaxed font-normal tabular-nums"
      style={INTER_FONT_STYLE}
    >
      {/* Search Header */}
      <div className="w-full bg-white rounded-xl shadow-2xs border border-[#DCE2E8] overflow-hidden">
        <div className="bg-[#071A2F] text-white px-6 py-5 text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 bg-[#0F3557] text-white border border-[#C69214]/40 text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-wide">
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span>Official Application Tracker &bull; Real-Time Database</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight leading-snug">
            Track Your Plantilla Application Status
          </h2>
          <p className="text-sm leading-relaxed font-normal text-slate-200 max-w-2xl mx-auto">
            Enter your official BFAR Application Reference Number (e.g.{' '}
            <strong className="font-mono font-semibold text-[#C69214]">
              BFAR-2026-894210
            </strong>
            ) to monitor real-time document verification, AI pre-screening advisory evaluation, and
            HRMPSB deliberation updates.
          </p>
        </div>

        <div className="p-6 space-y-4">
          <form
            onSubmit={handleSearch}
            className="max-w-xl mx-auto flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="e.g. BFAR-2026-894210"
                value={trackingInput}
                onChange={(e) => setTrackingInput(e.target.value)}
                className="w-full h-10 bg-[#F6F7F9] border border-[#DCE2E8] rounded-lg pl-9 pr-3 text-sm font-mono font-semibold uppercase tracking-wider text-[#0F172A] focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] focus:bg-white"
              />
              <Search className="w-4 h-4 text-[#475569] absolute left-3 top-3" />
            </div>
            <button
              type="submit"
              disabled={isLoading || !trackingInput.trim()}
              className="h-10 bg-[#0F3557] hover:bg-[#071A2F] disabled:opacity-50 text-white px-5 rounded-lg text-sm font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
            >
              {isLoading ? 'Checking...' : 'Check Status'}
            </button>
          </form>

          {recentApplications.length > 0 ? (
            <div className="max-w-xl mx-auto pt-1 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-[#475569] font-semibold">Recent Submissions:</span>
              {recentApplications.slice(0, 3).map((app) => (
                <button
                  key={app.id || app.trackingCode}
                  type="button"
                  onClick={() => {
                    setTrackingInput(app.trackingCode);
                    trackApplicationWithRealtime(app.trackingCode);
                  }}
                  className={`font-mono text-xs font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                    trackingInput.trim().toUpperCase() === app.trackingCode.toUpperCase()
                      ? 'bg-[#0F3557] text-white border-[#0F3557]'
                      : 'bg-[#F6F7F9] hover:bg-slate-200/70 text-[#0F3557] border-[#DCE2E8]'
                  }`}
                >
                  {app.trackingCode} {app.applicantType === 'internal' && '(Internal)'}
                </button>
              ))}
            </div>
          ) : (
            <div className="max-w-xl mx-auto pt-1 text-center text-xs text-[#475569] font-normal">
              <span>You have not submitted any applications in this session yet.</span>
            </div>
          )}
        </div>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="w-full bg-rose-50 border-l-4 border-rose-500 rounded-r-xl p-4 flex items-center gap-3 text-rose-800 text-sm leading-relaxed shadow-2xs">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <div className="flex-1">
            <strong className="font-semibold block text-rose-950">Application Not Found</strong>
            <span className="font-normal">{errorMessage}</span>
          </div>
        </div>
      )}

      {/* Empty / Initial Instructions Card */}
      {!currentApp && !errorMessage && !isLoading && (
        <div className="w-full bg-white rounded-xl shadow-2xs border border-[#DCE2E8] p-8 sm:p-12 text-center space-y-4">
          <div className="w-14 h-14 bg-[#F6F7F9] border border-[#DCE2E8] text-[#0F3557] rounded-xl flex items-center justify-center mx-auto">
            <Search className="w-7 h-7 text-[#0F3557]" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h3 className="text-lg sm:text-xl font-bold text-[#0F172A] leading-snug">
              Track Your Application Status
            </h3>
            <p className="text-sm leading-relaxed font-normal text-[#475569]">
              Enter your BFAR Application Reference Number (e.g.{' '}
              <span className="font-mono text-[#0F3557] font-semibold">BFAR-2026-XXXXXX</span>) in
              the search box above to view your real-time CSC milestone progress, document audit,
              and AI qualification assessment.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#0F172A] bg-[#F6F7F9] px-3.5 py-1.5 rounded-lg border border-[#DCE2E8]">
            <ShieldCheck className="w-4 h-4 text-[#0D4F3C]" />
            <span>Connected to DA-BFAR Firestore Live Database</span>
          </div>
        </div>
      )}

      {/* Application Details Card */}
      {currentApp && (
        <div className="w-full space-y-6">
          <div className="w-full bg-white rounded-xl shadow-2xs border border-[#DCE2E8] overflow-hidden">
            {/* Header Status Bar */}
            <div className="bg-[#0F3557] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm sm:text-base font-bold text-[#C69214]">
                    {currentApp.trackingCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="text-slate-200 hover:text-white p-1 rounded-md hover:bg-white/10 transition-colors cursor-pointer"
                    title="Copy Reference Number"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {isLiveConnected && (
                    <span className="inline-flex items-center gap-1.5 bg-emerald-500/20 text-emerald-200 border border-emerald-300/30 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                      <span>Real-Time Sync Active</span>
                    </span>
                  )}
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-white mt-1 leading-snug">
                  {currentApp.positionTitle || 'Plantilla Position'}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200 mt-0.5 font-normal">
                  <span>
                    Plantilla Item:{' '}
                    <strong className="font-mono font-semibold text-white">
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

              <div className="flex flex-col sm:items-end gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {currentApp.applicantType === 'internal' && (
                    <span className="bg-white/15 text-white border border-white/25 text-xs font-semibold px-2.5 py-0.5 rounded-md flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-[#C69214]" />
                      <span>BFAR Internal Track</span>
                    </span>
                  )}
                  <span
                    className={`font-bold text-xs px-3 py-1 rounded-md uppercase tracking-wide shadow-2xs ${
                      appStatus === 'Rejected' || appStatus === 'Regret / Not Qualified'
                        ? 'bg-rose-600 text-white'
                        : appStatus.includes('Qualified')
                        ? 'bg-[#0D4F3C] text-white'
                        : 'bg-[#C69214] text-[#071A2F]'
                    }`}
                  >
                    {appStatus}
                  </span>
                </div>
                {currentApp.submissionDate && (
                  <span className="text-xs text-slate-200 font-normal">
                    Submitted: {currentApp.submissionDate}
                  </span>
                )}
              </div>
            </div>

            {/* Internal BFAR Employee Metadata Banner */}
            {currentApp.applicantType === 'internal' && (
              <div className="bg-[#FBF7EC] border-b border-[#DCE2E8] p-4 text-xs text-[#0F172A] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#0F3557] text-white flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4 text-[#C69214]" />
                  </div>
                  <div>
                    <span className="font-semibold text-sm block text-[#0F3557]">
                      DA-BFAR Personnel Internal Promotional Docket
                    </span>
                    <span className="text-xs text-[#475569] font-normal">
                      Employee ID:{' '}
                      <strong className="font-mono font-semibold text-[#0F172A]">
                        {currentApp.bfarEmployeeId || 'BFAR-EMP-VERIFIED'}
                      </strong>{' '}
                      &bull; Track:{' '}
                      <strong className="font-semibold text-[#0F172A]">
                        {currentApp.promotionTrack || 'Promotion'}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {currentApp.currentSalaryGrade !== undefined && (
                    <span className="bg-white px-2.5 py-1 rounded border border-[#DCE2E8] font-semibold text-[#0F3557]">
                      Current Grade: SG {currentApp.currentSalaryGrade}
                    </span>
                  )}
                  {currentApp.yearsInBfar !== undefined && (
                    <span className="bg-white px-2.5 py-1 rounded border border-[#DCE2E8] font-medium text-[#0F172A]">
                      Service: {currentApp.yearsInBfar} Years
                    </span>
                  )}
                  {currentApp.latestIpcrRating !== undefined && (
                    <span className="bg-emerald-50 text-[#0D4F3C] px-2.5 py-1 rounded border border-emerald-200 font-semibold flex items-center gap-1">
                      <BadgeCheck className="w-3.5 h-3.5 text-[#0D4F3C]" />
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
              <div className="bg-rose-50 border-b border-rose-200 p-4 text-sm leading-relaxed text-rose-900 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <strong className="block font-semibold text-rose-950">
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
            <div className="p-4 sm:p-5 border-b border-[#DCE2E8] grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm leading-relaxed">
              <div>
                <span className="text-[#475569] block uppercase font-semibold text-xs">
                  Applicant Name:
                </span>
                <strong className="text-[#0F172A] font-semibold text-base block mt-0.5">
                  {currentApp.personalInfo?.fullName || 'Applicant'}
                </strong>
                {currentApp.personalInfo?.civilStatus && (
                  <span className="text-[#475569] text-xs font-normal">
                    {currentApp.personalInfo.civilStatus}
                  </span>
                )}
              </div>
              <div>
                <span className="text-[#475569] block uppercase font-semibold text-xs">
                  Contact Details:
                </span>
                <span className="text-[#0F172A] block mt-0.5 font-medium text-sm">
                  {currentApp.personalInfo?.email || 'N/A'}
                </span>
                {currentApp.personalInfo?.phone && (
                  <span className="text-[#475569] font-mono text-xs font-normal">
                    {currentApp.personalInfo.phone}
                  </span>
                )}
              </div>
              <div>
                <span className="text-[#475569] block uppercase font-semibold text-xs">
                  Residential Address:
                </span>
                <span className="text-[#0F172A] block mt-0.5 line-clamp-2 text-xs font-normal">
                  {currentApp.personalInfo?.residentialAddress || 'Not specified'}
                </span>
              </div>
            </div>

            {/* 5-STAGE MILESTONE PIPELINE TRACKER */}
            <div className="p-4 sm:p-6 bg-[#F6F7F9]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h4 className="font-bold text-base sm:text-lg text-[#0F172A] flex items-center gap-2 leading-snug">
                  <Clock className="w-4 h-4 text-[#0F3557]" />
                  <span>Civil Service Recruitment &amp; Selection Milestone Pipeline</span>
                </h4>
                <span className="text-xs text-[#475569] font-medium">
                  DA-BFAR Merit Selection Plan (MSP)
                </span>
              </div>

              {timelineSteps.length === 0 ? (
                <div className="bg-white p-4 rounded-xl border border-[#DCE2E8] text-xs text-[#475569]">
                  Application logged under status <strong className="text-[#0F172A]">{appStatus}</strong>.
                  Milestone updates will appear here automatically once HRMD begins docket
                  verification.
                </div>
              ) : (
                <div className="relative pl-6 sm:pl-8 space-y-5 before:absolute before:left-2.5 sm:before:left-3.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#DCE2E8]">
                  {timelineSteps.map((step, idx) => {
                    const isDone = step.isCompleted;
                    const isCur = step.isCurrent;

                    return (
                      <div key={idx} className="relative group">
                        <div
                          className={`absolute -left-6 sm:-left-8 top-0.5 w-5 h-5 sm:w-7 sm:h-7 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                            isDone
                              ? 'bg-[#0D4F3C] text-white ring-4 ring-emerald-100'
                              : isCur
                              ? 'bg-[#0F3557] text-white ring-4 ring-blue-100 animate-pulse'
                              : 'bg-white border-2 border-[#DCE2E8] text-[#475569]'
                          }`}
                        >
                          {isDone ? (
                            <Check className="w-3 h-3 sm:w-4 sm:h-4 text-white" />
                          ) : (
                            <span className="text-xs">{idx + 1}</span>
                          )}
                        </div>

                        <div className="bg-white p-3.5 rounded-xl border border-[#DCE2E8] shadow-2xs space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h5
                              className={`font-semibold text-sm ${
                                isCur
                                  ? 'text-[#0F3557]'
                                  : isDone
                                  ? 'text-[#0F172A]'
                                  : 'text-[#475569]'
                              }`}
                            >
                              {step.step}
                            </h5>
                            <div className="flex items-center gap-2">
                              {isCur && (
                                <span className="bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/40 text-xs font-semibold px-2 py-0.5 rounded uppercase tracking-wide">
                                  In Progress
                                </span>
                              )}
                              {step.date && (
                                <span className="text-xs text-[#475569] font-mono font-normal">
                                  {step.date}
                                </span>
                              )}
                            </div>
                          </div>

                          {step.notes && (
                            <p className="text-xs leading-relaxed font-normal text-[#475569]">
                              {step.notes}
                            </p>
                          )}
                          {step.by && (
                            <div className="text-xs text-[#475569] pt-1 font-normal">
                              Evaluated by:{' '}
                              <strong className="font-semibold text-[#0F172A]">{step.by}</strong>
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
            <div className="w-full bg-white rounded-xl shadow-2xs border border-[#DCE2E8] overflow-hidden space-y-4">
              <div className="bg-[#0F3557] text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-[#C69214]" />
                  </div>
                  <div>
                    <h4 className="font-bold text-base sm:text-lg text-white leading-snug">
                      Automated Qualification Standards (QS) Fit Evaluation
                    </h4>
                    <span className="text-xs text-slate-200 font-normal">
                      Powered by Gemini AI Engine &bull; Generated at submission
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-200 font-medium">QS Fit Score:</span>
                  <span className="bg-[#C69214] text-[#071A2F] font-bold text-xs px-2.5 py-1 rounded-md shadow-2xs">
                    {currentApp.aiScreening.overallScore} / 100
                  </span>
                </div>
              </div>

              {/* MANDATORY LEGAL & CSC ADVISORY DISCLAIMER */}
              <div className="px-5 pt-1">
                <div className="bg-[#FBF7EC] border border-[#C69214]/40 rounded-lg p-3.5 flex items-start gap-2.5 text-xs leading-relaxed text-[#0F172A]">
                  <AlertTriangle className="w-4 h-4 text-[#C69214] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <strong className="font-semibold block text-[#071A2F]">
                      Notice of Advisory Status:
                    </strong>
                    <span className="font-normal text-[#475569]">
                      This AI-generated evaluation represents an automated preliminary
                      pre-screening recommendation based strictly on CSC Qualification Standards (QS).{' '}
                      <strong className="font-semibold text-[#0F172A]">
                        It is NOT a final or binding hiring decision.
                      </strong>{' '}
                      Official review, comparative ranking, and final hiring recommendations remain
                      exclusively under the authority of the DA-BFAR Human Resource Merit Promotion
                      and Selection Board (HRMPSB) and the National Director.
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="bg-[#F6F7F9] border border-[#DCE2E8] rounded-lg p-3.5 space-y-1">
                  <span className="text-xs font-semibold text-[#475569] uppercase tracking-wide block">
                    Initial Advisory Recommendation:
                  </span>
                  <div className="font-semibold text-[#0F172A] text-sm">
                    {currentApp.aiScreening.summaryRecommendation}
                  </div>
                  {currentApp.aiScreening.recommendedStatus && (
                    <div className="text-xs text-[#475569] pt-0.5 font-normal">
                      Recommended Preliminary Status:{' '}
                      <strong className="font-semibold text-[#0F3557]">
                        {currentApp.aiScreening.recommendedStatus}
                      </strong>
                    </div>
                  )}
                </div>

                {currentApp.aiScreening.qsCompliance && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {/* Education */}
                    <div className="p-3.5 bg-[#F6F7F9] rounded-lg border border-[#DCE2E8] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                          <GraduationCap className="w-3.5 h-3.5 text-[#0F3557]" />
                          <span>Education QS</span>
                        </span>
                        <span
                          className={`font-semibold text-xs px-2 py-0.5 rounded border ${
                            currentApp.aiScreening.qsCompliance.educationMatch
                              ? 'bg-emerald-50 text-[#0D4F3C] border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {currentApp.aiScreening.qsCompliance.educationMatch
                            ? 'Passed'
                            : 'Review Needed'}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed font-normal text-[#475569]">
                        {currentApp.aiScreening.qsCompliance.educationAnalysis}
                      </p>
                    </div>

                    {/* Experience */}
                    <div className="p-3.5 bg-[#F6F7F9] rounded-lg border border-[#DCE2E8] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                          <Briefcase className="w-3.5 h-3.5 text-[#0F3557]" />
                          <span>Experience QS</span>
                        </span>
                        <span
                          className={`font-semibold text-xs px-2 py-0.5 rounded border ${
                            currentApp.aiScreening.qsCompliance.experienceMatch
                              ? 'bg-emerald-50 text-[#0D4F3C] border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {currentApp.aiScreening.qsCompliance.experienceMatch
                            ? 'Passed'
                            : 'Review Needed'}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed font-normal text-[#475569]">
                        {currentApp.aiScreening.qsCompliance.experienceAnalysis}
                      </p>
                    </div>

                    {/* Training Hours */}
                    <div className="p-3.5 bg-[#F6F7F9] rounded-lg border border-[#DCE2E8] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-[#0F3557]" />
                          <span>Training Hours QS</span>
                        </span>
                        <span
                          className={`font-semibold text-xs px-2 py-0.5 rounded border ${
                            currentApp.aiScreening.qsCompliance.trainingMatch
                              ? 'bg-emerald-50 text-[#0D4F3C] border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {currentApp.aiScreening.qsCompliance.trainingMatch
                            ? 'Passed'
                            : 'Review Needed'}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed font-normal text-[#475569]">
                        {currentApp.aiScreening.qsCompliance.trainingAnalysis}
                      </p>
                      <div className="pt-1 flex flex-wrap gap-2 text-xs">
                        <span className="bg-emerald-50 text-[#0D4F3C] font-semibold px-2 py-0.5 rounded border border-emerald-200">
                          Qualifying:{' '}
                          {currentApp.aiScreening.qsCompliance.qualifyingTrainingHours || 0} Hours
                        </span>
                        {(currentApp.aiScreening.qsCompliance.excludedTrainingHours ?? 0) > 0 && (
                          <span className="bg-[#FBF7EC] text-[#071A2F] font-semibold px-2 py-0.5 rounded border border-[#C69214]/40">
                            Excluded non-qualifying:{' '}
                            {currentApp.aiScreening.qsCompliance.excludedTrainingHours} Hours
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Eligibility */}
                    <div className="p-3.5 bg-[#F6F7F9] rounded-lg border border-[#DCE2E8] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                          <BadgeCheck className="w-3.5 h-3.5 text-[#0F3557]" />
                          <span>Civil Service Eligibility QS</span>
                        </span>
                        <span
                          className={`font-semibold text-xs px-2 py-0.5 rounded border ${
                            currentApp.aiScreening.qsCompliance.eligibilityMatch
                              ? 'bg-emerald-50 text-[#0D4F3C] border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {currentApp.aiScreening.qsCompliance.eligibilityMatch
                            ? 'Passed'
                            : 'Review Needed'}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed font-normal text-[#475569]">
                        {currentApp.aiScreening.qsCompliance.eligibilityAnalysis}
                      </p>
                    </div>
                  </div>
                )}

                {Array.isArray(currentApp.aiScreening.strengths) &&
                  currentApp.aiScreening.strengths.length > 0 && (
                    <div className="pt-1">
                      <span className="font-semibold text-[#0F172A] block mb-1.5">
                        Key Strengths Identified:
                      </span>
                      <ul className="space-y-1.5">
                        {currentApp.aiScreening.strengths.map((str, i) => (
                          <li
                            key={i}
                            className="text-[#475569] flex items-start gap-2 text-xs leading-relaxed font-normal"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#0D4F3C] shrink-0 mt-0.5" />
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
          <div className="w-full bg-white rounded-xl shadow-2xs border border-[#DCE2E8] overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F6F7F9] border-b border-[#DCE2E8] flex items-center justify-between">
              <h4 className="font-bold text-base sm:text-lg text-[#0F172A] flex items-center gap-2 leading-snug">
                <FileCheck2 className="w-4 h-4 text-[#0F3557]" />
                <span>
                  Mandatory Application Documents Attached ({attachedDocs.length})
                </span>
              </h4>
            </div>

            {attachedDocs.length === 0 ? (
              <div className="p-5 text-xs text-[#475569]">
                No attached document records found for this submission.
              </div>
            ) : (
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {attachedDocs.map((doc, idx) => (
                  <div
                    key={doc.id || idx}
                    className="p-3 bg-[#F6F7F9] rounded-lg border border-[#DCE2E8] flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-[#0F3557] shrink-0" />
                      <div className="truncate">
                        <span className="font-semibold text-[#0F172A] block truncate">
                          {doc.name}
                        </span>
                        <span className="text-xs text-[#475569] font-normal">
                          Category: {doc.category} &bull; {doc.fileSize || 'PDF'}
                        </span>
                      </div>
                    </div>
                    <span className="bg-emerald-50 text-[#0D4F3C] border border-emerald-200 font-semibold text-xs px-2 py-0.5 rounded shrink-0">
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