export function SortingHubIllustration() {
  return (
    <svg
      viewBox="0 0 1200 420"
      className="w-full h-[260px] sm:h-[320px] lg:h-[360px] block bg-[#EAEFF3]"
      role="img"
      aria-label="Architectural illustration of an automated Amazon Shipping Iberia parcel sorting hub and electric delivery fleet"
    >
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#DDE6EE" />
          <stop offset="65%" stopColor="#EFF4F8" />
          <stop offset="100%" stopColor="#F5F7F8" />
        </linearGradient>
        <linearGradient id="sunBeam" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FF9900" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#FF9900" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id="floorGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#CFD9E2" />
          <stop offset="100%" stopColor="#E1E8EE" />
        </linearGradient>
      </defs>

      {/* Sky & Daylight Facade */}
      <rect x="0" y="0" width="1200" height="295" fill="url(#skyGrad)" />
      <polygon points="0,0 540,0 820,295 0,295" fill="url(#sunBeam)" />

      {/* Warehouse Steel Roof Trusses */}
      <rect x="40" y="28" width="1120" height="267" fill="#FFFFFF" stroke="#CDD7DE" strokeWidth="2" />
      <rect x="40" y="28" width="1120" height="22" fill="#232F3E" />
      <rect x="40" y="50" width="1120" height="5" fill="#FF9900" />

      {/* Clerestory Daylight Windows */}
      {[80, 210, 340, 470, 600, 730, 860, 990].map((x) => (
        <rect
          key={x}
          x={x}
          y="66"
          width="104"
          height="52"
          rx="3"
          fill="#EAF5FF"
          stroke="#B8C7D4"
          strokeWidth="1.5"
        />
      ))}

      {/* Structural Columns */}
      {[190, 450, 710, 970].map((x) => (
        <rect key={x} x={x} y="55" width="12" height="240" fill="#D8E2EC" />
      ))}

      {/* Sorting Floor */}
      <rect x="0" y="295" width="1200" height="125" fill="url(#floorGrad)" />
      <line x1="0" y1="295" x2="1200" y2="295" stroke="#9FB0C0" strokeWidth="2" />

      {/* Automated Conveyor Belts */}
      <rect x="80" y="228" width="680" height="22" rx="4" fill="#172B3F" />
      <rect x="80" y="235" width="680" height="4" fill="#34C3F3" opacity="0.65" />
      <path d="M 140 250 L 140 295 M 290 250 L 290 295 M 440 250 L 440 295 M 590 250 L 590 295 M 730 250 L 730 295" stroke="#455A70" strokeWidth="6" />

      {/* Diagonal Chute Ramp */}
      <polygon points="480,178 720,228 720,242 465,190" fill="#232F3E" />
      <rect x="115" y="198" width="38" height="30" rx="2" fill="#D99B52" stroke="#8D5100" strokeWidth="1.5" />
      <rect x="180" y="192" width="46" height="36" rx="2" fill="#E3AD6B" stroke="#8D5100" strokeWidth="1.5" />
      <rect x="260" y="202" width="34" height="26" rx="2" fill="#C98A42" stroke="#8D5100" strokeWidth="1.5" />
      <rect x="335" y="186" width="52" height="42" rx="2" fill="#E3AD6B" stroke="#8D5100" strokeWidth="1.5" />
      <rect x="425" y="200" width="36" height="28" rx="2" fill="#D99B52" stroke="#8D5100" strokeWidth="1.5" />
      <rect x="520" y="160" width="38" height="24" rx="2" transform="rotate(11 520 160)" fill="#E3AD6B" stroke="#8D5100" strokeWidth="1.5" />

      {/* Overhead Scanner Arch */}
      <rect x="232" y="146" width="84" height="104" fill="none" stroke="#0057A8" strokeWidth="5" rx="4" />
      <rect x="242" y="152" width="64" height="12" rx="2" fill="#0057A8" />
      <circle cx="274" cy="158" r="3" fill="#34C3F3" />

      {/* Loading Bay Doors & Electric Delivery Vans */}
      {[815, 975].map((bayX, idx) => (
        <g key={bayX}>
          <rect x={bayX} y="158" width="136" height="137" fill="#E9EEF1" stroke="#9FB0C0" strokeWidth="2" />
          <rect x={bayX + 6} y="164" width="124" height="18" fill="#172B3F" />
          <text
            x={bayX + 68}
            y="177"
            textAnchor="middle"
            fill="#FF9900"
            fontSize="10"
            fontWeight="700"
            fontFamily="Open Sans, Arial, sans-serif"
          >
            {idx === 0 ? 'BAY 04 · MAINLAND ES' : 'BAY 05 · BALEARICS'}
          </text>
          {/* Electric Van */}
          <rect x={bayX + 14} y="220" width="108" height="58" rx="6" fill="#172B3F" />
          <rect x={bayX + 20} y="228" width="44" height="24" rx="3" fill="#EAF5FF" />
          <rect x={bayX + 14} y="256" width="108" height="5" fill="#FF9900" />
          <circle cx={bayX + 36} cy="282" r="11" fill="#232F3E" stroke="#CDD7DE" strokeWidth="2" />
          <circle cx={bayX + 100} cy="282" r="11" fill="#232F3E" stroke="#CDD7DE" strokeWidth="2" />
        </g>
      ))}

      {/* Staging Pallets & Parcels on Floor */}
      <g transform="translate(115, 315)">
        <rect x="0" y="34" width="110" height="10" fill="#784800" />
        <rect x="6" y="6" width="44" height="28" rx="2" fill="#E3AD6B" stroke="#8D5100" strokeWidth="1.5" />
        <rect x="54" y="0" width="48" height="34" rx="2" fill="#D99B52" stroke="#8D5100" strokeWidth="1.5" />
      </g>
      <g transform="translate(310, 322)">
        <rect x="0" y="28" width="94" height="9" fill="#784800" />
        <rect x="8" y="2" width="38" height="26" rx="2" fill="#E3AD6B" stroke="#8D5100" strokeWidth="1.5" />
        <rect x="50" y="6" width="36" height="22" rx="2" fill="#C98A42" stroke="#8D5100" strokeWidth="1.5" />
      </g>

      {/* Route Map Strip Indicator */}
      <g transform="translate(830, 322)">
        <rect x="0" y="0" width="280" height="52" rx="6" fill="#FFFFFF" stroke="#CDD7DE" strokeWidth="1.5" />
        <text x="16" y="22" fill="#172B3F" fontSize="12" fontWeight="700" fontFamily="Open Sans, Arial, sans-serif">
          Iberia B2C Sortation Corridor
        </text>
        <text x="16" y="40" fill="#455A70" fontSize="11" fontFamily="Open Sans, Arial, sans-serif">
          Mainland Spain &amp; Balearic Islands · 1–2 Day Transit
        </text>
      </g>
    </svg>
  );
}

export function FleetStripIllustration() {
  return (
    <svg
      viewBox="0 0 960 120"
      className="w-full h-[96px] block bg-[#1E3348]"
      role="img"
      aria-label="Illustrative Amazon Shipping Iberia delivery fleet corridor"
    >
      <rect x="0" y="0" width="960" height="120" fill="#1E3348" />
      <path d="M0 95 L960 95" stroke="#34C3F3" strokeOpacity="0.28" strokeWidth="2" />
      <path d="M0 105 L960 105" stroke="#FF9900" strokeOpacity="0.45" strokeWidth="2" strokeDasharray="16 12" />
      {/* Subtle geometric hub silhouettes */}
      <rect x="40" y="28" width="180" height="67" fill="#172B3F" stroke="#2F4A65" strokeWidth="1.5" />
      <rect x="245" y="42" width="140" height="53" fill="#172B3F" stroke="#2F4A65" strokeWidth="1.5" />
      <rect x="415" y="20" width="220" height="75" fill="#172B3F" stroke="#2F4A65" strokeWidth="1.5" />
      {/* Fleet vans */}
      {[680, 810].map((vx) => (
        <g key={vx} transform={`translate(${vx}, 46)`}>
          <rect x="0" y="0" width="96" height="44" rx="4" fill="#232F3E" stroke="#73869A" strokeWidth="1.2" />
          <rect x="6" y="6" width="32" height="18" rx="2" fill="#EAF5FF" opacity="0.85" />
          <rect x="0" y="30" width="96" height="4" fill="#FF9900" />
          <circle cx="22" cy="46" r="7" fill="#172B3F" stroke="#CDD7DE" strokeWidth="1.5" />
          <circle cx="74" cy="46" r="7" fill="#172B3F" stroke="#CDD7DE" strokeWidth="1.5" />
        </g>
      ))}
    </svg>
  );
}
