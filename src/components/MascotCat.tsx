import React from 'react';

interface MascotCatProps {
  className?: string;
  size?: number;
}

export const MascotCat: React.FC<MascotCatProps> = ({ className = '', size = 160 }) => {
  return (
    <div
      className={`relative flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 200 200"
        width="100%"
        height="100%"
        className="drop-shadow-[0_12px_28px_rgba(56,189,248,0.45)]"
      >
        <defs>
          <radialGradient id="catAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.48" />
            <stop offset="55%" stopColor="#a855f7" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="catFur" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#bae6fd" />
            <stop offset="50%" stopColor="#60a5fa" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
          <linearGradient id="catBelly" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </linearGradient>
          <linearGradient id="tieRed" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fb7185" />
            <stop offset="50%" stopColor="#ef4444" />
            <stop offset="100%" stopColor="#b91c1c" />
          </linearGradient>
          <linearGradient id="clipBoardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
          <linearGradient id="goldCrown" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#eab308" />
          </linearGradient>
          <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Outer Rainbow Cyber Aura */}
        <circle cx="100" cy="102" r="94" fill="url(#catAura)" />

        {/* Sparkles & Confetti Particles */}
        <rect x="22" y="42" width="7" height="4.5" rx="1.5" fill="#f43f5e" transform="rotate(25 22 42)" />
        <rect x="168" y="34" width="5.5" height="7.5" rx="1.5" fill="#fbbf24" transform="rotate(-18 168 34)" />
        <rect x="182" y="84" width="5" height="7" rx="1.5" fill="#22d3ee" transform="rotate(38 182 84)" />
        <rect x="18" y="126" width="7.5" height="4.5" rx="1.5" fill="#c084fc" transform="rotate(-28 18 126)" />
        <polygon points="35,18 37,24 43,26 37,28 35,34 33,28 27,26 33,24" fill="#fde047" />
        <polygon points="172,142 174,147 179,149 174,151 172,156 170,151 165,149 170,147" fill="#34d399" />

        {/* Cat Ears */}
        <polygon points="48,46 78,82 40,78" fill="url(#catFur)" />
        <polygon points="51,52 72,78 45,75" fill="#f472b6" opacity="0.9" />
        <polygon points="152,46 160,78 122,82" fill="url(#catFur)" />
        <polygon points="149,52 155,75 128,78" fill="#f472b6" opacity="0.9" />

        {/* Cute Floating Gold Crown Between Ears */}
        <g transform="translate(76, 18) rotate(-4 24 18)">
          <polygon
            points="4,28 8,8 18,19 24,4 30,19 40,8 44,28"
            fill="url(#goldCrown)"
            stroke="#ca8a04"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="4" y="27" width="40" height="6" rx="3" fill="#eab308" stroke="#ca8a04" strokeWidth="1.5" />
          <circle cx="8" cy="7" r="2.8" fill="#f43f5e" />
          <circle cx="24" cy="3" r="3.2" fill="#22d3ee" />
          <circle cx="40" cy="7" r="2.8" fill="#10b981" />
        </g>

        {/* Playful Swishing Tail */}
        <path d="M140,150 Q188,144 176,118 Q168,103 155,124" fill="url(#catFur)" />

        {/* Body */}
        <ellipse cx="100" cy="142" rx="46" ry="41" fill="url(#catFur)" />
        <ellipse cx="100" cy="144" rx="31" ry="27" fill="url(#catBelly)" />

        {/* Cute Paws / Feet */}
        <ellipse cx="79" cy="177" rx="14" ry="9.5" fill="url(#catFur)" />
        <ellipse cx="121" cy="177" rx="14" ry="9.5" fill="url(#catFur)" />
        <ellipse cx="79" cy="178" rx="8" ry="4.5" fill="#f472b6" opacity="0.8" />
        <ellipse cx="121" cy="178" rx="8" ry="4.5" fill="#f472b6" opacity="0.8" />

        {/* Cat Head */}
        <circle cx="100" cy="96" r="48" fill="url(#catFur)" />

        {/* Forehead Tabby Stripes (Cute Oren/Blue Vibe) */}
        <path d="M92,54 L94,64 M100,52 L100,64 M108,54 L106,64" stroke="#1d4ed8" strokeWidth="3" strokeLinecap="round" opacity="0.55" />

        {/* Rosy Blush Cheeks */}
        <ellipse cx="65" cy="106" rx="10" ry="6.5" fill="#fb7185" opacity="0.65" />
        <ellipse cx="135" cy="106" rx="10" ry="6.5" fill="#fb7185" opacity="0.65" />

        {/* Cool Stylish Gold HRD Glasses */}
        <circle cx="78" cy="94" r="19" fill="rgba(255,255,255,0.16)" stroke="#f59e0b" strokeWidth="3.5" />
        <circle cx="122" cy="94" r="19" fill="rgba(255,255,255,0.16)" stroke="#f59e0b" strokeWidth="3.5" />
        <path d="M97,93 Q100,89 103,93" fill="none" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
        {/* Lens shine */}
        <line x1="66" y1="83" x2="72" y2="79" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
        <line x1="110" y1="83" x2="116" y2="79" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.8" />

        {/* Sparkling Anime Star Eyes */}
        <ellipse cx="78" cy="94" rx="10.5" ry="13" fill="#1e1b4b" />
        <polygon points="75,86 76.5,90 80.5,91.5 76.5,93 75,97 73.5,93 69.5,91.5 73.5,90" fill="#fde047" />
        <circle cx="82" cy="98" r="2.3" fill="#ffffff" />

        <ellipse cx="122" cy="94" rx="10.5" ry="13" fill="#1e1b4b" />
        <polygon points="119,86 120.5,90 124.5,91.5 120.5,93 119,97 117.5,93 113.5,91.5 117.5,90" fill="#fde047" />
        <circle cx="126" cy="98" r="2.3" fill="#ffffff" />

        {/* Cute Pink Nose, Cheeky Smile & Tiny Fang */}
        <polygon points="97,103 103,103 100,107" fill="#f43f5e" />
        <path d="M91,108 Q96,115 100,109 Q104,115 109,108" fill="none" stroke="#1e293b" strokeWidth="2.3" strokeLinecap="round" />
        <path d="M95,110 Q100,119 105,110 Z" fill="#fb7185" />
        <polygon points="103,110 106,110 104.5,114" fill="#ffffff" />

        {/* Whiskers */}
        <line x1="53" y1="101" x2="38" y2="98" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="54" y1="106" x2="39" y2="109" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="147" y1="101" x2="162" y2="98" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="146" y1="106" x2="161" y2="109" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" />

        {/* Red Striped Boss Tie & Shirt Collar */}
        <polygon points="96,129 104,129 108,163 100,171 92,163" fill="url(#tieRed)" />
        <line x1="95" y1="136" x2="105" y2="142" stroke="#ffffff" strokeWidth="3" opacity="0.92" />
        <line x1="94" y1="147" x2="106" y2="153" stroke="#ffffff" strokeWidth="3" opacity="0.92" />
        <path d="M87,127 L97,134 L100,129 L103,134 L113,127" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.2" />

        {/* Mini "HRD" Gold Name Badge on Chest */}
        <rect x="73" y="138" width="18" height="10" rx="2.5" fill="#facc15" stroke="#ca8a04" strokeWidth="1" />
        <text x="82" y="145.5" fontSize="6" fontWeight="900" fill="#0f172a" textAnchor="middle" fontFamily="monospace">
          HRD
        </text>

        {/* Waving Left Paw (Peace / Thumbs Up Vibe) */}
        <ellipse cx="43" cy="113" rx="14" ry="11.5" fill="url(#catFur)" transform="rotate(-28 43 113)" />
        <ellipse cx="43" cy="112" rx="6.5" ry="5.5" fill="#f472b6" opacity="0.9" />
        <circle cx="38" cy="105" r="2.2" fill="#f472b6" />
        <circle cx="43" cy="103" r="2.2" fill="#f472b6" />
        <circle cx="48" cy="105" r="2.2" fill="#f472b6" />

        {/* Right Paw holding Glowing STAR Clipboard */}
        <g transform="translate(115, 110) rotate(-10)">
          <rect x="0" y="0" width="35" height="47" rx="5" fill="url(#clipBoardGrad)" stroke="#bae6fd" strokeWidth="1.8" />
          <rect x="3.5" y="6.5" width="28" height="36" rx="2.5" fill="#ffffff" />
          <path d="M17.5,-5 L19.8,0.5 L25.5,0.5 L21,4 L22.8,9.5 L17.5,6.2 L12.2,9.5 L14,4 L9.5,0.5 L15.2,0.5 Z" fill="url(#goldCrown)" stroke="#ca8a04" strokeWidth="1" filter="url(#softGlow)" />
          <path d="M6,13 L9,16 L14,10" fill="none" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="16.5" y1="13" x2="28" y2="13" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
          <path d="M6,21 L9,24 L14,18" fill="none" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="16.5" y1="21" x2="28" y2="21" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
          <path d="M6,29 L9,32 L14,26" fill="none" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="16.5" y1="29" x2="26" y2="29" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
          <text x="17.5" y="40" fontSize="6.5" fontWeight="900" fill="#e11d48" textAnchor="middle" fontFamily="sans-serif">
            STAR!
          </text>
        </g>

        <circle cx="132" cy="144" r="10" fill="url(#catFur)" />
      </svg>
    </div>
  );
};
