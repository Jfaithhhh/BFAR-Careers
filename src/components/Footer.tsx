import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';

const FOOTER_FONT_STYLE: React.CSSProperties = {
  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

const SERIF_HEADING_STYLE: React.CSSProperties = {
  fontFamily: "'Cormorant Garamond', Georgia, serif",
};

export const Footer: React.FC = () => {
  const [coatOfArmsError, setCoatOfArmsError] = useState(false);
  const [bfarLogoError, setBfarLogoError] = useState(false);

  const showSealContainer = !coatOfArmsError || !bfarLogoError;

  return (
    <footer
      style={FOOTER_FONT_STYLE}
      className="w-full bg-[#0F3557] text-slate-200 text-xs mt-12 border-t-4 border-[#C69214] shadow-xs"
    >
      <div className="w-full px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              {showSealContainer && (
                <div className="h-12 w-auto rounded-xl bg-white px-2.5 py-1 flex items-center gap-2 border border-[#DCE2E8] shadow-xs shrink-0">
                  {!coatOfArmsError && (
                    <img
                      src="/assets/ph_coat_of_arms.png"
                      alt="Coat of Arms of the Philippines"
                      onError={() => setCoatOfArmsError(true)}
                      className="h-9 w-auto object-contain"
                    />
                  )}
                  {!bfarLogoError && (
                    <img
                      src="/assets/bfar_da_logo.png"
                      alt="DA-BFAR Official Logo"
                      onError={() => setBfarLogoError(true)}
                      className="h-9 w-auto object-contain"
                    />
                  )}
                </div>
              )}
              <div className="min-w-0">
                <span
                  className="font-bold text-white text-base block leading-tight tracking-wide"
                  style={SERIF_HEADING_STYLE}
                >
                  REPUBLIC OF THE PHILIPPINES
                </span>
                <span className="text-[11px] text-[#C69214] font-semibold block mt-0.5">
                  Department of Agriculture &bull; DA-BFAR
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-200/90 leading-relaxed">
              All content is in the public domain unless otherwise stated. Bureau of Fisheries and
              Aquatic Resources (BFAR) Recruitment &amp; Selection Unit, PCA Bldg., Elliptical Road,
              Diliman, Quezon City, Metro Manila.
            </p>

            <div className="pt-1">
              <span className="inline-block bg-[#071A2F] text-[#C69214] border border-[#C69214]/40 text-[11px] px-2.5 py-0.5 rounded font-mono font-semibold">
                HRMIS Version 2.4-AI
              </span>
            </div>
          </div>

          <div>
            <h4
              className="font-bold text-white text-base uppercase tracking-wider mb-3"
              style={SERIF_HEADING_STYLE}
            >
              ABOUT GOVPH
            </h4>
            <p className="text-xs text-slate-200/90 leading-relaxed mb-3">
              Learn more about the Philippine government, its structure, how government works and the
              people behind it.
            </p>
            <ul className="space-y-2 text-xs">
              <li>
                <a
                  href="https://www.gov.ph"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#C69214] inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>GOV.PH</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]/80 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://data.gov.ph"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#C69214] inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Open Data Portal</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]/80 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.officialgazette.gov.ph"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#C69214] inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Official Gazette</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]/80 shrink-0" />
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4
              className="font-bold text-white text-base uppercase tracking-wider mb-3"
              style={SERIF_HEADING_STYLE}
            >
              GOVERNMENT LINKS
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <a
                  href="https://president.gov.ph"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#C69214] inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Office of the President</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]/80 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://da.gov.ph"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#C69214] inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Department of Agriculture (DA)</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]/80 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://csc.gov.ph"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#C69214] inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Civil Service Commission (CSC Careers)</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]/80 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#C69214] hover:text-amber-300 font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>BFAR Careers &amp; Vacancies (bfar.da.gov.ph)</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214] shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://portal.bfar.da.gov.ph/login"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#C69214] inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>BFAR Official Portal (portal.bfar.da.gov.ph)</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]/80 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://hrmisv2.bfar.da.gov.ph/login"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#C69214] inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>BFAR HRMIS (hrmisv2.bfar.da.gov.ph)</span>
                  <ExternalLink className="w-3 h-3 text-[#C69214]/80 shrink-0" />
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4
              className="font-bold text-white text-base uppercase tracking-wider mb-3"
              style={SERIF_HEADING_STYLE}
            >
              EQUAL OPPORTUNITY PRINCIPLE
            </h4>
            <p className="text-xs text-slate-200/90 leading-relaxed mb-3">
              The Bureau of Fisheries and Aquatic Resources adheres to the Civil Service Commission’s
              Equal Employment Opportunity Principle (EEOP). There shall be no discrimination in the
              selection of employees on account of age, sex, sexual orientation and gender identity,
              civil status, disability, religion, ethnicity, or political affiliation.
            </p>
            <div className="text-xs text-slate-200 space-y-1 bg-[#071A2F]/60 p-3 rounded-lg border border-white/10">
              <div>
                Hotline: <span className="text-white font-semibold">(02) 8539-5685</span>
              </div>
              <div>
                Email:{' '}
                <a
                  href="mailto:hrmpsb@bfar.da.gov.ph"
                  className="text-[#C69214] hover:underline font-semibold"
                >
                  hrmpsb@bfar.da.gov.ph
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#071A2F] py-3.5 text-center text-xs text-slate-300 border-t border-white/10 px-4">
        Bureau of Fisheries and Aquatic Resources &bull; Department of Agriculture &bull; Republic of
        the Philippines. All Rights Reserved.
      </div>
    </footer>
  );
};