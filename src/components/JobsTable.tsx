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
  fontFamily: "'DM Sans', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

const PORTAL_HEADING_STYLE: React.CSSProperties = {
  fontFamily: "'Cormorant Garamond', Georgia, serif",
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
      className="w-full space-y-3.5 text-xs leading-normal font-normal tabular-nums text-[#0F172A]"
      style={PORTAL_SANS_STYLE}
    >
      {/* Official CSC & DA-BFAR Banner (AdminPortal Palette) */}
      <div className="w-full bg-white border border-[#DCE2E8] border-l-4 border-l-[#0F3557] px-4 py-3.5 rounded-md shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2
              className="font-bold text-[#0F3557] text-base sm:text-lg tracking-wide leading-snug"
              style={PORTAL_HEADING_STYLE}
            >
              DA-BFAR Central Office Plantilla Vacancies
            </h2>
            <span className="bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/60 text-[10px] font-bold px-2 py-0.5 rounded-xs uppercase tracking-wider whitespace-nowrap">
              Central Office (NCR) &bull; Quezon City
            </span>
            <span className="bg-[#0F3557] text-white text-[10px] font-bold px-2 py-0.5 rounded-xs uppercase tracking-wider whitespace-nowrap">
              RA 7041 / CSC Compliant
            </span>
          </div>
          <p className="text-[11px] leading-relaxed font-normal text-[#475569]">
            Official publication of authorized Plantilla positions at{' '}
            <strong className="font-semibold text-[#0F172A]">
              BFAR Central Office, Fisheries Building Complex, BPI Compound, Brgy. Vasra, Visayas
              Avenue, Diliman, Quezon City
            </strong>
            . Synchronized with{' '}
            <a
              href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
              target="_blank"
              rel="noreferrer"
              className="text-[#0F3557] font-semibold underline hover:text-[#024794] inline-flex items-center gap-0.5"
            >
              bfar.da.gov.ph/opportunities/job-vacancies-careers
              <ExternalLink className="w-2.5 h-2.5 ml-0.5 inline text-[#C69214]" />
            </a>
            .
          </p>
        </div>
        <div className="flex items-center shrink-0">
          <a
            href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
            target="_blank"
            rel="noreferrer"
            className="h-8 bg-[#071A2F] hover:bg-[#0F3557] text-white border border-[#C69214]/50 px-3 rounded-xs text-[11px] font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors whitespace-nowrap"
          >
            <span>Verify on Official Portal</span>
            <ExternalLink className="w-3 h-3 text-[#C69214]" />
          </a>
        </div>
      </div>

      {/* Main Vacancies Card (AdminPortal Palette) */}
      <div className="w-full bg-white rounded-md shadow-2xs border border-[#DCE2E8] overflow-hidden">
        {/* Filter & Search Bar */}
        <div className="vacancies-filter-bar px-4 py-3 bg-[#F6F7F9] border-b border-[#DCE2E8] flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#0F172A] whitespace-nowrap">
              <span className="text-[#475569]">Show</span>
              <select
                value={entriesPerPage}
                onChange={(e) => {
                  setEntriesPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="h-7 bg-white border border-[#DCE2E8] rounded-xs px-2 text-[11px] font-semibold text-[#0F172A] tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] cursor-pointer"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
              </select>
              <span className="text-[#475569]">entries</span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] whitespace-nowrap">
              <span className="font-bold text-[#0F172A]">Division:</span>
              <select
                value={divisionFilter}
                onChange={(e) => {
                  setDivisionFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-7 bg-white border border-[#DCE2E8] rounded-xs px-2 text-[11px] font-semibold text-[#0F172A] focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] max-w-[180px] cursor-pointer"
              >
                {divisions.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Divisions' : d}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] whitespace-nowrap">
              <span className="font-bold text-[#0F172A]">Salary Grade:</span>
              <select
                value={sgFilter}
                onChange={(e) => {
                  setSgFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-7 bg-white border border-[#DCE2E8] rounded-xs px-2 text-[11px] font-bold text-[#0F3557] tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] cursor-pointer"
              >
                {salaryGrades.map((sg) => (
                  <option key={sg} value={sg}>
                    {sg === 'All' ? 'All Grades' : sg}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] whitespace-nowrap">
              <span className="font-bold text-[#0F172A]">Publication Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'All' | 'Open' | 'Expired');
                  setCurrentPage(1);
                }}
                className="h-7 bg-white border border-[#DCE2E8] rounded-xs px-2 text-[11px] font-semibold text-[#0F172A] focus:outline-hidden focus:ring-2 focus:ring-[#0F3557] cursor-pointer"
              >
                <option value="All">All Publications</option>
                <option value="Open">Active (Open for Application)</option>
                <option value="Expired">Closed / Expired</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-bold text-[#0F172A] whitespace-nowrap">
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
                className="h-7 w-48 sm:w-56 bg-white border border-[#DCE2E8] rounded-xs pl-7 pr-6 text-[11px] font-normal text-[#0F172A] focus:outline-hidden focus:ring-2 focus:ring-[#0F3557]"
              />
              <Search className="w-3 h-3 text-[#475569] absolute left-2.5 top-2" />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-2 top-1 text-[#475569] hover:text-[#0F172A] text-[11px] cursor-pointer"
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
          <table className="w-full text-xs leading-normal font-normal tabular-nums border-collapse">
            <thead>
              <tr
                className="bg-[#0F3557] text-white font-bold border-b-2 border-[#C69214] select-none"
                style={{ backgroundColor: '#0F3557', color: '#ffffff' }}
              >
                <th
                  onClick={() => handleSort('positionTitle')}
                  style={{ textAlign: 'left', verticalAlign: 'middle' }}
                  className="py-3 px-4 cursor-pointer hover:bg-[#071A2F] transition-colors"
                >
                  <div className="inline-flex items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider">
                      Position Title &amp; Division
                    </span>
                    <ArrowUpDown className="w-3 h-3 opacity-80 shrink-0" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('salaryGrade')}
                  style={{ textAlign: 'center', verticalAlign: 'middle' }}
                  className="py-3 px-3 cursor-pointer hover:bg-[#071A2F] transition-colors whitespace-nowrap"
                >
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <span className="text-[#C69214] font-bold uppercase tracking-wider text-[11px]">
                      Salary Grade
                    </span>
                    <ArrowUpDown className="w-3 h-3 opacity-80 shrink-0" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('itemNo')}
                  style={{ textAlign: 'center', verticalAlign: 'middle' }}
                  className="py-3 px-3 cursor-pointer hover:bg-[#071A2F] transition-colors whitespace-nowrap"
                >
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider">
                      Plantilla Item No.
                    </span>
                    <ArrowUpDown className="w-3 h-3 opacity-80 shrink-0" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('postingDate')}
                  style={{ textAlign: 'center', verticalAlign: 'middle' }}
                  className="py-3 px-3 cursor-pointer hover:bg-[#071A2F] transition-colors whitespace-nowrap"
                >
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider">
                      Date Posted
                    </span>
                    <ArrowUpDown className="w-3 h-3 opacity-80 shrink-0" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort('closingDate')}
                  style={{ textAlign: 'center', verticalAlign: 'middle' }}
                  className="py-3 px-3 cursor-pointer hover:bg-[#071A2F] transition-colors whitespace-nowrap"
                >
                  <div className="inline-flex items-center justify-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider">
                      Application Deadline
                    </span>
                    <ArrowUpDown className="w-3 h-3 opacity-80 shrink-0" />
                  </div>
                </th>
                <th
                  style={{ textAlign: 'center', verticalAlign: 'middle' }}
                  className="py-3 px-4 whitespace-nowrap"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider">
                    Official Notice &amp; Action
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE2E8]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#475569] font-normal">
                    <div className="inline-block animate-spin rounded-full h-5 w-5 border-2 border-[#0F3557] border-t-transparent mb-1.5"></div>
                    <p className="text-xs">Loading vacancies from BFAR Central Office database...</p>
                  </td>
                </tr>
              ) : displayedJobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center px-4">
                    <div className="max-w-md mx-auto space-y-2">
                      <div className="w-9 h-9 rounded-xs bg-[#FBF7EC] border border-[#C69214]/60 text-[#0F3557] flex items-center justify-center mx-auto shadow-2xs">
                        <Building className="w-4 h-4 text-[#0F3557]" />
                      </div>
                      <h4 className="text-xs sm:text-sm font-bold text-[#0F172A]">
                        {jobs.length === 0
                          ? 'No official job vacancies are currently available.'
                          : 'No job vacancies match your selected filters.'}
                      </h4>
                      <p className="text-[11px] font-normal text-[#475569]">
                        {jobs.length === 0
                          ? 'All official plantilla openings are synchronized with the DA-BFAR Careers directory (https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/). Check back when new vacancies are published.'
                          : 'Try resetting your division, salary grade, or publication status filters to view all official vacancies.'}
                      </p>
                      <div className="pt-1">
                        <a
                          href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
                          target="_blank"
                          rel="noreferrer"
                          className="h-7 inline-flex items-center gap-1.5 px-3 rounded-xs bg-[#0F3557] text-white text-[11px] font-bold hover:bg-[#071A2F] transition-colors shadow-2xs"
                        >
                          <span>Visit Official BFAR Careers Page</span>
                          <ExternalLink className="w-3 h-3 text-[#C69214]" />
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
                          ? 'bg-[#F6F7F9]/90 hover:bg-[#FBF7EC]/60'
                          : idx % 2 === 0
                          ? 'bg-white hover:bg-[#F6F7F9]'
                          : 'bg-[#F6F7F9]/50 hover:bg-[#F6F7F9]'
                      }`}
                    >
                      <td
                        style={{ textAlign: 'left', verticalAlign: 'middle' }}
                        className={`py-3 px-4 ${
                          isOpenVacancy
                            ? 'border-l-4 border-l-[#C69214]'
                            : 'border-l-4 border-l-[#DCE2E8]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="font-bold text-[#0F3557] text-[13px] hover:text-[#071A2F] hover:underline cursor-pointer leading-snug"
                            onClick={() => setSelectedJobForModal(job)}
                          >
                            {job.positionTitle}
                          </span>
                          {isOpenVacancy && (
                            <span className="px-1.5 py-0.5 rounded-xs bg-[#0F3557] text-white text-[10px] font-bold leading-none whitespace-nowrap">
                              Open Position
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-[#0F172A] mt-0.5 line-clamp-1">
                          {job.division}
                        </div>
                        <div className="text-[11px] text-[#475569] mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-[#0F172A]">
                            {job.office || 'BFAR Central Office'}
                          </span>
                          <span>&bull;</span>
                          <span className="bg-emerald-50 text-[#0D4F3C] font-bold px-1.5 py-0.5 rounded-xs border border-emerald-200 text-[10px] leading-none whitespace-nowrap">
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
                            className="inline-flex items-center px-2 py-0.5 rounded-xs text-[10px] font-bold bg-[#0F3557] text-white tracking-wider leading-tight"
                          >
                            SALARY GRADE {job.salaryGrade}
                          </span>
                          <span className="text-[11px] text-[#475569] font-normal">
                            {getSgLevelLabel(job.salaryGrade)}
                          </span>
                        </div>
                      </td>

                      <td
                        style={{ textAlign: 'center', verticalAlign: 'middle' }}
                        className="py-3 px-3 whitespace-nowrap"
                      >
                        <div className="inline-flex flex-col items-center">
                          <span className="text-[11px] font-bold text-[#0F172A] bg-white px-2 py-0.5 rounded-xs border border-[#DCE2E8] inline-block leading-tight tabular-nums">
                            {itemNo || 'N/A'}
                          </span>
                          <span className="text-[11px] text-[#475569] block mt-0.5 font-normal">
                            {job.plantillaType || 'Permanent'} Plantilla Item
                          </span>
                        </div>
                      </td>

                      <td
                        style={{ textAlign: 'center', verticalAlign: 'middle' }}
                        className="py-3 px-3 text-[#0F172A] whitespace-nowrap text-[11px] font-semibold tabular-nums"
                      >
                        {postedDate || 'N/A'}
                      </td>

                      <td
                        style={{ textAlign: 'center', verticalAlign: 'middle' }}
                        className="py-3 px-3 whitespace-nowrap"
                      >
                        <div className="inline-flex flex-col items-center">
                          <span
                            className={`px-2 py-0.5 rounded-xs border text-[11px] inline-flex items-center gap-1 font-bold leading-tight tabular-nums ${
                              isExpired
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-[#FBF7EC] text-[#071A2F] border-[#C69214]/70'
                            }`}
                          >
                            <Clock
                              className={`w-2.5 h-2.5 shrink-0 ${
                                isExpired ? 'text-rose-600' : 'text-[#C69214]'
                              }`}
                            />
                            <span>{deadline || 'N/A'}</span>
                          </span>
                          {isExpired ? (
                            <span className="block text-[11px] text-rose-700 font-bold mt-0.5">
                              Application Closed (Deadline Passed)
                            </span>
                          ) : (
                            <span className="block text-[11px] text-[#0D4F3C] font-bold mt-0.5">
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
                            className="h-7 bg-white hover:bg-[#F6F7F9] text-[#0F3557] border border-[#DCE2E8] px-2.5 rounded-xs text-[11px] font-bold shadow-2xs inline-flex items-center gap-1 transition-all"
                            title="View Official Vacancy Announcement on bfar.da.gov.ph"
                          >
                            <span>Notice</span>
                            <ExternalLink className="w-2.5 h-2.5 text-[#C69214]" />
                          </a>

                          <button
                            type="button"
                            onClick={() => setSelectedJobForModal(job)}
                            className="h-7 bg-white hover:bg-[#F6F7F9] text-[#0F172A] border border-[#DCE2E8] px-2.5 rounded-xs text-[11px] font-bold shadow-2xs inline-flex items-center gap-1 transition-all cursor-pointer"
                            title="View Qualification Standards and Details"
                          >
                            <Eye className="w-2.5 h-2.5 text-[#0F3557]" />
                            <span>Details</span>
                          </button>

                          {isExpired ? (
                            <button
                              type="button"
                              disabled
                              className="h-7 bg-slate-200 text-slate-400 px-3 rounded-xs text-[11px] font-bold cursor-not-allowed shadow-none inline-flex items-center justify-center"
                              title="The application deadline for this position has passed"
                            >
                              <span>Closed</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectJobForApply(job)}
                              className="h-7 bg-[#0D4F3C] hover:bg-[#093B2C] text-white px-3 rounded-xs text-[11px] font-bold shadow-2xs inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                              title="Apply for this Plantilla Vacancy"
                            >
                              <Sparkles className="w-2.5 h-2.5 text-[#C69214]" />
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
        <div className="px-4 py-2.5 bg-[#F6F7F9] border-t border-[#DCE2E8] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-normal text-[#475569] tabular-nums">
          <div>
            Showing{' '}
            <strong className="font-bold text-[#0F172A]">
              {totalEntries === 0 ? 0 : startIndex + 1}
            </strong>{' '}
            to{' '}
            <strong className="font-bold text-[#0F172A]">
              {Math.min(startIndex + entriesPerPage, totalEntries)}
            </strong>{' '}
            of <strong className="font-bold text-[#0F172A]">{totalEntries}</strong> Plantilla entries
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage === 1}
              className="h-7 px-2.5 rounded-xs border border-[#DCE2E8] bg-white hover:bg-[#F6F7F9] disabled:opacity-50 text-[11px] font-semibold text-[#0F172A] cursor-pointer inline-flex items-center"
            >
              Previous
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
              <button
                key={pg}
                type="button"
                onClick={() => setCurrentPage(pg)}
                className={`h-7 min-w-[1.75rem] px-2 rounded-xs text-[11px] font-bold cursor-pointer inline-flex items-center justify-center ${
                  currentPage === pg
                    ? 'bg-[#0F3557] text-white'
                    : 'bg-white border border-[#DCE2E8] text-[#0F172A] hover:bg-[#F6F7F9]'
                }`}
              >
                {pg}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage === totalPages || totalPages === 0}
              className="h-7 px-2.5 rounded-xs border border-[#DCE2E8] bg-white hover:bg-[#F6F7F9] disabled:opacity-50 text-[11px] font-semibold text-[#0F172A] cursor-pointer inline-flex items-center"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Plantilla Vacancy Detail Modal */}
      {selectedJobForModal && (
        <div
          className="fixed inset-0 z-50 bg-[#071A2F]/65 backdrop-blur-xs flex items-center justify-center p-4 text-xs leading-normal font-normal tabular-nums"
          style={PORTAL_SANS_STYLE}
        >
          <div className="bg-white rounded-md max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-xl border border-[#DCE2E8]">
            <div className="bg-[#0F3557] text-white p-4 sm:p-5 sticky top-0 z-10 flex items-start justify-between gap-4 border-b-2 border-[#C69214]">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="bg-[#C69214] text-[#071A2F] text-[10px] font-bold px-2 py-0.5 rounded-xs uppercase">
                    SALARY GRADE {selectedJobForModal.salaryGrade}
                  </span>
                  <span className="bg-white/15 text-white text-[11px] font-bold px-2 py-0.5 rounded-xs border border-white/20 tabular-nums">
                    {getItemNumber(selectedJobForModal)}
                  </span>
                  <span className="bg-[#0D4F3C] text-white text-[11px] px-2 py-0.5 rounded-xs font-bold border border-emerald-400/30">
                    {selectedJobForModal.plantillaType}
                  </span>
                </div>
                <h3
                  className="text-lg sm:text-xl font-bold leading-snug tracking-wide"
                  style={PORTAL_HEADING_STYLE}
                >
                  {selectedJobForModal.positionTitle}
                </h3>
                <p className="text-[11px] text-slate-200 mt-0.5 flex items-center gap-1.5 font-normal">
                  <Building className="w-3.5 h-3.5 shrink-0 text-[#C69214]" />
                  <span>{selectedJobForModal.division} &bull; BFAR Central Office</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJobForModal(null)}
                className="text-white/80 hover:text-white p-1 rounded-xs hover:bg-white/10 text-base cursor-pointer"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 text-xs leading-relaxed font-normal text-[#475569]">
              <div className="bg-[#F6F7F9] border border-[#DCE2E8] p-3.5 rounded-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xs bg-[#0F3557] text-white flex items-center justify-center font-bold text-xs shadow-2xs shrink-0">
                    SG{selectedJobForModal.salaryGrade}
                  </div>
                  <div>
                    <span className="text-[10px] text-[#475569] uppercase font-bold tracking-wider block">
                      Civil Service Position Level
                    </span>
                    <h4 className="text-xs sm:text-sm font-bold text-[#0F172A]">
                      Official Salary Grade {selectedJobForModal.salaryGrade} (
                      {getSgLevelLabel(selectedJobForModal.salaryGrade)})
                    </h4>
                    <p className="text-[11px] text-[#475569] font-normal">
                      Standard CSC compensation scale applies (monthly monetary rates strictly masked
                      for privacy).
                    </p>
                  </div>
                </div>
                <div className="sm:text-right text-xs space-y-1">
                  <div>
                    <span className="text-[10px] text-[#475569] uppercase font-bold block">
                      Application Deadline
                    </span>
                    <span className="font-bold text-[#071A2F] bg-[#FBF7EC] px-2 py-0.5 rounded-xs border border-[#C69214]/70 inline-block text-[11px] tabular-nums">
                      {getClosingDate(selectedJobForModal)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#475569] block font-normal tabular-nums">
                      Posted: {getPostingDate(selectedJobForModal)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-[#F6F7F9] p-3 rounded-xs border border-[#DCE2E8] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0D4F3C] shrink-0" />
                  <div className="text-xs">
                    <span className="font-bold text-[#0F172A] block">
                      Verified Official Publication
                    </span>
                    <span className="text-[11px] text-[#475569] font-normal">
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xs bg-white hover:bg-[#F6F7F9] text-[#0F3557] border border-[#DCE2E8] font-bold text-xs shadow-2xs transition-colors"
                  >
                    <span>View Official Announcement</span>
                    <ExternalLink className="w-3 h-3 text-[#C69214]" />
                  </a>
                </div>
              </div>

              {selectedJobForModal.attachedDocuments &&
                selectedJobForModal.attachedDocuments.length > 0 && (
                  <div className="bg-[#FBF7EC] p-3 rounded-xs border border-[#C69214]/50">
                    <span className="text-[11px] font-bold text-[#0F3557] uppercase tracking-wider block mb-1.5 flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-[#0F3557]" />
                      <span>Official Attached Vacancy Notice Documents</span>
                    </span>
                    <div className="space-y-1">
                      {selectedJobForModal.attachedDocuments.map((doc, dIdx) => (
                        <a
                          key={dIdx}
                          href={doc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between bg-white p-2 rounded-xs border border-[#DCE2E8] hover:border-[#0F3557] text-xs transition-colors"
                        >
                          <span className="font-semibold text-[#0F172A] truncate">{doc.name}</span>
                          <span className="text-[11px] font-bold text-[#0F3557] flex items-center gap-1 shrink-0 ml-2">
                            <span>View Announcement</span>
                            <ExternalLink className="w-3 h-3 text-[#C69214]" />
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

              <div>
                <h4
                  className="text-sm sm:text-base font-bold text-[#0F172A] tracking-wide mb-2 flex items-center gap-1.5"
                  style={PORTAL_HEADING_STYLE}
                >
                  <BadgeCheck className="w-4 h-4 text-[#0F3557]" />
                  <span>CSC Qualification Standards (QS) Requirements</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 bg-[#F6F7F9] rounded-xs border border-[#DCE2E8]">
                    <span className="font-bold text-[#0F3557] block mb-0.5">Education</span>
                    <p className="text-[#475569] font-normal leading-relaxed">
                      {selectedJobForModal.qualificationStandards.education}
                    </p>
                  </div>
                  <div className="p-3 bg-[#F6F7F9] rounded-xs border border-[#DCE2E8]">
                    <span className="font-bold text-[#0F3557] block mb-0.5">Experience</span>
                    <p className="text-[#475569] font-normal leading-relaxed">
                      {selectedJobForModal.qualificationStandards.experience}
                    </p>
                  </div>
                  <div className="p-3 bg-[#F6F7F9] rounded-xs border border-[#DCE2E8]">
                    <span className="font-bold text-[#0F3557] block mb-0.5">Training</span>
                    <p className="text-[#475569] font-normal leading-relaxed">
                      {selectedJobForModal.qualificationStandards.training}
                    </p>
                    <span className="text-[11px] text-[#071A2F] block mt-1 font-normal">
                      *Note: Only formal learning &amp; development counts. Facilitator/RP roles
                      excluded.
                    </span>
                  </div>
                  <div className="p-3 bg-[#F6F7F9] rounded-xs border border-[#DCE2E8]">
                    <span className="font-bold text-[#0F3557] block mb-0.5">Eligibility</span>
                    <p className="text-[#475569] font-normal leading-relaxed">
                      {selectedJobForModal.qualificationStandards.eligibility}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h4
                  className="text-sm sm:text-base font-bold text-[#0F172A] tracking-wide mb-1.5"
                  style={PORTAL_HEADING_STYLE}
                >
                  Key Duties and Responsibilities
                </h4>
                <ul className="space-y-1 list-disc list-inside bg-[#F6F7F9] p-3.5 rounded-xs border border-[#DCE2E8] text-[#475569] text-xs font-normal leading-relaxed">
                  {selectedJobForModal.dutiesAndResponsibilities.map((duty, idx) => (
                    <li key={idx}>{duty}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h4
                  className="text-sm sm:text-base font-bold text-[#0F172A] tracking-wide mb-1.5"
                  style={PORTAL_HEADING_STYLE}
                >
                  Required Competencies
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedJobForModal.competencies.map((comp, idx) => (
                    <span
                      key={idx}
                      className="bg-[#FBF7EC] text-[#071A2F] border border-[#C69214]/60 px-2 py-0.5 rounded-xs text-[11px] font-bold"
                    >
                      {comp}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-3.5 bg-[#F6F7F9] border-t border-[#DCE2E8] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSelectedJobForModal(null)}
                className="px-3.5 py-1.5 border border-[#DCE2E8] bg-white rounded-xs text-[#0F172A] hover:bg-[#F6F7F9] font-bold text-xs cursor-pointer"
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
                      <span className="text-[11px] text-rose-700 font-bold hidden sm:inline">
                        Notice: Application deadline has passed.
                      </span>
                      <button
                        type="button"
                        disabled
                        className="bg-slate-200 text-slate-400 px-4 py-1.5 rounded-xs font-bold shadow-none cursor-not-allowed text-xs"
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
                    className="bg-[#0D4F3C] hover:bg-[#093B2C] text-white px-4 py-1.5 rounded-xs font-bold shadow-2xs flex items-center gap-1.5 text-xs cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#C69214]" />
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