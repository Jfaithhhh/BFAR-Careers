import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';

const PORTAL_SANS_STYLE: React.CSSProperties = {
  fontFamily:
    "'DM Sans', 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};

export const Footer: React.FC = () => {
  const [govSealSrcIdx, setGovSealSrcIdx] = useState(0);
  const [bfarLogoSrcIdx, setBfarLogoSrcIdx] = useState(0);

  const govSealCandidates = [
    '/assets/ph_coat_of_arms_transparent.png',
    '/assets/ph_coat_of_arms.png',
    '/govph-seal.png',
  ];
  const bfarLogoCandidates = [
    '/assets/bfar_da_logo_transparent.png',
    '/assets/bfar_da_logo.png',
    '/bfar-logo.png',
  ];

  const activeGovSealSrc =
    govSealSrcIdx < govSealCandidates.length ? govSealCandidates[govSealSrcIdx] : null;
  const activeBfarLogoSrc =
    bfarLogoSrcIdx < bfarLogoCandidates.length ? bfarLogoCandidates[bfarLogoSrcIdx] : null;

  return (
    <footer
      className="w-full bg-[#0F3557] text-white border-t-2 border-[#C69214] tabular-nums"
      style={PORTAL_SANS_STYLE}
    >
      <div className="w-full px-4 sm:px-6 lg:px-8 py-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs leading-[1.55]">
          {/* Column 1: Agency & Seal */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 shrink-0 bg-white px-2 py-1 rounded-xs border border-[#DCE2E8] shadow-2xs">
                {activeGovSealSrc && (
                  <img
                    src={activeGovSealSrc}
                    alt="Republic of the Philippines Seal"
                    onError={() => setGovSealSrcIdx((prev) => prev + 1)}
                    className="w-9 h-9 object-contain"
                  />
                )}
                {activeBfarLogoSrc && (
                  <img
                    src={activeBfarLogoSrc}
                    alt="Department of Agriculture - BFAR Logo"
                    onError={() => setBfarLogoSrcIdx((prev) => prev + 1)}
                    className="w-9 h-9 object-contain"
                  />
                )}
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-white">
                  Republic of the Philippines
                </p>
                <p className="text-xs text-[#FBF7EC] font-medium">
                  Department of Agriculture &bull; DA-BFAR
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-200 font-normal">
              All content is in the public domain unless otherwise stated. Bureau of Fisheries and
              Aquatic Resources (BFAR) Recruitment &amp; Selection Unit, Fisheries Building
              Complex, BPI Compound, Brgy. Vasra, Visayas Avenue, Diliman, Quezon City.
            </p>

            <span className="inline-block bg-[#071A2F] text-[#FBF7EC] border border-[#C69214]/60 text-[11px] font-bold px-2 py-0.5 rounded-xs uppercase tracking-wide">
              HRMIS Version 2.4-AT
            </span>
          </div>

          {/* Column 2: About GOVPH */}
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#FBF7EC]">
              About GOVPH
            </h2>
            <p className="text-xs text-slate-200 font-normal">
              Learn more about the Philippine government, its structure, how government works and
              the people behind it.
            </p>
            <ul className="space-y-1 text-xs">
              <li>
                <a
                  href="https://www.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FBF7EC] inline-flex items-center gap-1 underline-offset-2 hover:underline font-medium"
                >
                  <span>GOV.PH</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]" />
                </a>
              </li>
              <li>
                <a
                  href="https://data.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FBF7EC] inline-flex items-center gap-1 underline-offset-2 hover:underline font-medium"
                >
                  <span>Open Data Portal</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.officialgazette.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FBF7EC] inline-flex items-center gap-1 underline-offset-2 hover:underline font-medium"
                >
                  <span>Official Gazette</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]" />
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Government Links */}
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#FBF7EC]">
              Government Links
            </h2>
            <ul className="space-y-1 text-xs">
              <li>
                <a
                  href="https://op-proper.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FBF7EC] inline-flex items-center gap-1 underline-offset-2 hover:underline font-medium"
                >
                  <span>Office of the President</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.da.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FBF7EC] inline-flex items-center gap-1 underline-offset-2 hover:underline font-medium"
                >
                  <span>Department of Agriculture (DA)</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]" />
                </a>
              </li>
              <li>
                <a
                  href="https://csc.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FBF7EC] inline-flex items-center gap-1 underline-offset-2 hover:underline font-medium"
                >
                  <span>Civil Service Commission (CSC Careers)</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#FBF7EC] hover:underline font-bold"
                >
                  BFAR Careers &amp; Vacancies (bfar.da.gov.ph/careers)
                </a>
              </li>
              <li>
                <a
                  href="https://www.bfar.da.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FBF7EC] underline-offset-2 hover:underline font-medium"
                >
                  BFAR Official Portal (bfar.da.gov.ph)
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Equal Opportunity Principle */}
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#FBF7EC]">
              Equal Opportunity Principle
            </h2>
            <p className="text-xs text-slate-200 font-normal">
              The Bureau of Fisheries and Aquatic Resources adheres to the Civil Service
              Commission&apos;s Equal Employment Opportunity Principle (EEOP). There shall be no
              discrimination in the selection of employees on account of age, sex, sexual orientation
              and gender identity, civil status, disability, religion, ethnicity, or political
              affiliation.
            </p>
            <p className="text-xs text-[#FBF7EC] font-bold">
              Hotline: (02) 8539-5685 &bull; Email: hrmpsb@bfar.da.gov.ph
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Strip */}
      <div className="w-full bg-[#071A2F] border-t border-white/15 px-4 sm:px-6 lg:px-8 py-1.5 text-center text-xs text-slate-200">
        Bureau of Fisheries and Aquatic Resources &bull; Department of Agriculture &bull; Republic
        of the Philippines. All Rights Reserved.
      </div>
    </footer>
  );
};