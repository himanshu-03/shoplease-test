import React, { useId } from 'react';

interface SceneProps {
  className?: string;
}

/**
 * Helper to generate clean unique SVG def IDs per component instance
 */
function useSvgIds(prefix: string) {
  const raw = useId().replace(/:/g, '');
  return (name: string) => `${prefix}_${raw}_${name}`;
}

/**
 * 1. Auth Storefront Human Character Scene (GetIllustrations-style)
 * Adapts subtly for login, signup, and forgot-password flows.
 */
export const AuthStorefrontScene: React.FC<
  SceneProps & { mode?: 'login' | 'signup' | 'forgot' }
> = ({ className = 'w-full max-w-[290px] h-36 md:h-48', mode = 'login' }) => {
  const id = useSvgIds('auth_hero');

  return (
    <svg
      viewBox="0 0 360 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id={id('halo')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FDA4AF" stopOpacity="0.45" />
          <stop offset="60%" stopColor="#818CF8" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#312E81" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('jacket')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#E11D48" />
        </linearGradient>
        <linearGradient id={id('card')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EEF2FF" />
        </linearGradient>
        <linearGradient id={id('awning')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#FB7185" />
        </linearGradient>
        <filter id={id('shadow')} x="0" y="0" width="200%" height="200%">
          <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#1E1B4B" floodOpacity="0.28" />
        </filter>
      </defs>

      {/* Ambient Glow & Floor Shadow */}
      <circle cx="180" cy="110" r="98" fill={`url(#${id('halo')})`} />
      <ellipse cx="176" cy="196" rx="126" ry="12" fill="#1E1B4B" fillOpacity="0.28" />

      {/* Background Commercial Complex / Storefront */}
      <g>
        <rect
          x="156"
          y="42"
          width="146"
          height="148"
          rx="16"
          fill="white"
          fillOpacity="0.14"
          stroke="white"
          strokeOpacity="0.32"
          strokeWidth="1.5"
        />
        <rect x="170" y="29" width="118" height="14" rx="7" fill="white" fillOpacity="0.24" />
        {/* Upper floor glass windows */}
        <rect x="174" y="58" width="32" height="28" rx="6" fill="#E0E7FF" fillOpacity="0.92" />
        <rect x="213" y="58" width="32" height="28" rx="6" fill="#E0E7FF" fillOpacity="0.92" />
        <rect x="252" y="58" width="32" height="28" rx="6" fill="#FECDD3" fillOpacity="0.92" />
        {/* Coral Storefront Canopy */}
        <rect x="164" y="96" width="130" height="12" rx="6" fill={`url(#${id('awning')})`} />
        {/* Ground Floor Shops */}
        <rect x="174" y="116" width="52" height="62" rx="8" fill="white" fillOpacity="0.95" />
        <rect x="182" y="124" width="36" height="22" rx="4" fill="#4F46E5" fillOpacity="0.16" />
        <rect x="182" y="152" width="22" height="26" rx="3" fill="#4F46E5" fillOpacity="0.24" />

        <rect x="234" y="116" width="52" height="62" rx="8" fill="white" fillOpacity="0.95" />
        <rect x="242" y="124" width="36" height="22" rx="4" fill="#F43F5E" fillOpacity="0.16" />
        <rect x="242" y="152" width="22" height="26" rx="3" fill="#F43F5E" fillOpacity="0.22" />
      </g>

      {/* Human Character: Confident Shop Owner */}
      <g>
        {/* Legs & Shoes */}
        <path
          d="M94 148 L90 189 L102 189 L107 148 Z"
          fill="#1E1B4B"
        />
        <path
          d="M112 148 L119 189 L131 189 L126 148 Z"
          fill="#312E81"
        />
        <ellipse cx="95" cy="191" rx="10" ry="4.5" fill="#F8FAFC" />
        <ellipse cx="126" cy="191" rx="10" ry="4.5" fill="#F8FAFC" />

        {/* Torso / Coral Blazer */}
        <path
          d="M84 96 C84 85 95 79 110 79 C125 79 135 85 137 97 L133 150 L87 150 Z"
          fill={`url(#${id('jacket')})`}
        />
        {/* Crisp White Shirt V-Collar */}
        <path d="M103 80 L110 108 L117 80 Z" fill="#FFFFFF" />
        {/* Blazer Lapels */}
        <path d="M97 81 L110 108 L102 110 L92 92 Z" fill="#BE123C" fillOpacity="0.35" />

        {/* Back Arm */}
        <path
          d="M88 94 C76 105 74 122 83 132"
          stroke="#FB7185"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <circle cx="84" cy="133" r="6" fill="#F2B89B" />

        {/* Neck & Head */}
        <rect x="104" y="68" width="12" height="14" rx="5" fill="#E8A485" />
        <circle cx="110" cy="57" r="15.5" fill="#F5BEA3" />
        {/* Friendly Hair & Smile */}
        <path
          d="M94 56 C94 42 106 37 118 40 C125 42 127 49 125 56 C121 49 103 48 94 56 Z"
          fill="#1E1B4B"
        />
        <circle cx="105.5" cy="57" r="1.4" fill="#1E1B4B" />
        <circle cx="115.5" cy="57" r="1.4" fill="#1E1B4B" />
        <path
          d="M107 63 Q111 66.5 115 63"
          stroke="#9F1239"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Extended Right Arm Holding Key / Envelope / Deed */}
        <path
          d="M129 94 C144 103 156 104 166 95"
          stroke="#F43F5E"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <circle cx="168" cy="94" r="6" fill="#F5BEA3" />
      </g>

      {/* Floating Interactive Prop Card (Changes per auth mode) */}
      <g filter={`url(#${id('shadow')})`} className="animate-float-card">
        {mode === 'forgot' ? (
          <>
            <rect x="218" y="34" width="110" height="78" rx="14" fill={`url(#${id('card')})`} />
            <circle cx="244" cy="64" r="14" fill="#EEF2FF" />
            <circle cx="241" cy="64" r="5" stroke="#4F46E5" strokeWidth="2.5" />
            <path d="M246 64 H258 V68 M254 64 V67" stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="266" y="54" width="46" height="7" rx="3.5" fill="#4F46E5" />
            <rect x="266" y="67" width="38" height="6" rx="3" fill="#CBD5E1" />
            <rect x="234" y="88" width="78" height="10" rx="5" fill="#FEE2E2" />
            <rect x="242" y="91" width="48" height="4" rx="2" fill="#F43F5E" />
          </>
        ) : mode === 'signup' ? (
          <>
            <rect x="220" y="32" width="112" height="84" rx="14" fill={`url(#${id('card')})`} />
            <rect x="234" y="46" width="52" height="7" rx="3.5" fill="#4F46E5" />
            <rect x="234" y="59" width="84" height="5.5" rx="2.75" fill="#CBD5E1" />
            <rect x="234" y="70" width="66" height="5.5" rx="2.75" fill="#E2E8F0" />
            <rect x="234" y="85" width="84" height="20" rx="7" fill="#ECFDF5" />
            <circle cx="247" cy="95" r="6" fill="#10B981" />
            <path d="M244.5 95 L246.5 97 L250 93.5" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="258" y="92" width="48" height="5.5" rx="2.75" fill="#047857" fillOpacity="0.6" />
          </>
        ) : (
          <>
            <rect x="218" y="34" width="112" height="86" rx="14" fill={`url(#${id('card')})`} />
            <rect x="232" y="48" width="52" height="7" rx="3.5" fill="#4F46E5" />
            <rect x="232" y="61" width="82" height="5.5" rx="2.75" fill="#CBD5E1" />
            <rect x="232" y="72" width="64" height="5.5" rx="2.75" fill="#E2E8F0" />
            <rect x="232" y="86" width="84" height="22" rx="8" fill="#EEF2FF" />
            <circle cx="246" cy="97" r="6.5" fill="#10B981" />
            <path d="M243.5 97 L245.5 99 L249 95" stroke="white" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="258" y="94" width="46" height="6" rx="3" fill="#4338CA" fillOpacity="0.7" />
          </>
        )}
      </g>

      {/* Golden Shop Key Badge Floating Near Owner's Hand */}
      <g className="animate-float-slow">
        <circle cx="174" cy="70" r="14" fill="#FEF3C7" fillOpacity="0.95" />
        <circle cx="170" cy="70" r="4.2" stroke="#D97706" strokeWidth="2.2" />
        <path d="M174 70 H183 V73.5 M179.5 70 V73" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" />
      </g>
    </svg>
  );
};

/**
 * 2. Auth Mail / Approval Wait Scene
 */
export const AuthMailWaitScene: React.FC<
  SceneProps & { variant?: 'verify' | 'pending' | 'declined' }
> = ({ className = 'w-44 h-32 mx-auto', variant = 'verify' }) => {
  const id = useSvgIds('auth_wait');
  const accent = variant === 'declined' ? '#E11D48' : variant === 'pending' ? '#D97706' : '#4F46E5';
  const softBg = variant === 'declined' ? '#FFE4E6' : variant === 'pending' ? '#FEF3C7' : '#EEF2FF';

  return (
    <svg viewBox="0 0 240 160" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id={id('bg')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.18" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="120" cy="82" r="72" fill={`url(#${id('bg')})`} />
      <ellipse cx="120" cy="144" rx="76" ry="7" fill="#312E81" fillOpacity="0.1" />

      {/* Standing Character */}
      <path d="M68 106 L64 140 H73 L77 106 Z" fill="#312E81" />
      <path d="M80 106 L84 140 H93 L89 106 Z" fill="#1E1B4B" />
      <path d="M62 68 C62 60 70 55 80 55 C90 55 96 60 97 69 L94 108 H64 Z" fill="#4F46E5" />
      <circle cx="79" cy="40" r="11" fill="#F5BEA3" />
      <path d="M68 39 C68 29 79 26 88 30 C92 32 91 37 89 40 C85 35 73 35 68 39 Z" fill="#1E1B4B" />
      <path d="M93 68 L114 78" stroke="#4F46E5" strokeWidth="9" strokeLinecap="round" />
      <circle cx="115" cy="79" r="5" fill="#F5BEA3" />

      {/* Floating Status Card */}
      <g className="animate-float-card">
        <rect x="112" y="34" width="96" height="72" rx="14" fill="white" stroke="#E0E7FF" strokeWidth="1.5" />
        <rect x="124" y="46" width="38" height="28" rx="8" fill={softBg} />
        {variant === 'verify' && (
          <path d="M128 52 L143 62 L158 52" stroke={accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {variant === 'pending' && (
          <>
            <circle cx="143" cy="60" r="9" stroke={accent} strokeWidth="2.2" />
            <path d="M143 55 V60 L147 63" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {variant === 'declined' && (
          <path d="M137 54 L149 66 M149 54 L137 66" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
        )}
        <rect x="168" y="50" width="28" height="6" rx="3" fill={accent} fillOpacity="0.85" />
        <rect x="168" y="61" width="22" height="5" rx="2.5" fill="#CBD5E1" />
        <rect x="124" y="84" width="72" height="10" rx="5" fill="#F1F5F9" />
        <rect x="128" y="87" width="44" height="4" rx="2" fill={accent} fillOpacity="0.55" />
      </g>
    </svg>
  );
};

/**
 * 3. Auth PIN Vault Shield Character Scene
 */
export const AuthLockVaultScene: React.FC<SceneProps> = ({ className = 'w-40 h-28 mx-auto' }) => {
  const id = useSvgIds('pin_vault');
  return (
    <svg viewBox="0 0 240 156" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id('shield')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#F43F5E" />
        </linearGradient>
      </defs>
      <ellipse cx="120" cy="140" rx="74" ry="7" fill="#312E81" fillOpacity="0.12" />
      {/* Vault Shield */}
      <path
        d="M126 24 L178 40 V78 C178 108 152 126 126 136 C100 126 74 108 74 78 V40 Z"
        fill={`url(#${id('shield')})`}
        fillOpacity="0.14"
        stroke={`url(#${id('shield')})`}
        strokeWidth="2.2"
      />
      {/* Lock Icon Inside Shield */}
      <g className="animate-float-card">
        <rect x="104" y="68" width="44" height="36" rx="10" fill={`url(#${id('shield')})`} />
        <path d="M114 68 V58 C114 50 138 50 138 58 V68" stroke="#4F46E5" strokeWidth="4" strokeLinecap="round" />
        <circle cx="126" cy="84" r="4" fill="white" />
        <rect x="124.2" y="86" width="3.6" height="8" rx="1.8" fill="white" />
      </g>
      {/* Person Standing Guard */}
      <path d="M56 102 L53 136 H61 L64 102 Z" fill="#1E1B4B" />
      <path d="M67 102 L71 136 H79 L76 102 Z" fill="#312E81" />
      <path d="M50 67 C50 58 58 54 66 54 C74 54 81 59 82 67 L79 104 H52 Z" fill="#F43F5E" />
      <circle cx="65" cy="40" r="10.5" fill="#F5BEA3" />
      <path d="M55 39 C55 30 65 28 73 31 C76 33 75 37 73 39 C68 35 60 35 55 39 Z" fill="#1E1B4B" />
      <path d="M79 67 L102 78" stroke="#F43F5E" strokeWidth="8.5" strokeLinecap="round" />
      <circle cx="103" cy="79" r="4.5" fill="#F5BEA3" />
    </svg>
  );
};

/**
 * 4. Premise & 3D Complex Architect Character (Home Hub + Empty States)
 */
export const PremiseCharacterArt: React.FC<SceneProps> = ({ className = 'w-16 h-16' }) => {
  const id = useSvgIds('premise_char');
  return (
    <svg viewBox="0 0 120 110" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id('bldg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#4338CA" />
        </linearGradient>
      </defs>
      <circle cx="64" cy="54" r="44" fill="#EEF2FF" />
      <ellipse cx="62" cy="98" rx="38" ry="5" fill="#312E81" fillOpacity="0.12" />
      {/* Mini Isometric 3D Complex */}
      <path d="M54 30 L84 20 L102 30 V82 L72 92 L54 82 Z" fill={`url(#${id('bldg')})`} />
      <path d="M72 40 L102 30 V82 L72 92 Z" fill="#312E81" fillOpacity="0.28" />
      <path d="M54 30 L84 20 L102 30 L72 40 Z" fill="#A5B4FC" />
      <rect x="60" y="45" width="7" height="9" rx="1.5" fill="#E0E7FF" />
      <rect x="60" y="61" width="7" height="9" rx="1.5" fill="#FECDD3" />
      <rect x="80" y="45" width="8" height="10" rx="1.5" fill="#FFFFFF" fillOpacity="0.9" />
      <rect x="80" y="62" width="8" height="10" rx="1.5" fill="#FFFFFF" fillOpacity="0.9" />
      {/* Character Holding Floor Plan */}
      <path d="M24 72 L22 96 H29 L31 72 Z" fill="#1E1B4B" />
      <path d="M33 72 L36 96 H43 L40 72 Z" fill="#312E81" />
      <path d="M20 46 C20 40 26 36 33 36 C40 36 45 40 46 47 L43 74 H21 Z" fill="#F43F5E" />
      <circle cx="32" cy="25" r="8.5" fill="#F5BEA3" />
      <path d="M24 24 C25 17 33 15 39 18 C41 20 40 23 39 25 C34 21 28 21 24 24 Z" fill="#1E1B4B" />
      <path d="M43 47 L58 55" stroke="#F43F5E" strokeWidth="6.5" strokeLinecap="round" />
      <circle cx="59" cy="56" r="3.6" fill="#F5BEA3" />
    </svg>
  );
};

/**
 * 5. Tenant & Owner Handshake Character Scene (Home Hub + Tenants Empty)
 */
export const TenantHandshakeArt: React.FC<SceneProps> = ({ className = 'w-16 h-16' }) => {
  const id = useSvgIds('tenant_hs');
  return (
    <svg viewBox="0 0 130 110" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id('card')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FFF1F2" />
        </linearGradient>
      </defs>
      <circle cx="65" cy="54" r="45" fill="#FFF1F2" />
      <ellipse cx="65" cy="98" rx="44" ry="5" fill="#881337" fillOpacity="0.1" />

      {/* Floating KYC Card */}
      <rect x="40" y="16" width="50" height="30" rx="7" fill={`url(#${id('card')})`} stroke="#FECDD3" strokeWidth="1.4" />
      <circle cx="52" cy="31" r="6" fill="#F43F5E" fillOpacity="0.2" />
      <circle cx="52" cy="30" r="2.6" fill="#F43F5E" />
      <rect x="63" y="26" width="20" height="4" rx="2" fill="#4F46E5" />
      <rect x="63" y="33" width="14" height="3.5" rx="1.75" fill="#CBD5E1" />

      {/* Left Person (Owner - Indigo) */}
      <path d="M29 73 L27 96 H34 L36 73 Z" fill="#1E1B4B" />
      <path d="M38 73 L41 96 H48 L45 73 Z" fill="#312E81" />
      <path d="M26 51 C26 44 32 40 38 40 C44 40 49 44 50 51 L47 75 H28 Z" fill="#4F46E5" />
      <circle cx="38" cy="30" r="8" fill="#F5BEA3" />
      <path d="M30 29 C30 22 39 20 45 24 L43 29 Z" fill="#1E1B4B" />

      {/* Right Person (Tenant - Coral) */}
      <path d="M84 73 L82 96 H89 L91 73 Z" fill="#312E81" />
      <path d="M93 73 L96 96 H103 L100 73 Z" fill="#1E1B4B" />
      <path d="M80 51 C80 44 86 40 92 40 C98 40 103 44 104 51 L101 75 H82 Z" fill="#F43F5E" />
      <circle cx="92" cy="30" r="8" fill="#E6A080" />
      <path d="M84 29 C84 21 94 20 99 24 C101 26 99 29 98 30 Z" fill="#0F172A" />

      {/* Handshake Bridge */}
      <path d="M47 54 L65 62 L83 54" stroke="#F5BEA3" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="65" cy="62" r="4.5" fill="#F59E0B" />
    </svg>
  );
};

/**
 * 6. Deed & Monthly Rent Ledger Character Scene (Home Hub + Agreements)
 */
export const DeedLedgerArt: React.FC<SceneProps> = ({ className = 'w-16 h-16' }) => {
  const id = useSvgIds('deed_ledger');
  return (
    <svg viewBox="0 0 130 110" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id('bars')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <circle cx="66" cy="54" r="45" fill="#EEF2FF" />
      <ellipse cx="64" cy="98" rx="44" ry="5" fill="#312E81" fillOpacity="0.1" />

      {/* Deed & Rupee Ledger Sheet */}
      <rect x="46" y="20" width="60" height="72" rx="10" fill="white" stroke="#C7D2FE" strokeWidth="1.5" />
      <rect x="54" y="30" width="28" height="5" rx="2.5" fill="#4F46E5" />
      <rect x="54" y="40" width="42" height="4" rx="2" fill="#CBD5E1" />
      {/* Mini Growth Bars */}
      <rect x="56" y="64" width="8" height="18" rx="3" fill="#A5B4FC" />
      <rect x="68" y="56" width="8" height="26" rx="3" fill="#6366F1" />
      <rect x="80" y="48" width="8" height="34" rx="3" fill={`url(#${id('bars')})`} />
      {/* Stamp Seal */}
      <circle cx="95" cy="31" r="7" fill="#F43F5E" />
      <path d="M92 31 L94.2 33.2 L98.2 29" stroke="white" strokeWidth="1.6" strokeLinecap="round" />

      {/* Standing Character Pointing */}
      <path d="M24 72 L22 96 H29 L31 72 Z" fill="#1E1B4B" />
      <path d="M33 72 L36 96 H43 L40 72 Z" fill="#312E81" />
      <path d="M20 48 C20 41 26 37 33 37 C40 37 45 41 46 48 L43 74 H21 Z" fill="#4F46E5" />
      <circle cx="32" cy="26" r="8.2" fill="#F5BEA3" />
      <path d="M24 25 C25 18 33 17 39 20 L38 25 Z" fill="#1E1B4B" />
      <path d="M43 49 L62 46" stroke="#4F46E5" strokeWidth="6" strokeLinecap="round" />
      <circle cx="63" cy="46" r="3.5" fill="#F5BEA3" />
    </svg>
  );
};

/**
 * 7. Templates Studio Character Arranging Legal Clauses
 */
export const TemplateBoardArt: React.FC<SceneProps> = ({ className = 'w-16 h-16' }) => {
  return (
    <svg viewBox="0 0 130 110" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <circle cx="66" cy="54" r="45" fill="#FDF2F8" />
      <ellipse cx="64" cy="98" rx="44" ry="5" fill="#312E81" fillOpacity="0.1" />

      {/* Floating Clause Board */}
      <rect x="44" y="18" width="66" height="66" rx="11" fill="white" stroke="#E0E7FF" strokeWidth="1.5" />
      <rect x="52" y="28" width="50" height="12" rx="4" fill="#EEF2FF" />
      <rect x="56" y="32" width="26" height="4" rx="2" fill="#4F46E5" />
      <rect x="52" y="45" width="50" height="12" rx="4" fill="#FFF1F2" />
      <rect x="56" y="49" width="32" height="4" rx="2" fill="#F43F5E" />
      <rect x="52" y="62" width="36" height="12" rx="4" fill="#ECFDF5" />
      <rect x="56" y="66" width="22" height="4" rx="2" fill="#10B981" />

      {/* Character Reaching Up */}
      <path d="M25 72 L23 96 H30 L32 72 Z" fill="#1E1B4B" />
      <path d="M34 72 L37 96 H44 L41 72 Z" fill="#312E81" />
      <path d="M21 48 C21 41 27 37 34 37 C41 37 46 41 47 48 L44 74 H22 Z" fill="#F43F5E" />
      <circle cx="33" cy="26" r="8" fill="#F5BEA3" />
      <path d="M25 25 C25 18 35 16 40 21 C41 23 40 26 39 27 Z" fill="#1E1B4B" />
      <path d="M44 48 L56 36" stroke="#F43F5E" strokeWidth="6" strokeLinecap="round" />
      <circle cx="57" cy="35" r="3.5" fill="#F5BEA3" />
    </svg>
  );
};

/**
 * 8. Keys & Shop Empty State / Onboarding Character Scene
 */
export const KeysEmptyArt: React.FC<SceneProps> = ({ className = 'w-44 h-32 mx-auto' }) => {
  const id = useSvgIds('keys_empty');
  return (
    <svg viewBox="0 0 240 160" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id('door')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#4338CA" />
        </linearGradient>
      </defs>
      <circle cx="122" cy="80" r="68" fill="#EEF2FF" />
      <ellipse cx="122" cy="144" rx="76" ry="7" fill="#312E81" fillOpacity="0.1" />

      {/* Storefront Door */}
      <rect x="122" y="34" width="66" height="106" rx="12" fill="white" stroke="#C7D2FE" strokeWidth="1.8" />
      <rect x="130" y="28" width="50" height="12" rx="6" fill="#F43F5E" />
      <rect x="134" y="48" width="42" height="44" rx="6" fill={`url(#${id('door')})`} fillOpacity="0.14" />
      <circle cx="168" cy="96" r="3.5" fill="#F59E0B" />

      {/* Owner Holding Golden Key */}
      <path d="M72 104 L69 140 H78 L81 104 Z" fill="#1E1B4B" />
      <path d="M84 104 L88 140 H97 L93 104 Z" fill="#312E81" />
      <path d="M66 67 C66 58 74 53 83 53 C92 53 99 58 100 68 L97 106 H68 Z" fill="#4F46E5" />
      <circle cx="82" cy="39" r="11" fill="#F5BEA3" />
      <path d="M71 38 C72 28 83 25 91 30 L89 37 Z" fill="#1E1B4B" />
      <path d="M97 68 L119 74" stroke="#4F46E5" strokeWidth="9" strokeLinecap="round" />
      <circle cx="121" cy="74" r="5" fill="#F5BEA3" />

      {/* Oversized Key */}
      <g className="animate-float-card">
        <circle cx="130" cy="70" r="9" stroke="#F59E0B" strokeWidth="3.2" fill="#FEF3C7" />
        <path d="M139 70 H158 V76 M151 70 V75" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" />
      </g>
    </svg>
  );
};

/**
 * 9. Celebration All Rents Settled Character Scene
 */
export const CelebrationPaidArt: React.FC<SceneProps> = ({ className = 'w-44 h-32 mx-auto' }) => {
  return (
    <svg viewBox="0 0 240 160" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <circle cx="120" cy="80" r="68" fill="#ECFDF5" />
      <ellipse cx="120" cy="144" rx="72" ry="7" fill="#065F46" fillOpacity="0.12" />

      {/* Confetti accents */}
      <circle cx="52" cy="46" r="4" fill="#F43F5E" />
      <circle cx="188" cy="42" r="4.5" fill="#4F46E5" />
      <rect x="64" y="28" width="8" height="4" rx="2" transform="rotate(-20 64 28)" fill="#F59E0B" />
      <rect x="174" y="64" width="8" height="4" rx="2" transform="rotate(24 174 64)" fill="#10B981" />

      {/* Happy Character Raising Check Badge */}
      <path d="M94 104 L91 140 H100 L103 104 Z" fill="#1E1B4B" />
      <path d="M107 104 L111 140 H120 L116 104 Z" fill="#312E81" />
      <path d="M88 67 C88 58 96 53 105 53 C114 53 121 58 122 68 L119 106 H90 Z" fill="#10B981" />
      <circle cx="104" cy="39" r="11" fill="#F5BEA3" />
      <path d="M93 38 C94 28 105 25 113 30 L111 37 Z" fill="#1E1B4B" />
      <path d="M119 66 L142 50" stroke="#10B981" strokeWidth="9" strokeLinecap="round" />
      <circle cx="144" cy="49" r="5" fill="#F5BEA3" />

      {/* Floating Settled Badge */}
      <g className="animate-float-card">
        <circle cx="162" cy="58" r="22" fill="white" stroke="#A7F3D0" strokeWidth="2" />
        <circle cx="162" cy="58" r="15" fill="#10B981" />
        <path d="M155 58 L160 63 L170 53" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
};

/**
 * 10. Bell Offline Reminders Character Art (Settings Preferences)
 */
export const BellReminderArt: React.FC<SceneProps> = ({ className = 'w-20 h-20' }) => {
  return (
    <svg viewBox="0 0 120 110" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <circle cx="62" cy="55" r="44" fill="#EEF2FF" />
      <ellipse cx="62" cy="98" rx="36" ry="4.5" fill="#312E81" fillOpacity="0.12" />
      {/* Floating Bell */}
      <g className="animate-float-card">
        <path
          d="M52 58 C52 44 60 36 70 36 C80 36 88 44 88 58 L93 68 H47 Z"
          fill="#F59E0B"
        />
        <circle cx="70" cy="72" r="5" fill="#D97706" />
        <circle cx="88" cy="36" r="7" fill="#F43F5E" />
      </g>
      {/* Person */}
      <path d="M24 72 L22 96 H29 L31 72 Z" fill="#1E1B4B" />
      <path d="M33 72 L36 96 H43 L40 72 Z" fill="#312E81" />
      <path d="M20 48 C20 41 26 37 33 37 C40 37 45 41 46 48 L43 74 H21 Z" fill="#4F46E5" />
      <circle cx="32" cy="26" r="8" fill="#F5BEA3" />
      <path d="M24 25 C25 18 33 17 39 20 L38 25 Z" fill="#1E1B4B" />
      <path d="M43 49 L56 44" stroke="#4F46E5" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
};

/**
 * 11. Vault / Security & Backup Character Art (Settings Hub / Backup)
 */
export const VaultSecurityArt: React.FC<SceneProps> = ({ className = 'w-20 h-20' }) => {
  return (
    <svg viewBox="0 0 120 110" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
      <circle cx="62" cy="55" r="44" fill="#FFF1F2" />
      <ellipse cx="62" cy="98" rx="36" ry="4.5" fill="#881337" fillOpacity="0.1" />
      {/* Folder / Vault Box */}
      <rect x="52" y="34" width="48" height="46" rx="10" fill="white" stroke="#C7D2FE" strokeWidth="1.6" />
      <rect x="64" y="48" width="24" height="20" rx="6" fill="#4F46E5" />
      <path d="M70 48 V43 C70 39 82 39 82 43 V48" stroke="#4F46E5" strokeWidth="3" strokeLinecap="round" />
      <circle cx="76" cy="58" r="2.8" fill="white" />
      {/* Character */}
      <path d="M24 72 L22 96 H29 L31 72 Z" fill="#1E1B4B" />
      <path d="M33 72 L36 96 H43 L40 72 Z" fill="#312E81" />
      <path d="M20 48 C20 41 26 37 33 37 C40 37 45 41 46 48 L43 74 H21 Z" fill="#F43F5E" />
      <circle cx="32" cy="26" r="8" fill="#F5BEA3" />
      <path d="M24 25 C25 18 33 17 39 20 L38 25 Z" fill="#1E1B4B" />
      <path d="M43 49 L56 54" stroke="#F43F5E" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
};

/**
 * 12. Subtle Architectural Skyline Accent for Mobile Drawer Hero
 */
export const DrawerSkylineAccent: React.FC<SceneProps> = ({ className = 'w-full h-12 opacity-20' }) => (
  <svg viewBox="0 0 280 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className}>
    <rect x="14" y="16" width="28" height="32" rx="4" fill="white" />
    <rect x="48" y="8" width="36" height="40" rx="4" fill="white" />
    <rect x="90" y="20" width="26" height="28" rx="4" fill="white" />
    <rect x="122" y="4" width="44" height="44" rx="5" fill="white" />
    <rect x="172" y="14" width="34" height="34" rx="4" fill="white" />
    <rect x="212" y="22" width="28" height="26" rx="4" fill="white" />
    <rect x="246" y="10" width="24" height="38" rx="4" fill="white" />
  </svg>
);
