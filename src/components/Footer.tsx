import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';

const MERRIWEATHER_FONT_STYLE: React.CSSProperties = {
  fontFamily: "'Merriweather', Georgia, 'Times New Roman', serif",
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
      className="w-full bg-[#024794] text-white border-t-2 border-[#C69214]"
      style={MERRIWEATHER_FONT_STYLE}
    >
      <div className="w-full px-4 sm:px-6 lg:px-8 py-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-[11px] leading-relaxed">
          {/* Column 1: Agency & Seal */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 shrink-0 bg-white px-2 py-1 rounded-xs">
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
                <p className="text-[10px] font-bold uppercase tracking-wide text-white">
                  Republic of the Philippines
                </p>
                <p className="text-[10px] text-[#FCD34D] font-normal">
                  Department of Agriculture &bull; DA-BFAR
                </p>
              </div>
            </div>

            <p className="text-[10px] text-sky-100 font-normal">
              All content is in the public domain unless otherwise stated. Bureau of Fisheries and
              Aquatic Resources (BFAR) Recruitment &amp; Selection Unit, Fisheries Building
              Complex, BPI Compound, Brgy. Vasra, Visayas Avenue, Diliman, Quezon City.
            </p>

            <span className="inline-block bg-[#033670] text-[#FCD34D] border border-[#C69214]/50 text-[9px] font-bold px-2 py-0.5 rounded-xs uppercase tracking-wide">
              HRMIS Version 2.4-AT
            </span>
          </div>

          {/* Column 2: About GOVPH */}
          <div className="space-y-1.5">
            <h2 className="text-[10px] font-bold uppercase tracking-wider text-[#FCD34D]">
              About GOVPH
            </h2>
            <p className="text-[10px] text-sky-100 font-normal">
              Learn more about the Philippine government, its structure, how government works and
              the people behind it.
            </p>
            <ul className="space-y-1 text-[10px]">
              <li>
                <a
                  href="https://www.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FCD34D] inline-flex items-center gap-1 underline-offset-2 hover:underline"
                >
                  <span>GOV.PH</span>
                  <ExternalLink className="w-3 h-3 text-[#FCD34D]" />
                </a>
              </li>
              <li>
                <a
                  href="https://data.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FCD34D] inline-flex items-center gap-1 underline-offset-2 hover:underline"
                >
                  <span>Open Data Portal</span>
                  <ExternalLink className="w-3 h-3 text-[#FCD34D]" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.officialgazette.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FCD34D] inline-flex items-center gap-1 underline-offset-2 hover:underline"
                >
                  <span>Official Gazette</span>
                  <ExternalLink className="w-3 h-3 text-[#FCD34D]" />
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Government Links */}
          <div className="space-y-1.5">
            <h2 className="text-[10px] font-bold uppercase tracking-wider text-[#FCD34D]">
              Government Links
            </h2>
            <ul className="space-y-1 text-[10px]">
              <li>
                <a
                  href="https://op-proper.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FCD34D] inline-flex items-center gap-1 underline-offset-2 hover:underline"
                >
                  <span>Office of the President</span>
                  <ExternalLink className="w-3 h-3 text-[#FCD34D]" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.da.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FCD34D] inline-flex items-center gap-1 underline-offset-2 hover:underline"
                >
                  <span>Department of Agriculture (DA)</span>
                  <ExternalLink className="w-3 h-3 text-[#FCD34D]" />
                </a>
              </li>
              <li>
                <a
                  href="https://csc.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FCD34D] inline-flex items-center gap-1 underline-offset-2 hover:underline"
                >
                  <span>Civil Service Commission (CSC Careers)</span>
                  <ExternalLink className="w-3 h-3 text-[#FCD34D]" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#FCD34D] hover:underline font-bold"
                >
                  BFAR Careers &amp; Vacancies (bfar.da.gov.ph/careers)
                </a>
              </li>
              <li>
                <a
                  href="https://www.bfar.da.gov.ph/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white hover:text-[#FCD34D]"
                >
                  BFAR Official Portal (bfar.da.gov.ph)
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Equal Opportunity Principle */}
          <div className="space-y-1.5">
            <h2 className="text-[10px] font-bold uppercase tracking-wider text-[#FCD34D]">
              Equal Opportunity Principle
            </h2>
            <p className="text-[10px] text-sky-100 font-normal">
              The Bureau of Fisheries and Aquatic Resources adheres to the Civil Service
              Commission&apos;s Equal Employment Opportunity Principle (EEOP). There shall be no
              discrimination in the selection of employees on account of age, sex, sexual orientation
              and gender identity, civil status, disability, religion, ethnicity, or political
              affiliation.
            </p>
            <p className="text-[10px] text-[#FCD34D] font-bold">
              Hotline: (02) 8539-5685 &bull; Email: hrmpsb@bfar.da.gov.ph
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Strip */}
      <div className="w-full bg-[#071A2F] border-t border-white/15 px-4 sm:px-6 lg:px-8 py-1.5 text-center text-[10px] text-sky-100">
        Bureau of Fisheries and Aquatic Resources &bull; Department of Agriculture &bull; Republic
        of the Philippines. All Rights Reserved.
      </div>
    </footer>
  );
};