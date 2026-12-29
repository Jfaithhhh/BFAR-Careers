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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 text-xs leading-[1.5]">
          {/* Column 1: Agency & Seal */}
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5 shrink-0">
                {activeGovSealSrc && (
                  <img
                    src={activeGovSealSrc}
                    alt="Republic of the Philippines Seal"
                    onError={() => setGovSealSrcIdx((prev) => prev + 1)}
                    className="w-9 h-9 object-contain drop-shadow-[0_0_2px_rgba(255,255,255,0.45)]"
                  />
                )}
                {activeBfarLogoSrc && (
                  <img
                    src={activeBfarLogoSrc}
                    alt="Department of Agriculture - BFAR Logo"
                    onError={() => setBfarLogoSrcIdx((prev) => prev + 1)}
                    className="w-9 h-9 object-contain drop-shadow-[0_0_2px_rgba(255,255,255,0.45)]"
                  />
                )}
              </div>
              <div>
                <p className="font-bold uppercase tracking-wide text-white">
                  Republic of the Philippines
                </p>
                <p className="text-[#FBF7EC] font-medium">
                  Department of Agriculture &bull; DA-BFAR
                </p>
              </div>
            </div>

            <p className="text-slate-200">
              Fisheries Building Complex, BPI Compound, Diliman, Quezon City.
            </p>

            <span className="inline-block bg-[#071A2F] text-[#FBF7EC] border border-[#C69214]/60 text-[11px] font-bold px-2 py-0.5 rounded-xs uppercase tracking-wide">
              HRMIS Version 2.4-AT
            </span>
          </div>

          {/* Column 2: About GOVPH */}
          <div className="space-y-1.5">
            <h2 className="font-bold uppercase tracking-wider text-[#FBF7EC]">
              About GOVPH
            </h2>
            <ul className="space-y-1">
              {[
                { label: 'GOV.PH', href: 'https://www.gov.ph/' },
                { label: 'Open Data Portal', href: 'https://data.gov.ph/' },
                { label: 'Official Gazette', href: 'https://www.officialgazette.gov.ph/' },
              ].map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-white hover:text-[#FBF7EC] inline-flex items-center gap-1 underline-offset-2 hover:underline"
                  >
                    <span>{item.label}</span>
                    <ExternalLink className="w-3 h-3 text-[#C69214]" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Government Links */}
          <div className="space-y-1.5">
            <h2 className="font-bold uppercase tracking-wider text-[#FBF7EC]">
              Government Links
            </h2>
            <ul className="space-y-1">
              {[
                { label: 'Office of the President', href: 'https://op-proper.gov.ph/' },
                { label: 'Department of Agriculture (DA)', href: 'https://www.da.gov.ph/' },
                { label: 'Civil Service Commission (CSC)', href: 'https://csc.gov.ph/' },
                {
                  label: 'BFAR Careers & Vacancies',
                  href: 'https://www.bfar.da.gov.ph/opportunities/job-vacancies-careers/',
                  highlight: true,
                },
                { label: 'BFAR Official Portal', href: 'https://www.bfar.da.gov.ph/' },
              ].map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className={`inline-flex items-center gap-1 underline-offset-2 hover:underline ${
                      item.highlight ? 'text-[#FBF7EC] font-bold' : 'text-white hover:text-[#FBF7EC]'
                    }`}
                  >
                    <span>{item.label}</span>
                    <ExternalLink className="w-3 h-3 text-[#C69214]" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Equal Opportunity Principle */}
          <div className="space-y-1.5">
            <h2 className="font-bold uppercase tracking-wider text-[#FBF7EC]">
              Equal Opportunity Principle
            </h2>
            <p className="text-slate-200">
              Merit-based and non-discriminatory hiring in accordance with CSC EEO guidelines.
            </p>
            <p className="text-[#FBF7EC] font-bold">
              Hotline: (02) 8539-5685
            </p>
            <p className="text-[#FBF7EC] font-semibold">
              Email: hrmpsb@bfar.da.gov.ph
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Strip */}
      <div className="w-full bg-[#071A2F] border-t border-white/15 px-4 sm:px-6 lg:px-8 py-1.5 text-center text-xs text-slate-200">
        DA-BFAR Central Office &bull; Republic of the Philippines. All Rights Reserved.
      </div>
    </footer>
  );
};