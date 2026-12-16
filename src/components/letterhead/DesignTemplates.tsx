/**
 * Decorative letterhead designs: waves, corner frames, side ribbons and
 * geometric headers and footers. Every shape is drawn in the letter's own
 * primary and accent colours, so each design follows the user's brand.
 */
import { useId, type ReactNode } from "react";
import { Globe, Mail, MapPin, Phone } from "lucide-react";
import type { Brand, Letterhead } from "@/lib/letterhead/types";

type DesignProps = { brand: Brand; letter: Letterhead; children: ReactNode };

const PAGE_W = 794;

/** The brand's logo, or its name when there is no logo. */
function Brandmark({
  brand,
  color,
  height = 56,
  align = "left",
}: {
  brand: Brand;
  color: string;
  height?: number;
  align?: "left" | "right";
}) {
  if (brand.logo_url) {
    return (
      <img
        src={brand.logo_url}
        crossOrigin="anonymous"
        alt="Logo"
        style={{ height, maxWidth: 220, objectFit: "contain", display: "block" }}
      />
    );
  }
  return (
    <div
      style={{
        fontSize: 22,
        fontWeight: 800,
        color,
        letterSpacing: 0.5,
        textAlign: align,
        lineHeight: 1.15,
      }}
    >
      {brand.company_name || "Your Company"}
    </div>
  );
}

type ContactKey = "phone" | "email" | "website" | "address";
const CONTACT_ICONS: Record<ContactKey, typeof Phone> = {
  phone: Phone,
  email: Mail,
  website: Globe,
  address: MapPin,
};

/** Phone, email, website and address with round icons; blank items are left out. */
function Contacts({
  brand,
  iconBg,
  color = "#334155",
  direction = "row",
  align = "flex-start",
  keys = ["phone", "email", "website", "address"],
  fontSize = 10,
}: {
  brand: Brand;
  iconBg: string;
  color?: string;
  direction?: "row" | "column";
  align?: "flex-start" | "flex-end" | "center" | "space-between";
  keys?: ContactKey[];
  fontSize?: number;
}) {
  const items = keys.filter((key) => brand[key]?.trim());
  if (items.length === 0) return null;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: direction,
        justifyContent: direction === "row" ? align : undefined,
        alignItems: direction === "column" ? align : "center",
        gap: direction === "row" ? 18 : 6,
        fontSize,
        color,
        flexWrap: "wrap",
      }}
    >
      {items.map((key) => {
        const Icon = CONTACT_ICONS[key];
        return (
          <div
            key={key}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexDirection: align === "flex-end" ? "row-reverse" : "row",
              maxWidth: key === "address" ? 260 : undefined,
              textAlign: align === "flex-end" ? "right" : "left",
            }}
          >
            <span
              style={{
                background: iconBg,
                color: "white",
                width: 18,
                height: 18,
                borderRadius: 999,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Icon size={10} />
            </span>
            <span>{brand[key]}</span>
          </div>
        );
      })}
    </div>
  );
}

function Footer({ children, bottom = 0 }: { children: ReactNode; bottom?: number }) {
  return <div style={{ position: "absolute", left: 0, right: 0, bottom }}>{children}</div>;
}

/* ---------------- Corner Frame ---------------- */

export function CornerFrameTemplate({ brand, letter, children }: DesignProps) {
  const p = letter.primary_color;
  const a = letter.accent_color;
  const corner = (rotate: number, style: React.CSSProperties) => (
    <svg
      width={96}
      height={96}
      viewBox="0 0 96 96"
      style={{ position: "absolute", transform: `rotate(${rotate}deg)`, ...style }}
    >
      <path d="M0 96 V18 Q0 0 18 0 H96 V14 H22 Q14 14 14 22 V96 Z" fill={p} />
      <path d="M22 96 V30 Q22 22 30 22 H96 V26 H30 Q26 26 26 30 V96 Z" fill={a} />
    </svg>
  );
  return (
    <>
      {corner(0, { top: 20, left: 20 })}
      {corner(90, { top: 20, right: 20 })}
      {corner(270, { bottom: 20, left: 20 })}
      {corner(180, { bottom: 20, right: 20 })}
      <div
        style={{
          padding: "64px 72px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Brandmark brand={brand} color={p} />
        {brand.logo_url && brand.company_name ? (
          <div style={{ fontSize: 13, fontWeight: 700, color: a, textAlign: "right" }}>
            {brand.company_name}
          </div>
        ) : null}
      </div>
      <div style={{ padding: "24px 72px 150px" }}>{children}</div>
      <Footer bottom={56}>
        <div style={{ margin: "0 72px", borderTop: `1px solid ${p}`, paddingTop: 12 }}>
          <Contacts brand={brand} iconBg={p} align="space-between" />
        </div>
      </Footer>
    </>
  );
}

/* ---------------- Tab & Stripes ---------------- */

export function TabStripesTemplate({ brand, letter, children }: DesignProps) {
  const p = letter.primary_color;
  const a = letter.accent_color;
  const id = useId().replace(/:/g, "");
  return (
    <>
      <div
        style={{ position: "absolute", top: 0, left: 64, width: 120, height: 10, background: p }}
      />
      <div style={{ padding: "48px 64px 16px" }}>
        <Brandmark brand={brand} color={p} />
      </div>
      <div style={{ padding: "24px 64px 150px" }}>{children}</div>
      <Footer>
        <div style={{ padding: "0 64px 18px" }}>
          <Contacts brand={brand} iconBg={p} align="space-between" />
        </div>
        <svg width="100%" height={26} viewBox={`0 0 ${PAGE_W} 26`} preserveAspectRatio="none">
          <defs>
            <pattern
              id={`stripes-${id}`}
              width={14}
              height={26}
              patternUnits="userSpaceOnUse"
              patternTransform="skewX(-35)"
            >
              <rect width={7} height={26} fill={p} />
            </pattern>
          </defs>
          <rect x={0} y={20} width={PAGE_W} height={6} fill={p} />
          <rect x={0} y={16} width={PAGE_W} height={2} fill={a} />
          <rect x={PAGE_W - 220} y={0} width={220} height={26} fill={`url(#stripes-${id})`} />
        </svg>
      </Footer>
    </>
  );
}

/* ---------------- Wave ---------------- */

export function WaveTemplate({ brand, letter, children }: DesignProps) {
  const p = letter.primary_color;
  const a = letter.accent_color;
  return (
    <>
      <svg
        width={360}
        height={170}
        viewBox="0 0 360 170"
        style={{ position: "absolute", top: 0, right: 0 }}
      >
        <path d="M60 0 C110 70 210 40 250 100 C280 145 330 150 360 170 V0 Z" fill={a} />
        <path d="M110 0 C150 55 230 25 270 75 C300 112 335 118 360 128 V0 Z" fill={p} />
      </svg>
      <svg
        width={300}
        height={150}
        viewBox="0 0 300 150"
        style={{ position: "absolute", bottom: 0, left: 0 }}
      >
        <path d="M0 0 C40 40 30 90 110 110 C170 125 210 120 260 150 H0 Z" fill={a} />
        <path d="M0 40 C30 70 40 110 120 125 C160 133 190 138 215 150 H0 Z" fill={p} />
      </svg>
      <div style={{ padding: "52px 64px 16px", position: "relative" }}>
        <Brandmark brand={brand} color={p} />
      </div>
      <div style={{ padding: "28px 64px 170px", position: "relative" }}>{children}</div>
      <Footer bottom={36}>
        <div style={{ padding: "0 64px", display: "flex", justifyContent: "flex-end" }}>
          <Contacts brand={brand} iconBg={p} direction="column" align="flex-end" />
        </div>
      </Footer>
    </>
  );
}

/* ---------------- Mosaic ---------------- */

export function MosaicTemplate({ brand, letter, children }: DesignProps) {
  const p = letter.primary_color;
  const a = letter.accent_color;
  const tiles: ReactNode[] = [];
  // A fan of triangles in the top-right corner, fading towards the page.
  for (let row = 0; row < 4; row++) {
    for (let col = row; col < 5; col++) {
      const x = 200 - col * 40;
      const y = row * 40;
      const fill = (row + col) % 2 === 0 ? p : a;
      const opacity = 1 - (col - row) * 0.17;
      tiles.push(
        <polygon
          key={`${row}-${col}`}
          points={`${x},${y} ${x + 40},${y} ${x + 40},${y + 40}`}
          fill={fill}
          opacity={opacity}
        />,
        <polygon
          key={`${row}-${col}b`}
          points={`${x},${y} ${x},${y + 40} ${x + 40},${y + 40}`}
          fill={fill === p ? a : p}
          opacity={opacity * 0.55}
        />,
      );
    }
  }
  const teeth = Array.from({ length: 27 }, (_, i) => i * 30);
  return (
    <>
      <svg
        width={240}
        height={160}
        viewBox="0 0 240 160"
        style={{ position: "absolute", top: 0, right: 0 }}
      >
        {tiles}
      </svg>
      <div style={{ padding: "52px 64px 16px" }}>
        <Brandmark brand={brand} color={p} />
      </div>
      <div style={{ padding: "28px 64px 190px" }}>{children}</div>
      <Footer>
        <div style={{ padding: "0 64px 16px" }}>
          <Contacts brand={brand} iconBg={p} direction="column" />
        </div>
        <svg width="100%" height={44} viewBox={`0 0 ${PAGE_W} 44`} preserveAspectRatio="none">
          {teeth.map((x, i) => (
            <polygon
              key={x}
              points={`${x},44 ${x + 15},${i % 2 ? 10 : 18} ${x + 30},44`}
              fill={i % 2 ? p : a}
            />
          ))}
          <rect x={0} y={34} width={PAGE_W} height={10} fill={p} />
        </svg>
      </Footer>
    </>
  );
}

/* ---------------- Pill Footer ---------------- */

export function PillTemplate({ brand, letter, children }: DesignProps) {
  const p = letter.primary_color;
  const a = letter.accent_color;
  return (
    <>
      <div
        style={{
          padding: "52px 64px 16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Brandmark brand={brand} color={p} />
        {brand.company_name && brand.logo_url ? (
          <div
            style={{
              borderRight: `3px solid ${p}`,
              paddingRight: 10,
              fontSize: 11,
              fontWeight: 700,
              color: a,
              textAlign: "right",
            }}
          >
            {brand.company_name}
          </div>
        ) : null}
      </div>
      <div style={{ padding: "28px 64px 130px" }}>{children}</div>
      <Footer bottom={32}>
        <div style={{ display: "flex", alignItems: "center", padding: "0 0 0 0" }}>
          <div
            style={{
              background: a,
              color: "white",
              padding: "12px 28px 12px 64px",
              borderRadius: "0 999px 999px 0",
              position: "relative",
              zIndex: 1,
            }}
          >
            <Contacts
              brand={brand}
              iconBg={p}
              color="white"
              direction="column"
              keys={["phone", "email", "website"]}
              fontSize={9.5}
            />
          </div>
          <div
            style={{
              flex: 1,
              marginLeft: -30,
              marginRight: 40,
              padding: "10px 24px 10px 48px",
              borderRadius: 999,
              background: `linear-gradient(90deg, ${p}, ${a})`,
              color: "white",
              fontSize: 10,
              minHeight: 20,
            }}
          >
            {brand.address}
          </div>
        </div>
      </Footer>
    </>
  );
}

/* ---------------- Angled Band ---------------- */

export function AngledBandTemplate({ brand, letter, children }: DesignProps) {
  const p = letter.primary_color;
  const a = letter.accent_color;
  const initial = (brand.company_name || "Z").trim().charAt(0).toUpperCase();
  return (
    <>
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          right: 40,
          top: 360,
          fontSize: 420,
          fontWeight: 900,
          lineHeight: 1,
          color: p,
          opacity: 0.05,
          pointerEvents: "none",
        }}
      >
        {initial}
      </div>
      <div
        style={{
          padding: "56px 64px 16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Brandmark brand={brand} color={p} />
        {brand.address ? (
          <div
            style={{
              borderLeft: `2px solid ${p}`,
              paddingLeft: 10,
              fontSize: 9,
              color: "#475569",
              maxWidth: 200,
              textTransform: "uppercase",
              letterSpacing: 0.5,
            }}
          >
            {brand.address}
          </div>
        ) : null}
      </div>
      <div style={{ padding: "28px 64px 120px", position: "relative" }}>{children}</div>
      <Footer>
        <div style={{ padding: "0 64px 14px" }}>
          <Contacts
            brand={brand}
            iconBg={a}
            align="space-between"
            keys={["phone", "email", "website"]}
          />
        </div>
        <svg width="100%" height={22} viewBox={`0 0 ${PAGE_W} 22`} preserveAspectRatio="none">
          <rect x={0} y={6} width={PAGE_W} height={16} fill={a} />
          <polygon
            points={`${PAGE_W - 260},22 ${PAGE_W - 236},0 ${PAGE_W},0 ${PAGE_W},22`}
            fill={p}
          />
        </svg>
      </Footer>
    </>
  );
}

/* ---------------- Side Ribbon ---------------- */

export function SideRibbonTemplate({ brand, letter, children }: DesignProps) {
  const p = letter.primary_color;
  const a = letter.accent_color;
  return (
    <>
      <svg
        width={80}
        height={1123}
        viewBox="0 0 80 1123"
        preserveAspectRatio="none"
        style={{ position: "absolute", top: 0, left: 0, height: "100%" }}
      >
        <line x1={40} y1={0} x2={40} y2={1123} stroke={p} strokeWidth={2} />
      </svg>
      <svg
        width={80}
        height={210}
        viewBox="0 0 80 210"
        style={{ position: "absolute", top: 90, left: 0 }}
      >
        <polygon points="18,0 62,22 62,170 40,200 18,170" fill={p} />
        <polygon points="40,40 62,22 62,170 40,200" fill={a} opacity={0.6} />
      </svg>
      <svg
        width={80}
        height={110}
        viewBox="0 0 80 110"
        style={{ position: "absolute", bottom: 120, left: 0 }}
      >
        {[0, 34, 68].map((y) => (
          <rect
            key={y}
            x={28}
            y={y + 6}
            width={24}
            height={24}
            transform={`rotate(45 40 ${y + 18})`}
            fill="white"
            stroke={p}
            strokeWidth={2}
          />
        ))}
      </svg>
      <div
        style={{
          padding: "56px 64px 16px 104px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        <Brandmark brand={brand} color={p} />
        <Contacts
          brand={brand}
          iconBg={p}
          direction="column"
          align="flex-end"
          keys={["phone", "email", "website"]}
          fontSize={9.5}
        />
      </div>
      <div style={{ height: 2, background: p, margin: "8px 64px 0 104px" }} />
      <div style={{ padding: "28px 64px 110px 104px" }}>{children}</div>
      <Footer>
        <div style={{ padding: "0 64px 10px 104px", fontSize: 9.5, color: "#475569" }}>
          {brand.address}
        </div>
        <svg width="100%" height={34} viewBox={`0 0 ${PAGE_W} 34`} preserveAspectRatio="none">
          <rect x={0} y={14} width={PAGE_W} height={20} fill={p} />
          <polygon
            points={`${PAGE_W - 250},14 ${PAGE_W - 220},0 ${PAGE_W},0 ${PAGE_W},14`}
            fill={p}
          />
          <polygon
            points={`${PAGE_W - 200},14 ${PAGE_W - 180},4 ${PAGE_W},4 ${PAGE_W},14`}
            fill={a}
          />
        </svg>
      </Footer>
    </>
  );
}

/* ---------------- Slant Frame ---------------- */

export function SlantFrameTemplate({ brand, letter, children }: DesignProps) {
  const p = letter.primary_color;
  const a = letter.accent_color;
  const stripes = (flip: boolean) => (
    <svg
      width={230}
      height={120}
      viewBox="0 0 230 120"
      style={{
        position: "absolute",
        right: 0,
        ...(flip ? { bottom: 0, transform: "scaleY(-1)" } : { top: 0 }),
      }}
    >
      <polygon points="60,0 230,0 230,120" fill={a} opacity={0.1} />
      <polygon points="120,0 142,0 230,88 230,110" fill={p} />
      <polygon points="156,0 168,0 230,62 230,74" fill={a} />
      <polygon points="182,0 190,0 230,40 230,48" fill={p} />
    </svg>
  );
  return (
    <>
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: 18,
          background: a,
          borderRight: `5px solid ${p}`,
        }}
      />
      {stripes(false)}
      {stripes(true)}
      <div style={{ padding: "52px 64px 16px 72px" }}>
        <Brandmark brand={brand} color={a} />
      </div>
      <div style={{ padding: "28px 80px 160px 72px" }}>{children}</div>
      <Footer bottom={36}>
        <div style={{ padding: "0 64px 0 72px" }}>
          <Contacts brand={brand} iconBg={p} direction="column" />
        </div>
      </Footer>
    </>
  );
}

/* ---------------- Pattern Band ---------------- */

export function PatternBandTemplate({ brand, letter, children }: DesignProps) {
  const p = letter.primary_color;
  const a = letter.accent_color;
  const id = useId().replace(/:/g, "");
  return (
    <>
      <svg
        width={330}
        height={58}
        viewBox="0 0 330 58"
        style={{ position: "absolute", top: 44, right: 0 }}
      >
        <defs>
          <pattern id={`swirl-${id}`} width={28} height={28} patternUnits="userSpaceOnUse">
            <rect width={28} height={28} fill={a} />
            <path
              d="M0 14 Q7 4 14 14 T28 14"
              fill="none"
              stroke={p}
              strokeWidth={4}
              strokeLinecap="round"
            />
            <circle cx={14} cy={24} r={2.5} fill={p} />
          </pattern>
        </defs>
        <polygon points="24,0 330,0 330,58 0,58" fill={`url(#swirl-${id})`} />
      </svg>
      <div
        style={{ padding: "44px 64px 16px", minHeight: 58, display: "flex", alignItems: "center" }}
      >
        <Brandmark brand={brand} color={a} height={52} />
      </div>
      <div style={{ padding: "28px 64px 150px" }}>{children}</div>
      <Footer>
        <div style={{ padding: "0 64px 18px" }}>
          <Contacts brand={brand} iconBg={p} direction="column" />
        </div>
        <div style={{ height: 12, background: a }} />
      </Footer>
    </>
  );
}

export const DESIGN_TEMPLATES = {
  "corner-frame": CornerFrameTemplate,
  "tab-stripes": TabStripesTemplate,
  wave: WaveTemplate,
  mosaic: MosaicTemplate,
  pill: PillTemplate,
  "angled-band": AngledBandTemplate,
  "side-ribbon": SideRibbonTemplate,
  "slant-frame": SlantFrameTemplate,
  "pattern-band": PatternBandTemplate,
} as const;

export type DesignTemplateId = keyof typeof DESIGN_TEMPLATES;
