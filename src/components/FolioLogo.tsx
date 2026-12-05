import { useId } from 'react';

interface FolioLogoProps {
  size?: number;
  className?: string;
  decorative?: boolean;
}

/**
 * Isometric slice-cut blood orange brand mark rendered in Folio's
 * Blood Orange (#C65C3B / #E88A5B), Warm Paper (#FAF9F5 / #F5E9D5),
 * and Deep Olive (#343C2C / #5D6B42 / #8D985D) palette.
 */
export function FolioLogo({
  size = 28,
  className = '',
  decorative = true,
}: FolioLogoProps) {
  const uid = useId().replace(/:/g, '');
  const rindGradId = `folio-rind-${uid}`;
  const sideGradId = `folio-side-${uid}`;
  const pulpGradId = `folio-pulp-${uid}`;
  const leafGradId = `folio-leaf-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden={decorative ? 'true' : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'Folio logo'}
    >
      <defs>
        {/* Top outer peel gradient */}
        <linearGradient
          id={rindGradId}
          x1="8"
          y1="14"
          x2="56"
          y2="46"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#E88A5B" />
          <stop offset="55%" stopColor="#C65C3B" />
          <stop offset="100%" stopColor="#A64324" />
        </linearGradient>

        {/* Isometric 3D curved peel wall gradient */}
        <linearGradient
          id={sideGradId}
          x1="8"
          y1="32"
          x2="56"
          y2="54"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#B84F2F" />
          <stop offset="50%" stopColor="#C65C3B" />
          <stop offset="100%" stopColor="#8E351A" />
        </linearGradient>

        {/* Juicy blood-orange pulp radial gradient */}
        <radialGradient
          id={pulpGradId}
          cx="45%"
          cy="42%"
          r="58%"
        >
          <stop offset="0%" stopColor="#E88A5B" />
          <stop offset="65%" stopColor="#C65C3B" />
          <stop offset="100%" stopColor="#A84223" />
        </radialGradient>

        {/* Olive botanical leaf gradient */}
        <linearGradient
          id={leafGradId}
          x1="40"
          y1="6"
          x2="58"
          y2="22"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#8D985D" />
          <stop offset="100%" stopColor="#5D6B42" />
        </linearGradient>
      </defs>

      {/* Subtle grounded shadow under isometric wedge */}
      <ellipse cx="32" cy="54" rx="23" ry="6.5" fill="#1F241D" fillOpacity="0.22" />

      {/* Isometric olive leaf tucked behind top-right rim */}
      <path
        d="M42 15C45.5 7.5 54 6.5 58.5 9C56.5 16 50.5 21 42 19.5V15Z"
        fill={`url(#${leafGradId})`}
      />
      <path
        d="M44 16.5C48.5 13.5 52.5 11.2 56 9.8"
        stroke="#FAF9F5"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* 3D Extruded Isometric Orange Peel Base (curved lower body of the slice) */}
      <path
        d="M7 28.5V39.5C7 47.8 18.2 54.5 32 54.5C45.8 54.5 57 47.8 57 39.5V28.5H7Z"
        fill={`url(#${sideGradId})`}
      />

      {/* Specular rim highlight along front peel edge */}
      <path
        d="M9.5 37.5C13.5 44.5 22.2 48.5 32 48.5C41.8 48.5 50.5 44.5 54.5 37.5"
        stroke="#E88A5B"
        strokeOpacity="0.45"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Top Isometric Outer Rind Face */}
      <ellipse
        cx="32"
        cy="28.5"
        rx="25"
        ry="15.5"
        fill={`url(#${rindGradId})`}
      />

      {/* Warm Paper / Cream Pith Ring */}
      <ellipse
        cx="32"
        cy="28.5"
        rx="22.4"
        ry="13.5"
        fill="#FAF9F5"
      />

      {/* Soft Cream Inner Pith Cushion */}
      <ellipse
        cx="32"
        cy="28.5"
        rx="20.4"
        ry="12.1"
        fill="#F5E9D5"
      />

      {/* 8 Isometric Citrus Segments (Blood Orange & Terracotta Wedges) */}
      <g>
        {/* Top-Right Segment */}
        <path
          d="M33.2 27.5L33.2 17.1C39.2 17.3 44.6 19.2 47.8 22.1L33.2 27.5Z"
          fill={`url(#${pulpGradId})`}
        />
        {/* Right-Upper Segment */}
        <path
          d="M34.2 28.3L49.2 23.2C50.9 25 51.6 26.8 51.5 28.6L34.2 28.3Z"
          fill="#E88A5B"
        />
        {/* Right-Lower Segment */}
        <path
          d="M34.1 29.3L51.3 30C50.6 32.3 48.7 34.4 45.8 36.1L34.1 29.3Z"
          fill={`url(#${pulpGradId})`}
        />
        {/* Bottom-Right Segment */}
        <path
          d="M33 29.9L44.2 37C40.9 38.6 37 39.6 33 39.8L33 29.9Z"
          fill="#B24F31"
        />
        {/* Bottom-Left Segment */}
        <path
          d="M31 29.9L31 39.8C27 39.6 23.1 38.6 19.8 37L31 29.9Z"
          fill={`url(#${pulpGradId})`}
        />
        {/* Left-Lower Segment */}
        <path
          d="M29.9 29.3L18.2 36.1C15.3 34.4 13.4 32.3 12.7 30L29.9 29.3Z"
          fill="#E88A5B"
        />
        {/* Left-Upper Segment */}
        <path
          d="M29.8 28.3L12.5 28.6C12.4 26.8 13.1 25 14.8 23.2L29.8 28.3Z"
          fill={`url(#${pulpGradId})`}
        />
        {/* Top-Left Segment */}
        <path
          d="M30.8 27.5L16.2 22.1C19.4 19.2 24.8 17.3 30.8 17.1L30.8 27.5Z"
          fill="#B24F31"
        />
      </g>

      {/* Crisp Center Citrus Pith Core */}
      <ellipse cx="32" cy="28.5" rx="3.1" ry="1.9" fill="#FAF9F5" />

      {/* Subtle Isometric Slice Notch Detail on Front Edge for Cut-Wedge Depth */}
      <path
        d="M32 40.6V54.5"
        stroke="#8E351A"
        strokeOpacity="0.32"
        strokeWidth="1"
      />
    </svg>
  );
}
