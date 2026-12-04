import React, { useState, useMemo, useEffect } from 'react';
import { PlantillaJob } from '../types';
import {
  Search,
  Eye,
  ArrowUpDown,
  Building,
  Clock,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  FileText,
  BadgeCheck,
} from 'lucide-react';

interface JobsTableProps {
  jobs: PlantillaJob[];
  onSelectJobForApply: (job: PlantillaJob) => void;
  isLoading?: boolean;
}

type SortKey = 'positionTitle' | 'salaryGrade' | 'itemNo' | 'postingDate' | 'closingDate';

const PORTAL_SANS_STYLE: React.CSSProperties = {
  fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

const getItemNumber = (job: PlantillaJob): string =>
  (job.plantillaItemNumber || job.itemNo || '').trim();

const getPostingDate = (job: PlantillaJob): string =>
  (job.datePosted || job.postingDate || '').trim();

const getClosingDate = (job: PlantillaJob): string =>
  (job.applicationDeadline || job.closingDate || '').trim();

const isDeadlinePassed = (deadlineStr: string, now: number): boolean => {
  if (!deadlineStr) return false;
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadlineStr.trim());
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    const endOfDayLocal = new Date(year, month, day, 23, 59, 59, 999).getTime();
    return now > endOfDayLocal;
  }
  const parsed = new Date(deadlineStr).getTime();
  return !Number.isNaN(parsed) && parsed < now;
};

export const JobsTable: React.FC<JobsTableProps> = ({
  jobs,
  onSelectJobForApply,
  isLoading = false,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('All');
  const [sgFilter, setSgFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Open' | 'Expired'>('All');
  const [entriesPerPage, setEntriesPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortField, setSortField] = useState<SortKey>('salaryGrade');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedJobForModal, setSelectedJobForModal] = useState<PlantillaJob | null>(null);

  const divisions = useMemo(() => {
    const list = Array.from(new Set(jobs.map((j) => j.division).filter(Boolean)));
    return ['All', ...list];
  }, [jobs]);

  const salaryGrades = useMemo(() => {
    const list = Array.from(
      new Set(jobs.map((j) => j.salaryGrade).filter((sg): sg is number => typeof sg === 'number'))
    ).sort((a, b) => a - b);
    return ['All', ...list.map((sg) => `SG ${sg}`)];
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const now = Date.now();
    const s = searchTerm.trim().toLowerCase();

    const getSortValue = (job: PlantillaJob, field: SortKey): string | number => {
      switch (field) {
        case 'positionTitle':
          return (job.positionTitle || '').toLowerCase();
        case 'salaryGrade':
          return Number(job.salaryGrade) || 0;
        case 'itemNo':
          return getItemNumber(job).toLowerCase();
        case 'postingDate':
          return getPostingDate(job).toLowerCase();
        case 'closingDate':
          return getClosingDate(job).toLowerCase();
      }
    };

    return jobs
      .filter((job) => {
        const matchesDivision = divisionFilter === 'All' || job.division === divisionFilter;
        const matchesSg = sgFilter === 'All' || `SG ${job.salaryGrade}` === sgFilter;

        const deadline = getClosingDate(job);
        const isExpired =
          job.status === 'Expired' ||
          job.status === 'Closed' ||
          isDeadlinePassed(deadline, now);

        let matchesStatus = true;
        if (statusFilter === 'Open') {
          matchesStatus = !isExpired && job.status === 'Open';
        } else if (statusFilter === 'Expired') {
          matchesStatus = isExpired;
        }

        const itemNo = getItemNumber(job).toLowerCase();
        const matchesSearch =
          !s ||
          (job.positionTitle || '').toLowerCase().includes(s) ||
          itemNo.includes(s) ||
          `sg ${job.salaryGrade}`.includes(s) ||
          `sg-${job.salaryGrade}`.includes(s) ||
          (job.division || '').toLowerCase().includes(s);

        return matchesDivision && matchesSg && matchesStatus && matchesSearch;
      })
      .sort((a, b) => {
        const valA = getSortValue(a, sortField);
        const valB = getSortValue(b, sortField);
        if (typeof valA === 'string' && typeof valB === 'string') {
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortAsc ? valA - valB : valB - valA;
        }
        return 0;
      });
  }, [jobs, searchTerm, divisionFilter, sgFilter, statusFilter, sortField, sortAsc]);

  const totalEntries = filteredJobs.length;
  const totalPages = Math.ceil(totalEntries / entriesPerPage) || 1;

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const startIndex = (currentPage - 1) * entriesPerPage;
  const displayedJobs = filteredJobs.slice(startIndex, startIndex + entriesPerPage);

  const handleSort = (field: SortKey) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field !== 'salaryGrade');
    }
  };

  const getSgLevelLabel = (sg: number) => {
    if (sg >= 24) return 'Executive / Managerial';
    if (sg >= 11) return '2nd Level (Professional)';
    return '1st Level (Sub-Professional)';
  };

  const now = Date.now();

  return (
    <div
      className="w-full space-y-3 text-xs leading-normal font-normal tabular-nums text-slate-800"
      style={PORTAL_SANS_STYLE}
    >
      {/* Official CSC & DA-BFAR Banner */}
      <div className="w-full bg-sky-50/90 border-l-4 border-[#024794] px-4 py-3 rounded-r-lg shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="font-bold text-[#024794] text-xs sm:text-sm leading-snug">
              DA-BFAR Central Office Plantilla Vacancies
            </h2>
            <span className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase whitespace-nowrap">
              Central Office (NCR) &bull; Quezon City
            </span>
            <span className="bg-blue-100 text-[#024794] border border-blue-200 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase whitespace-nowrap">
              RA 7041 / CSC Compliant
            </span>
          </div>
          <p className="text-[11px] leading-snug font-normal text-slate-600">
            Official publication of authorized Plantilla positions at{' '}
            <strong className="font-semibold text-slate-800">
              BFAR Central Office, Fisheries Building Complex, BPI Compound, Brgy. Vasra, Visayas
              Avenue, Diliman, Quezon City
            </strong>
            . Synchronized with{' '}
            <a
              href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
              target="_blank"
              rel="noreferrer"
              className="text-[#024794] font-semibold underline hover:text-[#033b7a] inline-flex items-center gap-0.5"
            >
              bfar.da.gov.ph/opportunities/job-vacancies-careers
              <ExternalLink className="w-2.5 h-2.5 ml-0.5 inline" />
            </a>
            .
          </p>
        </div>
        <div className="flex items-center shrink-0">
          <a
            href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
            target="_blank"
            rel="noreferrer"
            className="h-7 bg-white hover:bg-slate-50 text-[#024794] border border-blue-200 px-3 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 shadow-2xs transition-colors whitespace-nowrap"
          >
            <span>Verify on Official Portal</span>
            <ExternalLink className="w-3 h-3 text-[#024794]" />
          </a>
        </div>
      </div>

      {/* Main Vacancies Card */}
      <div className="w-full bg-white rounded-lg shadow-2xs border border-slate-200 overflow-hidden">
        {/* Filter & Search Bar */}
        <div className="vacancies-filter-bar px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 whitespace-nowrap">
              <span className="text-slate-600">Show</span>
              <select
                value={entriesPerPage}
                onChange={(e) => {
                  setEntriesPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="h-7 bg-white border border-slate-300 rounded-md px-2 text-[11px] font-medium tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[#024794] cursor-pointer"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
              </select>
              <span className="text-slate-600">entries</span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] whitespace-nowrap">
              <span className="font-semibold text-slate-700">Division:</span>
              <select
                value={divisionFilter}
                onChange={(e) => {
                  setDivisionFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-7 bg-white border border-slate-300 rounded-md px-2 text-[11px] font-medium focus:outline-hidden focus:ring-2 focus:ring-[#024794] max-w-[180px] cursor-pointer"
              >
                {divisions.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Divisions' : d}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] whitespace-nowrap">
              <span className="font-semibold text-slate-700">Salary Grade:</span>
              <select
                value={sgFilter}
                onChange={(e) => {
                  setSgFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-7 bg-white border border-slate-300 rounded-md px-2 text-[11px] font-semibold text-[#024794] tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[#024794] cursor-pointer"
              >
                {salaryGrades.map((sg) => (
                  <option key={sg} value={sg}>
                    {sg === 'All' ? 'All Grades' : sg}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] whitespace-nowrap">
              <span className="font-semibold text-slate-700">Publication Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'All' | 'Open' | 'Expired');
                  setCurrentPage(1);
                }}
                className="h-7 bg-white border border-slate-300 rounded-md px-2 text-[11px] font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#024794] cursor-pointer"
              >
                <option value="All">All Publications</option>
                <option value="Open">Active (Open for Application)</option>
                <option value="Expired">Closed / Expired</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-semibold text-slate-700 whitespace-nowrap">
              Search:
            </span>
            <div className="relative">
              <input
                type="text"
                placeholder="Search position, SG, item #..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-7 w-48 sm:w-56 bg-white border border-slate-300 rounded-md pl-7 pr-6 text-[11px] font-normal focus:outline-hidden focus:ring-2 focus:ring-[#024794]"
              />
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-2" />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-2 top-1 text-slate-400 hover:text-slate-600 text-[11px] cursor-pointer"
                  aria-label="Clear search"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Aligned Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs leading-snug font-normal tabular-nums border-collapse">
            <thead>
              <tr
                className="bg-[#024794] text-white font-semibold border-b border-[#033b7a] select-none"
                style={{ backgroundColor: '#024794', color: '#ffffff' }}
              >
                <th
                  onClick={() => handleSort('positionTitle')}
                  style={{ textAlign: 'left', verticalAlign: 'middle' }}
                  className="py-2.5 px-4 cursor-pointer hover:bg-[#033b7a] transition-colors"
                >
                  <div className="inline-flex items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide">
                      Position Title &amp; Division
                    </span>
                    <ArrowUpDown className="w-3 h-3 opacity-75 shrink-0" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('salaryGrade')}
                  style={{ textAlign: 'center', verticalAlign: 'middle' }}
                  className="py-2.5 px-3 cursor-pointer hover:bg-[#033b7a] transition-colors whitespace-nowrap"
                >
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <span className="text-amber-300 font-bold uppercase tracking-wide text-[10px]">
                      Salary Grade
                    </span>
                    <ArrowUpDown className="w-3 h-3 opacity-75 shrink-0" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('itemNo')}
                  style={{ textAlign: 'center', verticalAlign: 'middle' }}
                  className="py-2.5 px-3 cursor-pointer hover:bg-[#033b7a] transition-colors whitespace-nowrap"
                >
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide">
                      Plantilla Item No.
                    </span>
                    <ArrowUpDown className="w-3 h-3 opacity-75 shrink-0" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('postingDate')}
                  style={{ textAlign: 'center', verticalAlign: 'middle' }}
                  className="py-2.5 px-3 cursor-pointer hover:bg-[#033b7a] transition-colors whitespace-nowrap"
                >
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide">
                      Date Posted
                    </span>
                    <ArrowUpDown className="w-3 h-3 opacity-75 shrink-0" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('closingDate')}
                  style={{ textAlign: 'center', verticalAlign: 'middle' }}
                  className="py-2.5 px-3 cursor-pointer hover:bg-[#033b7a] transition-colors whitespace-nowrap"
                >
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide">
                      Application Deadline
                    </span>
                    <ArrowUpDown className="w-3 h-3 opacity-75 shrink-0" />
                  </div>
                </th>
                <th
                  style={{ textAlign: 'center', verticalAlign: 'middle' }}
                  className="py-2.5 px-4 whitespace-nowrap"
                >
                  <span className="text-[10px] font-bold uppercase tracking-wide">
                    Official Notice &amp; Action
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-normal">
                    <div className="inline-block animate-spin rounded-full h-5 w-5 border-2 border-[#024794] border-t-transparent mb-1.5"></div>
                    <p className="text-xs">Loading vacancies from BFAR Central Office database...</p>
                  </td>
                </tr>
              ) : displayedJobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center px-4">
                    <div className="max-w-md mx-auto space-y-2">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 text-[#024794] flex items-center justify-center mx-auto shadow-2xs">
                        <Building className="w-4 h-4 text-[#024794]" />
                      </div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-800">
                        {jobs.length === 0
                          ? 'No official job vacancies are currently available.'
                          : 'No job vacancies match your selected filters.'}
                      </h4>
                      <p className="text-[11px] font-normal text-slate-500">
                        {jobs.length === 0
                          ? 'All official plantilla openings are synchronized with the DA-BFAR Careers directory (https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/). Check back when new vacancies are published.'
                          : 'Try resetting your division, salary grade, or publication status filters to view all official vacancies.'}
                      </p>
                      <div className="pt-1">
                        <a
                          href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
                          target="_blank"
                          rel="noreferrer"
                          className="h-7 inline-flex items-center gap-1.5 px-3 rounded-md bg-[#024794] text-white text-[11px] font-semibold hover:bg-[#033b7a] transition-colors shadow-2xs"
                        >
                          <span>Visit Official BFAR Careers Page</span>
                          <ExternalLink className="w-3 h-3 text-sky-200" />
                        </a>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                displayedJobs.map((job, idx) => {
                  const itemNo = getItemNumber(job);
                  const postedDate = getPostingDate(job);
                  const deadline = getClosingDate(job);
                  const isExpired =
                    job.status === 'Expired' ||
                    job.status === 'Closed' ||
                    isDeadlinePassed(deadline, now);

                  const isOpenVacancy = !isExpired && job.status === 'Open';

                  return (
                    <tr
                      key={job.id}
                      className={`transition-colors ${
                        isOpenVacancy
                          ? 'bg-[#F4F8FC] hover:bg-[#EBF3FB]'
                          : idx % 2 === 0
                          ? 'bg-white hover:bg-slate-50'
                          : 'bg-slate-50/50 hover:bg-slate-100/60'
                      }`}
                    >
                      <td
                        style={{ textAlign: 'left', verticalAlign: 'middle' }}
                        className={`py-3 px-4 ${
                          isOpenVacancy
                            ? 'border-l-4 border-l-[#024794]'
                            : 'border-l-4 border-l-slate-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="font-bold text-[#0F3557] text-[13px] hover:text-[#024794] hover:underline cursor-pointer leading-snug"
                            onClick={() => setSelectedJobForModal(job)}
                          >
                            {job.positionTitle}
                          </span>
                          {isOpenVacancy && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-100/90 text-[#024794] border border-sky-200/80 text-[10px] font-semibold leading-none whitespace-nowrap">
                              Open Position
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-medium text-slate-700 mt-0.5 line-clamp-1">
                          {job.division}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-600">
                            {job.office || 'BFAR Central Office'}
                          </span>
                          <span>&bull;</span>
                          <span className="bg-emerald-50/90 text-emerald-800 font-semibold px-1.5 py-0.5 rounded border border-emerald-200/80 leading-none whitespace-nowrap">
                            {job.plantillaType}
                          </span>
                        </div>
                      </td>

                      <td
                        style={{ textAlign: 'center', verticalAlign: 'middle' }}
                        className="py-3 px-3 whitespace-nowrap"
                      >
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <span
                            style={{ backgroundColor: '#0F3557', color: '#ffffff' }}
                            className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-[#0F3557] text-white tracking-wide leading-tight"
                          >
                            SALARY GRADE {job.salaryGrade}
                          </span>
                          <span className="text-[10px] text-slate-600 font-normal">
                            {getSgLevelLabel(job.salaryGrade)}
                          </span>
                        </div>
                      </td>

                      <td
                        style={{ textAlign: 'center', verticalAlign: 'middle' }}
                        className="py-3 px-3 whitespace-nowrap"
                      >
                        <div className="inline-flex flex-col items-center">
                          <span className="font-mono text-[10px] font-semibold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 inline-block leading-tight">
                            {itemNo || 'N/A'}
                          </span>
                          <span className="text-[10px] text-slate-500 block mt-0.5 font-normal">
                            {job.plantillaType || 'Permanent'} Plantilla Item
                          </span>
                        </div>
                      </td>

                      <td
                        style={{ textAlign: 'center', verticalAlign: 'middle' }}
                        className="py-3 px-3 text-slate-700 whitespace-nowrap text-[11px] font-mono font-normal"
                      >
                        {postedDate || 'N/A'}
                      </td>

                      <td
                        style={{ textAlign: 'center', verticalAlign: 'middle' }}
                        className="py-3 px-3 whitespace-nowrap"
                      >
                        <div className="inline-flex flex-col items-center">
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] inline-flex items-center gap-1 font-semibold leading-tight ${
                              isExpired
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-amber-50/90 text-amber-900 border-amber-200/90'
                            }`}
                          >
                            <Clock
                              className={`w-2.5 h-2.5 shrink-0 ${
                                isExpired ? 'text-rose-600' : 'text-amber-700'
                              }`}
                            />
                            <span>{deadline || 'N/A'}</span>
                          </span>
                          {isExpired ? (
                            <span className="block text-[10px] text-rose-600 font-semibold mt-0.5">
                              Application Closed (Deadline Passed)
                            </span>
                          ) : (
                            <span className="block text-[10px] text-emerald-800 font-semibold mt-0.5">
                              Accepting Applications
                            </span>
                          )}
                        </div>
                      </td>

                      <td
                        style={{ textAlign: 'center', verticalAlign: 'middle' }}
                        className="py-3 px-4 whitespace-nowrap"
                      >
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <a
                            href={
                              job.officialSourceUrl ||
                              'https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/'
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="h-7 bg-white hover:bg-slate-100 text-[#0F3557] border border-slate-300 px-2.5 rounded text-[11px] font-semibold shadow-2xs inline-flex items-center gap-1 transition-all"
                            title="View Official Vacancy Announcement on bfar.da.gov.ph"
                          >
                            <span>Notice</span>
                            <ExternalLink className="w-2.5 h-2.5 text-[#024794]" />
                          </a>

                          <button
                            type="button"
                            onClick={() => setSelectedJobForModal(job)}
                            className="h-7 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-2.5 rounded text-[11px] font-semibold shadow-2xs inline-flex items-center gap-1 transition-all cursor-pointer"
                            title="View Qualification Standards and Details"
                          >
                            <Eye className="w-2.5 h-2.5 text-slate-600" />
                            <span>Details</span>
                          </button>

                          {isExpired ? (
                            <button
                              type="button"
                              disabled
                              className="h-7 bg-slate-200 text-slate-400 px-3 rounded text-[11px] font-semibold cursor-not-allowed shadow-none inline-flex items-center justify-center"
                              title="The application deadline for this position has passed"
                            >
                              <span>Closed</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectJobForApply(job)}
                              className="h-7 bg-emerald-700 hover:bg-emerald-800 text-white px-3 rounded text-[11px] font-bold shadow-2xs inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                              title="Apply for this Plantilla Vacancy"
                            >
                              <Sparkles className="w-2.5 h-2.5 text-amber-300" />
                              <span>Apply</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination & Footer */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-normal text-slate-600 tabular-nums">
          <div>
            Showing <strong className="font-semibold">{totalEntries === 0 ? 0 : startIndex + 1}</strong>{' '}
            to{' '}
            <strong className="font-semibold">
              {Math.min(startIndex + entriesPerPage, totalEntries)}
            </strong>{' '}
            of <strong className="font-semibold">{totalEntries}</strong> Plantilla entries
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage === 1}
              className="h-7 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-[11px] font-medium cursor-pointer inline-flex items-center"
            >
              Previous
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
              <button
                key={pg}
                type="button"
                onClick={() => setCurrentPage(pg)}
                className={`h-7 min-w-[1.75rem] px-2 rounded text-[11px] font-semibold cursor-pointer inline-flex items-center justify-center ${
                  currentPage === pg
                    ? 'bg-[#024794] text-white'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {pg}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage === totalPages || totalPages === 0}
              className="h-7 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-[11px] font-medium cursor-pointer inline-flex items-center"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Plantilla Vacancy Detail Modal */}
      {selectedJobForModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 text-xs leading-normal font-normal tabular-nums"
          style={PORTAL_SANS_STYLE}
        >
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-xl border border-slate-200">
            <div className="bg-[#024794] text-white p-4 sm:p-5 sticky top-0 z-10 flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="bg-amber-400 text-slate-950 text-[10px] font-bold px-2 py-0.5 rounded uppercase">
                    SALARY GRADE {selectedJobForModal.salaryGrade}
                  </span>
                  <span className="bg-white/15 text-sky-100 font-mono text-[11px] px-2 py-0.5 rounded border border-white/20">
                    {getItemNumber(selectedJobForModal)}
                  </span>
                  <span className="bg-emerald-500/20 text-emerald-200 text-[11px] px-2 py-0.5 rounded font-semibold border border-emerald-400/30">
                    {selectedJobForModal.plantillaType}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-bold leading-snug">
                  {selectedJobForModal.positionTitle}
                </h3>
                <p className="text-[11px] text-sky-100 mt-0.5 flex items-center gap-1.5 font-normal">
                  <Building className="w-3.5 h-3.5 shrink-0" />
                  <span>{selectedJobForModal.division} &bull; BFAR Central Office</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJobForModal(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10 text-base cursor-pointer"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 text-xs leading-relaxed font-normal text-slate-700">
              <div className="bg-sky-50 border border-blue-200 p-3.5 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#024794] text-white flex items-center justify-center font-bold text-xs shadow-2xs shrink-0">
                    SG{selectedJobForModal.salaryGrade}
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold tracking-wider block">
                      Civil Service Position Level
                    </span>
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                      Official Salary Grade {selectedJobForModal.salaryGrade} (
                      {getSgLevelLabel(selectedJobForModal.salaryGrade)})
                    </h4>
                    <p className="text-[11px] text-slate-600 font-normal">
                      Standard CSC compensation scale applies (monthly monetary rates strictly masked
                      for privacy).
                    </p>
                  </div>
                </div>
                <div className="sm:text-right text-xs space-y-1">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                      Application Deadline
                    </span>
                    <span className="font-semibold text-amber-950 bg-amber-100 px-2 py-0.5 rounded border border-amber-200 inline-block text-[11px]">
                      {getClosingDate(selectedJobForModal)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block font-normal">
                      Posted: {getPostingDate(selectedJobForModal)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div className="text-xs">
                    <span className="font-semibold text-slate-800 block">
                      Verified Official Publication
                    </span>
                    <span className="text-[11px] text-slate-500 font-normal">
                      Source: DA-BFAR Official Job Opportunities &amp; Careers Portal
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={
                      selectedJobForModal.officialSourceUrl ||
                      'https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/'
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-[#024794] border border-blue-200 font-semibold text-xs shadow-2xs transition-colors"
                  >
                    <span>View Official Announcement</span>
                    <ExternalLink className="w-3 h-3 text-[#024794]" />
                  </a>
                </div>
              </div>

              {selectedJobForModal.attachedDocuments &&
                selectedJobForModal.attachedDocuments.length > 0 && (
                  <div className="bg-sky-50/70 p-3 rounded-lg border border-blue-200">
                    <span className="text-[11px] font-semibold text-[#024794] uppercase tracking-wider block mb-1.5 flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-[#024794]" />
                      <span>Official Attached Vacancy Notice Documents</span>
                    </span>
                    <div className="space-y-1">
                      {selectedJobForModal.attachedDocuments.map((doc, dIdx) => (
                        <a
                          key={dIdx}
                          href={doc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-200 hover:border-blue-300 text-xs transition-colors"
                        >
                          <span className="font-medium text-slate-800 truncate">{doc.name}</span>
                          <span className="text-[11px] font-semibold text-[#024794] flex items-center gap-1 shrink-0 ml-2">
                            <span>View Announcement</span>
                            <ExternalLink className="w-3 h-3 text-[#024794]" />
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight mb-2 flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4 text-[#024794]" />
                  <span>CSC Qualification Standards (QS) Requirements</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="font-semibold text-[#024794] block mb-0.5">Education</span>
                    <p className="text-slate-700 font-normal leading-relaxed">
                      {selectedJobForModal.qualificationStandards.education}
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="font-semibold text-[#024794] block mb-0.5">Experience</span>
                    <p className="text-slate-700 font-normal leading-relaxed">
                      {selectedJobForModal.qualificationStandards.experience}
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="font-semibold text-[#024794] block mb-0.5">Training</span>
                    <p className="text-slate-700 font-normal leading-relaxed">
                      {selectedJobForModal.qualificationStandards.training}
                    </p>
                    <span className="text-[11px] text-amber-800 block mt-1 font-normal">
                      *Note: Only formal learning &amp; development counts. Facilitator/RP roles
                      excluded.
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <span className="font-semibold text-[#024794] block mb-0.5">Eligibility</span>
                    <p className="text-slate-700 font-normal leading-relaxed">
                      {selectedJobForModal.qualificationStandards.eligibility}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight mb-1.5">
                  Key Duties and Responsibilities
                </h4>
                <ul className="space-y-1 list-disc list-inside bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-normal leading-relaxed">
                  {selectedJobForModal.dutiesAndResponsibilities.map((duty, idx) => (
                    <li key={idx}>{duty}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight mb-1.5">
                  Required Competencies
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedJobForModal.competencies.map((comp, idx) => (
                    <span
                      key={idx}
                      className="bg-blue-50 text-[#024794] border border-blue-200 px-2 py-0.5 rounded text-[11px] font-semibold"
                    >
                      {comp}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSelectedJobForModal(null)}
                className="px-3.5 py-1.5 border border-slate-300 bg-white rounded-lg text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Close
              </button>
              {(() => {
                const deadline = getClosingDate(selectedJobForModal);
                const isExpired =
                  selectedJobForModal.status === 'Expired' ||
                  selectedJobForModal.status === 'Closed' ||
                  isDeadlinePassed(deadline, now);

                if (isExpired) {
                  return (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-rose-600 font-semibold hidden sm:inline">
                        Notice: Application deadline has passed.
                      </span>
                      <button
                        type="button"
                        disabled
                        className="bg-slate-200 text-slate-400 px-4 py-1.5 rounded-lg font-semibold shadow-none cursor-not-allowed text-xs"
                      >
                        Application Closed
                      </button>
                    </div>
                  );
                }

                return (
                  <button
                    type="button"
                    onClick={() => {
                      const job = selectedJobForModal;
                      setSelectedJobForModal(null);
                      onSelectJobForApply(job);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 rounded-lg font-semibold shadow-2xs flex items-center gap-1.5 text-xs cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Apply for this Position</span>
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};