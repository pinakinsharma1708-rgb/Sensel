import React, { useEffect, useRef } from 'react';

interface HomeScreenProps {
  productCount: number;
  shopCount: number;
  catalogLoaded: boolean;
  onFindLook: () => void;
  onSelectOccasion?: (occasion: string) => void;
  onOpenCatalog: () => void;
  onOpenShops: () => void;
  onOpenSell: () => void;
}

const RAIL_ITEMS: {
  key: string;
  label: string;
  src: string;
  alt: string;
  backdrop: 'cream' | 'marigold';
  mobileKeep: boolean;
  sway: 'a' | 'b';
}[] = [
  {
    key: 'festive',
    label: 'Festive',
    src: '/assets/story/festive.webp',
    alt: 'Man wearing an embroidered ivory sherwani',
    backdrop: 'marigold',
    mobileKeep: true,
    sway: 'a',
  },
  {
    key: 'cocktail',
    label: 'Cocktail',
    src: '/assets/story/cocktail.webp',
    alt: 'Woman wearing a wine sequined evening gown',
    backdrop: 'cream',
    mobileKeep: false,
    sway: 'b',
  },
  {
    key: 'haldi',
    label: 'Haldi',
    src: '/assets/story/haldi.webp',
    alt: 'Woman wearing a yellow embroidered haldi lehenga',
    backdrop: 'cream',
    mobileKeep: true,
    sway: 'a',
  },
  {
    key: 'wedding',
    label: 'Wedding',
    src: '/assets/story/wedding.webp',
    alt: 'Woman wearing a red embroidered bridal lehenga',
    backdrop: 'cream',
    mobileKeep: true,
    sway: 'b',
  },
  {
    key: 'mehendi',
    label: 'Mehendi',
    src: '/assets/story/mehendi.webp',
    alt: 'Woman seated in an emerald green embroidered lehenga',
    backdrop: 'marigold',
    mobileKeep: false,
    sway: 'a',
  },
  {
    key: 'sangeet',
    label: 'Sangeet',
    src: '/assets/story/sangeet.webp',
    alt: 'Woman seated in an embroidered rani pink saree',
    backdrop: 'marigold',
    mobileKeep: true,
    sway: 'b',
  },
  {
    key: 'reception',
    label: 'Reception',
    src: '/assets/story/reception.webp',
    alt: 'Man wearing a navy bandhgala suit',
    backdrop: 'cream',
    mobileKeep: false,
    sway: 'a',
  },
];

const OCCASION_SCENES: {
  key: string;
  word: string;
  occasionValue: string;
  desc: string;
  bg: string;
  wordColor: string;
  wordOpacity: number;
  inkColor: string;
  btnBg: string;
  btnInk: string;
  src: string;
  alt: string;
  transparent: boolean;
}[] = [
  {
    key: 'wedding',
    word: 'Wedding',
    occasionValue: 'Wedding / Pheras',
    desc: 'Bridal lehengas, heirloom zari and classic pheras looks.',
    bg: '#110e09',
    wordColor: '#e3b23c',
    wordOpacity: 0.34,
    inkColor: '#f6eedc',
    btnBg: '#e3b23c',
    btnInk: '#17130f',
    src: '/assets/story/wedding.webp',
    alt: 'Woman wearing a red embroidered bridal lehenga',
    transparent: false,
  },
  {
    key: 'haldi',
    word: 'Haldi',
    occasionValue: 'Haldi',
    desc: 'Marigold brights, airy silhouettes and floral accents.',
    bg: '#261d0e',
    wordColor: '#e3b23c',
    wordOpacity: 0.36,
    inkColor: '#f6eedc',
    btnBg: '#e3b23c',
    btnInk: '#17130f',
    src: '/assets/story/haldi.webp',
    alt: 'Woman wearing a yellow embroidered haldi lehenga with floral jewellery',
    transparent: false,
  },
  {
    key: 'mehendi',
    word: 'Mehendi',
    occasionValue: 'Mehendi',
    desc: 'Emerald weaves and gold shimmer built for daylight celebrations.',
    bg: '#141913',
    wordColor: '#e3b23c',
    wordOpacity: 0.38,
    inkColor: '#f6eedc',
    btnBg: '#e3b23c',
    btnInk: '#17130f',
    src: '/assets/story/outfit.webp',
    alt: 'Woman seated in an embroidered emerald green lehenga',
    transparent: true,
  },
  {
    key: 'sangeet',
    word: 'Sangeet',
    occasionValue: 'Sangeet',
    desc: 'Evening drape, movement and understated zari sparkle.',
    bg: '#1d1611',
    wordColor: '#f6eedc',
    wordOpacity: 0.28,
    inkColor: '#f6eedc',
    btnBg: '#e3b23c',
    btnInk: '#17130f',
    src: '/assets/story/sangeet.webp',
    alt: 'Woman seated in an embroidered rani pink saree',
    transparent: false,
  },
  {
    key: 'reception',
    word: 'Reception',
    occasionValue: 'Reception',
    desc: 'Tailored bandhgalas and refined after-dark statements.',
    bg: '#10100e',
    wordColor: '#e3b23c',
    wordOpacity: 0.32,
    inkColor: '#f6eedc',
    btnBg: '#e3b23c',
    btnInk: '#17130f',
    src: '/assets/story/reception.webp',
    alt: 'Man wearing a navy bandhgala suit',
    transparent: false,
  },
];

const HOW_STEPS = [
  {
    num: '01',
    title: 'Tell us the occasion',
    desc: 'Choose the celebration, preferred colours and which pieces you already own.',
  },
  {
    num: '02',
    title: 'Set your budget',
    desc: 'Enter one clear spending ceiling so every matched piece stays honest to your plan.',
  },
  {
    num: '03',
    title: 'See where to buy',
    desc: 'Compare complete looks combining curated online links and approved local boutiques.',
  },
];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Monotone cubic Hermite spline (never overshoots).
 * Creates flat dwell plateaus while focal outfits and headlines sit on screen.
 */
function curve(points: [number, number][]): (x: number) => number {
  const n = points.length;
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    d[i] = (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  }
  for (let i = 0; i < n; i++) {
    if (i === 0) m[i] = d[0];
    else if (i === n - 1) m[i] = d[n - 2];
    else if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else m[i] = (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  }
  return (rawX: number) => {
    const x = clamp(rawX, points[0][0], points[n - 1][0]);
    let i = 0;
    while (i < n - 2 && x > points[i + 1][0]) i++;
    const h = points[i + 1][0] - points[i][0];
    const t = (x - points[i][0]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * points[i][1] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (3 * t2 - 2 * t3) * points[i + 1][1] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}

// Overshoot-free dwell curves for Scene 1 pan & Scene 2 choreography
const railPanCurve = curve([
  [0, 0],
  [0.14, 0.08],
  [0.38, 0.36],
  [0.58, 0.44],
  [0.82, 0.88],
  [1, 1],
]);

const lookFlyCurve = curve([
  [0, 0],
  [0.14, 0],
  [0.38, 0.92],
  [0.58, 1],
  [0.78, 0.45],
  [0.94, 0.3],
  [1, 0.3],
]);

const occScaleCurve = curve([
  [0, 0],
  [0.12, 0.08],
  [0.25, 0.25],
  [0.37, 0.32],
  [0.5, 0.5],
  [0.62, 0.58],
  [0.75, 0.75],
  [0.87, 0.84],
  [1, 1],
]);

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onFindLook,
  onSelectOccasion,
  onOpenSell,
}) => {
  // Section track refs
  const railTrackRef = useRef<HTMLElement | null>(null);
  const lookTrackRef = useRef<HTMLElement | null>(null);
  const occTrackRef = useRef<HTMLElement | null>(null);

  // Scene 1 DOM refs
  const railBarRef = useRef<HTMLDivElement | null>(null);
  const railRowRef = useRef<HTMLDivElement | null>(null);
  const railHeaderRef = useRef<HTMLDivElement | null>(null);
  const railHintRef = useRef<HTMLDivElement | null>(null);
  const railItemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const railLineRefs = useRef<(HTMLSpanElement | null)[]>([]);

  // Scene 2 DOM refs
  const lookWineBgRef = useRef<HTMLDivElement | null>(null);
  const lookHeaderRef = useRef<HTMLDivElement | null>(null);
  const lookCenterRef = useRef<HTMLDivElement | null>(null);
  const lookFooterRef = useRef<HTMLDivElement | null>(null);
  const lookLineRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const pieceJewelleryRef = useRef<HTMLDivElement | null>(null);
  const pieceBagRef = useRef<HTMLDivElement | null>(null);
  const pieceFootwearRef = useRef<HTMLDivElement | null>(null);
  const lineJewelleryRef = useRef<HTMLSpanElement | null>(null);
  const lineBagRef = useRef<HTMLSpanElement | null>(null);
  const lineFootwearRef = useRef<HTMLSpanElement | null>(null);

  // Scene 3 DOM refs
  const occSlideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const occWordRefs = useRef<(HTMLDivElement | null)[]>([]);
  const occModelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const occDescRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const occDotRefs = useRef<(HTMLSpanElement | null)[]>([]);

  // Lower sections continuous gold zari SVG thread
  const lowerWrapRef = useRef<HTMLDivElement | null>(null);
  const zariSvgRef = useRef<SVGSVGElement | null>(null);
  const zariPathRef = useRef<SVGPathElement | null>(null);

  const handleOccasionClick = (occasionValue: string) => {
    if (onSelectOccasion) {
      onSelectOccasion(occasionValue);
    } else {
      onFindLook();
    }
  };

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = mq.matches;
    let rafId = 0;
    let lastTime = 0;

    // Damped inertial progress state for smooth cinema-like motion
    let s1 = -1;
    let s2 = -1;
    let s3 = -1;
    let sZari = -1;
    let zariLen = 0;

    const getProgress = (el: HTMLElement | null): number => {
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      return clamp(-rect.top / scrollable);
    };

    const getZariGoal = (): number => {
      const wrap = lowerWrapRef.current;
      if (!wrap) return 0;
      const rect = wrap.getBoundingClientRect();
      const h = Math.max(1, wrap.offsetHeight);
      return clamp((window.innerHeight * 0.78 - rect.top) / h);
    };

    const layoutZariPath = () => {
      const wrap = lowerWrapRef.current;
      const svg = zariSvgRef.current;
      const path = zariPathRef.current;
      if (!wrap || !svg || !path) return;
      const w = wrap.clientWidth;
      const h = wrap.scrollHeight;
      if (w <= 0 || h <= 0) return;

      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const isMobile = w <= 760;
      let d: string;
      if (isMobile) {
        // Keep the golden thread clear of mobile text along the right edge
        const xR = w - 22;
        const xIn = w - 58;
        d = [
          `M ${xR} 0`,
          `C ${xR} ${h * 0.14}, ${xIn} ${h * 0.18}, ${xR - 4} ${h * 0.34}`,
          `S ${xIn - 6} ${h * 0.56}, ${xR - 4} ${h * 0.72}`,
          `S ${xIn} ${h * 0.88}, ${xR} ${h}`,
        ].join(' ');
      } else {
        // Sweeping couture zari curve weaving behind the three steps & CTA
        const cx = w * 0.5;
        d = [
          `M ${cx} 0`,
          `C ${w * 0.18} ${h * 0.14}, ${w * 0.08} ${h * 0.24}, ${w * 0.26} ${h * 0.36}`,
          `S ${w * 0.92} ${h * 0.52}, ${w * 0.74} ${h * 0.66}`,
          `S ${w * 0.16} ${h * 0.84}, ${cx} ${h}`,
        ].join(' ');
      }

      path.setAttribute('d', d);
      path.setAttribute('stroke-width', isMobile ? '1.5' : '2');
      try {
        zariLen = path.getTotalLength();
        path.style.strokeDasharray = `${zariLen}`;
        if (reduced) {
          path.style.strokeDashoffset = '0';
        }
      } catch {
        zariLen = 0;
      }
    };

    const resetForReducedMotion = () => {
      if (railBarRef.current) railBarRef.current.style.transform = 'scaleX(1)';
      if (railRowRef.current) railRowRef.current.style.transform = '';
      if (railHeaderRef.current) {
        railHeaderRef.current.style.opacity = '1';
        railHeaderRef.current.style.transform = '';
      }
      railLineRefs.current.forEach((span) => {
        if (!span) return;
        span.style.transform = 'none';
        span.style.opacity = '1';
      });
      railItemRefs.current.forEach((node) => {
        if (!node) return;
        node.style.opacity = '1';
        node.style.transform = '';
      });
      if (lookWineBgRef.current) lookWineBgRef.current.style.opacity = '1';
      if (lookHeaderRef.current) {
        lookHeaderRef.current.style.opacity = '1';
        lookHeaderRef.current.style.transform = '';
      }
      lookLineRefs.current.forEach((span) => {
        if (!span) return;
        span.style.transform = 'none';
        span.style.opacity = '1';
      });
      if (lookCenterRef.current) {
        lookCenterRef.current.style.opacity = '1';
        lookCenterRef.current.style.transform = '';
      }
      [pieceJewelleryRef, pieceBagRef, pieceFootwearRef].forEach((r) => {
        if (!r.current) return;
        r.current.style.opacity = '1';
        r.current.style.transform = '';
      });
      [lineJewelleryRef, lineBagRef, lineFootwearRef].forEach((r) => {
        if (!r.current) return;
        r.current.style.opacity = '1';
        r.current.style.transform = 'scaleX(1)';
      });
      occSlideRefs.current.forEach((node) => {
        if (!node) return;
        node.style.opacity = '1';
        node.style.transform = '';
        node.classList.add('is-active');
      });
      occWordRefs.current.forEach((node) => {
        if (!node) return;
        node.style.transform = '';
      });
      occModelRefs.current.forEach((node) => {
        if (!node) return;
        node.style.transform = '';
      });
      occDescRefs.current.forEach((span) => {
        if (!span) return;
        span.style.transform = 'none';
        span.style.opacity = '1';
      });
      if (zariPathRef.current) {
        zariPathRef.current.style.strokeDashoffset = '0';
      }
    };

    const renderFrame = (now: number) => {
      rafId = 0;
      if (reduced) {
        resetForReducedMotion();
        return;
      }

      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
      lastTime = now;
      const damp = 1 - Math.exp(-dt / 0.1);

      const g1 = getProgress(railTrackRef.current);
      const g2 = getProgress(lookTrackRef.current);
      const g3 = getProgress(occTrackRef.current);
      const gZari = getZariGoal();

      if (s1 < 0) {
        s1 = g1;
        s2 = g2;
        s3 = g3;
        sZari = gZari;
      } else {
        s1 += (g1 - s1) * damp;
        s2 += (g2 - s2) * damp;
        s3 += (g3 - s3) * damp;
        sZari += (gZari - sZari) * damp;
      }

      const isMobile = window.innerWidth <= 760;

      // ---------- SCENE 1: THE RAIL ----------
      const p1 = s1;
      const pan = railPanCurve(p1);
      const barDraw = smooth(seg(p1, 0, 0.22));
      const focusT = smooth(seg(p1, 0.36, 0.88));
      const midIndex = 3; // wedding red bridal lehenga

      if (railBarRef.current) {
        railBarRef.current.style.transform = `scaleX(${Math.max(0.28, barDraw).toFixed(3)})`;
        railBarRef.current.style.opacity = `${lerp(0.65, 1, barDraw).toFixed(3)}`;
      }
      if (railRowRef.current) {
        const shiftPx = lerp(isMobile ? 22 : 68, isMobile ? -18 : -46, pan);
        railRowRef.current.style.transform = `translate3d(${shiftPx.toFixed(1)}px, 0, 0)`;
      }
      if (railHeaderRef.current) {
        const lift = lerp(0, -10, smooth(seg(p1, 0.55, 1)));
        railHeaderRef.current.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0)`;
        railHeaderRef.current.style.opacity = '1';
      }
      // Subtle upward mask drift as user leaves Scene 1
      railLineRefs.current.forEach((span, idx) => {
        if (!span) return;
        const leave = smooth(seg(p1, 0.72 + idx * 0.05, 1.0));
        const yPct = lerp(0, -18, leave);
        span.style.transform = `translate3d(0, ${yPct.toFixed(1)}%, 0)`;
        span.style.opacity = `${lerp(1, 0.72, leave).toFixed(3)}`;
      });
      if (railHintRef.current) {
        railHintRef.current.style.opacity = `${(1 - smooth(seg(p1, 0.05, 0.32))).toFixed(3)}`;
      }

      railItemRefs.current.forEach((node, idx) => {
        if (!node) return;
        const slideIn = smooth(seg(p1, 0, 0.26));
        const entryY = lerp(idx % 2 === 0 ? 18 : 28, 0, slideIn);
        if (idx === midIndex) {
          const scale = lerp(1, isMobile ? 1.14 : 1.24, focusT);
          const forwardY = lerp(0, isMobile ? -6 : -14, focusT);
          node.style.opacity = '1';
          node.style.zIndex = '5';
          node.style.transform = `translate3d(0, ${(entryY + forwardY).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        } else {
          const dist = Math.abs(idx - midIndex);
          const fade = lerp(1, dist === 1 ? 0.42 : 0.2, focusT);
          const scale = lerp(1, 0.9, focusT);
          node.style.opacity = `${fade.toFixed(3)}`;
          node.style.zIndex = '1';
          node.style.transform = `translate3d(0, ${entryY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        }
      });

      // ---------- SCENE 2: THE LOOK COMES TOGETHER ----------
      const p2 = s2;
      const wineAlpha = smooth(seg(p2, 0.0, 0.16));
      const spreadAmount = lookFlyCurve(p2);
      const flyOut = smooth(seg(p2, 0.14, 0.44));
      const gather = smooth(seg(p2, 0.62, 0.92));
      const lineDraw = smooth(seg(p2, 0.22, 0.48)) * (1 - gather * 0.42);
      const pieceAlpha = smooth(seg(p2, 0.14, 0.32));
      const centerScale = lerp(0.92, 1.0, smooth(seg(p2, 0.06, 0.35))) * lerp(1, 1.05, gather);
      const headerAlpha = smooth(seg(p2, 0.08, 0.24));
      const captionAlpha = smooth(seg(p2, 0.5, 0.72));

      if (lookWineBgRef.current) {
        lookWineBgRef.current.style.opacity = `${wineAlpha.toFixed(3)}`;
      }
      if (lookHeaderRef.current) {
        lookHeaderRef.current.style.opacity = `${headerAlpha.toFixed(3)}`;
      }
      // Masked line-reveal for Scene 2 headline lines
      lookLineRefs.current.forEach((span, idx) => {
        if (!span) return;
        const enter = smooth(seg(p2, 0.08 + idx * 0.045, 0.26 + idx * 0.045));
        span.style.transform = `translate3d(0, ${(105 * (1 - enter)).toFixed(1)}%, 0)`;
        span.style.opacity = `${enter.toFixed(3)}`;
      });
      if (lookCenterRef.current) {
        lookCenterRef.current.style.transform = `scale(${centerScale.toFixed(3)})`;
      }
      if (lookFooterRef.current) {
        lookFooterRef.current.style.opacity = `${captionAlpha.toFixed(3)}`;
        lookFooterRef.current.style.transform = `translate3d(0, ${lerp(14, 0, captionAlpha).toFixed(1)}px, 0)`;
      }

      const yOut = isMobile ? 16 : 26;

      if (pieceJewelleryRef.current) {
        const xVal = isMobile ? lerp(-18, 0, flyOut) * (1 - gather * 0.5) : lerp(58, -18, spreadAmount);
        const yVal = isMobile ? lerp(12, 0, flyOut) : lerp(32, -yOut, spreadAmount);
        pieceJewelleryRef.current.style.opacity = `${pieceAlpha.toFixed(3)}`;
        pieceJewelleryRef.current.style.transform = `translate3d(${xVal.toFixed(1)}px, ${yVal.toFixed(1)}px, 0) scale(${lerp(0.84, 1, flyOut).toFixed(3)})`;
      }
      if (pieceBagRef.current) {
        const xVal = isMobile ? lerp(18, 0, flyOut) * (1 - gather * 0.5) : lerp(58, -18, spreadAmount);
        const yVal = isMobile ? lerp(16, 0, flyOut) : lerp(-20, yOut, spreadAmount);
        pieceBagRef.current.style.opacity = `${pieceAlpha.toFixed(3)}`;
        pieceBagRef.current.style.transform = `translate3d(${xVal.toFixed(1)}px, ${yVal.toFixed(1)}px, 0) scale(${lerp(0.84, 1, flyOut).toFixed(3)})`;
      }
      if (pieceFootwearRef.current) {
        const xVal = isMobile ? lerp(-14, 0, flyOut) * (1 - gather * 0.5) : lerp(-58, 18, spreadAmount);
        const yVal = isMobile ? lerp(18, 0, flyOut) : lerp(10, 0, spreadAmount);
        pieceFootwearRef.current.style.opacity = `${pieceAlpha.toFixed(3)}`;
        pieceFootwearRef.current.style.transform = `translate3d(${xVal.toFixed(1)}px, ${yVal.toFixed(1)}px, 0) scale(${lerp(0.84, 1, flyOut).toFixed(3)})`;
      }
      [lineJewelleryRef, lineBagRef, lineFootwearRef].forEach((ref) => {
        if (!ref.current) return;
        ref.current.style.transform = `scaleX(${clamp(lineDraw).toFixed(3)})`;
        ref.current.style.opacity = `${clamp(lineDraw * 1.1).toFixed(3)}`;
      });

      // ---------- SCENE 3: EVERY CELEBRATION (5 occasions) ----------
      const p3 = occScaleCurve(s3);
      const count = OCCASION_SCENES.length;
      const scaled = p3 * (count - 1);
      const activeIdx = Math.round(scaled);

      occSlideRefs.current.forEach((slide, i) => {
        if (!slide) return;
        const dist = scaled - i; // 0 when centered
        const absDist = Math.abs(dist);
        const opacity = clamp(1 - smooth(clamp((absDist - 0.16) / 0.52)));
        slide.style.opacity = `${opacity.toFixed(3)}`;
        slide.style.zIndex = i === activeIdx ? '3' : '1';
        slide.classList.toggle('is-active', i === activeIdx);

        const wordNode = occWordRefs.current[i];
        if (wordNode) {
          const wordShiftX = dist * (isMobile ? -34 : -68);
          wordNode.style.transform = `translate3d(${wordShiftX.toFixed(1)}px, 0, 0)`;
        }
        const modelNode = occModelRefs.current[i];
        if (modelNode) {
          const modelShiftY = dist * (isMobile ? -18 : -28);
          const modelScale = lerp(1.02, 0.94, clamp(absDist));
          modelNode.style.transform = `translate3d(0, ${modelShiftY.toFixed(1)}px, 0) scale(${modelScale.toFixed(3)})`;
        }
        const descSpan = occDescRefs.current[i];
        if (descSpan) {
          const reveal = clamp(1 - smooth(clamp((absDist - 0.08) / 0.36)));
          descSpan.style.transform = `translate3d(0, ${(100 * (1 - reveal)).toFixed(1)}%, 0)`;
          descSpan.style.opacity = `${reveal.toFixed(3)}`;
        }
      });

      occDotRefs.current.forEach((dot, i) => {
        if (!dot) return;
        dot.classList.toggle('active', i === activeIdx);
      });

      // ---------- CONTINUOUS GOLD ZARI SVG THREAD ----------
      if (zariPathRef.current && zariLen > 0) {
        zariPathRef.current.style.strokeDashoffset = `${(zariLen * (1 - clamp(sZari))).toFixed(1)}`;
      }

      // Keep damping smoothly until settled
      const unsettled =
        Math.abs(g1 - s1) > 0.0005 ||
        Math.abs(g2 - s2) > 0.0005 ||
        Math.abs(g3 - s3) > 0.0005 ||
        Math.abs(gZari - sZari) > 0.0005;

      if (unsettled) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        lastTime = 0;
      }
    };

    const scheduleFrame = () => {
      if (!rafId) rafId = window.requestAnimationFrame(renderFrame);
    };

    const onResize = () => {
      layoutZariPath();
      scheduleFrame();
    };

    const onMqChange = () => {
      reduced = mq.matches;
      s1 = -1;
      layoutZariPath();
      scheduleFrame();
    };

    const ro =
      typeof ResizeObserver !== 'undefined' && lowerWrapRef.current
        ? new ResizeObserver(() => {
            layoutZariPath();
            scheduleFrame();
          })
        : null;
    if (lowerWrapRef.current) ro?.observe(lowerWrapRef.current);

    mq.addEventListener?.('change', onMqChange);
    window.addEventListener('scroll', scheduleFrame, { passive: true });
    window.addEventListener('resize', onResize);
    layoutZariPath();
    renderFrame(performance.now());

    return () => {
      ro?.disconnect();
      mq.removeEventListener?.('change', onMqChange);
      window.removeEventListener('scroll', scheduleFrame);
      window.removeEventListener('resize', onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="hs-root">
      {/* ==================== SCENE 1: THE RAIL (2 screens) ==================== */}
      <section
        className="hs-track hs-scene-rail"
        ref={railTrackRef}
        aria-label="Scene 1: The Rail"
      >
        <div className="hs-stage hs-rail-stage">
          <div className="hs-rail-header" ref={railHeaderRef}>
            <div className="hs-rail-kicker">SENSEL · Mumbai</div>
            <h1 className="hs-rail-title">
              <span className="ln">
                <span
                  ref={(el) => {
                    railLineRefs.current[0] = el;
                  }}
                >
                  Find the one
                </span>
              </span>
              <span className="ln">
                <span
                  ref={(el) => {
                    railLineRefs.current[1] = el;
                  }}
                >
                  that feels right
                </span>
              </span>
            </h1>
            <div className="hs-rail-actions">
              <button type="button" className="hs-btn hs-btn-wine" onClick={onFindLook}>
                Find my look
              </button>
            </div>
          </div>

          <div className="hs-rail-viewport">
            <div className="hs-rail-bar" ref={railBarRef} aria-hidden="true" />
            <div className="hs-rail-row" ref={railRowRef}>
              {RAIL_ITEMS.map((item, idx) => (
                <div
                  key={item.key}
                  ref={(el) => {
                    railItemRefs.current[idx] = el;
                  }}
                  className={`hs-rail-item ${item.mobileKeep ? '' : 'hs-rail-desktop-only'}`}
                >
                  <div className={item.sway === 'a' ? 'hs-sway-a' : 'hs-sway-b'}>
                    <div className="hs-rail-hanger" aria-hidden="true" />
                    <div
                      className={`hs-rail-card ${
                        item.backdrop === 'marigold'
                          ? 'hs-rail-card-marigold'
                          : 'hs-rail-card-cream'
                      }`}
                    >
                      <img
                        src={item.src}
                        alt={item.alt}
                        decoding="async"
                        loading={item.key === 'wedding' ? 'eager' : 'lazy'}
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div className="hs-rail-caption">{item.label}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="hs-rail-hint" ref={railHintRef} aria-hidden="true">
            Scroll to explore
          </div>
        </div>
      </section>

      {/* ==================== SCENE 2: THE LOOK COMES TOGETHER (3 screens) ==================== */}
      <section
        className="hs-track hs-scene-look"
        ref={lookTrackRef}
        aria-label="Scene 2: The Look Comes Together"
      >
        <div className="hs-stage hs-look-stage">
          <div className="hs-look-bg-wine" ref={lookWineBgRef} aria-hidden="true" />

          <div className="hs-look-header" ref={lookHeaderRef}>
            <div className="hs-look-kicker">Complete Look Planning</div>
            <h2 className="hs-look-title">
              <span className="ln">
                <span
                  ref={(el) => {
                    lookLineRefs.current[0] = el;
                  }}
                >
                  Four pieces.
                </span>
              </span>
              <span className="ln">
                <span
                  ref={(el) => {
                    lookLineRefs.current[1] = el;
                  }}
                >
                  One budget.
                </span>
              </span>
            </h2>
            <p className="hs-look-sub">
              Outfit, jewellery, footwear and bag balanced together without guesswork.
            </p>
          </div>

          <div className="hs-look-board">
            {/* Left column: Jewellery & Bag */}
            <div className="hs-look-col hs-look-col-left">
              <div className="hs-piece hs-piece-left" ref={pieceJewelleryRef}>
                <span className="hs-piece-line" ref={lineJewelleryRef} aria-hidden="true" />
                <div className="hs-piece-body">
                  <div className="hs-piece-frame">
                    <img
                      src="/assets/story/jewellery.webp"
                      alt="Kundan chandbali earrings with pearl drops"
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <span className="hs-piece-label">Jewellery</span>
                </div>
              </div>

              <div className="hs-piece hs-piece-left" ref={pieceBagRef}>
                <span className="hs-piece-line" ref={lineBagRef} aria-hidden="true" />
                <div className="hs-piece-body">
                  <div className="hs-piece-frame">
                    <img
                      src="/assets/story/bag.webp"
                      alt="Embroidered ivory and gold potli bag"
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <span className="hs-piece-label">Bag</span>
                </div>
              </div>
            </div>

            {/* Center: outfit.webp (transparent emerald lehenga) */}
            <div className="hs-look-center" ref={lookCenterRef}>
              <img
                src="/assets/story/outfit.webp"
                alt="Woman seated in an embroidered emerald green lehenga"
                className="hs-look-outfit-img"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
              />
              <span className="hs-look-center-label">Outfit</span>
            </div>

            {/* Right column: Footwear */}
            <div className="hs-look-col hs-look-col-right">
              <div className="hs-piece hs-piece-right" ref={pieceFootwearRef}>
                <span className="hs-piece-line" ref={lineFootwearRef} aria-hidden="true" />
                <div className="hs-piece-body">
                  <div className="hs-piece-frame">
                    <img
                      src="/assets/story/footwear.webp"
                      alt="Pair of embroidered gold and ivory juttis"
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <span className="hs-piece-label">Footwear</span>
                </div>
              </div>
            </div>
          </div>

          <div className="hs-look-footer" ref={lookFooterRef}>
            <button type="button" className="hs-btn hs-btn-ivory" onClick={onFindLook}>
              Find my look
            </button>
          </div>
        </div>
      </section>

      {/* ==================== SCENE 3: EVERY CELEBRATION (5 screens) ==================== */}
      <section
        className="hs-track hs-scene-occ"
        ref={occTrackRef}
        aria-label="Scene 3: Every Celebration"
      >
        <div className="hs-stage hs-occ-stage">
          {OCCASION_SCENES.map((occ, idx) => (
            <div
              key={occ.key}
              ref={(el) => {
                occSlideRefs.current[idx] = el;
              }}
              className={`hs-occ-slide ${idx === 0 ? 'is-first is-active' : ''}`}
            >
              <div
                className="hs-occ-bg"
                style={{ backgroundColor: occ.bg }}
                aria-hidden="true"
              />

              {/* Huge occasion word behind the model */}
              <div className="hs-occ-word-layer" aria-hidden="true">
                <div
                  className="hs-occ-word"
                  ref={(el) => {
                    occWordRefs.current[idx] = el;
                  }}
                  style={{ color: occ.wordColor, opacity: occ.wordOpacity }}
                >
                  {occ.word}
                </div>
              </div>

              {/* Uncropped model image in front */}
              <div
                className="hs-occ-model-wrap"
                ref={(el) => {
                  occModelRefs.current[idx] = el;
                }}
              >
                <div
                  className={`hs-occ-model-frame ${
                    occ.transparent
                      ? 'hs-occ-model-frame-transparent'
                      : 'hs-occ-model-frame-opaque'
                  }`}
                >
                  <img
                    src={occ.src}
                    alt={occ.alt}
                    className="hs-occ-model-img"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>

              {/* Bottom caption + CTA kept clear of face & outfit */}
              <div className="hs-occ-bottom" style={{ color: occ.inkColor }}>
                <p className="hs-occ-desc">
                  <span className="ln">
                    <span
                      ref={(el) => {
                        occDescRefs.current[idx] = el;
                      }}
                    >
                      {occ.desc}
                    </span>
                  </span>
                </p>
                <button
                  type="button"
                  className="hs-btn"
                  style={{ backgroundColor: occ.btnBg, color: occ.btnInk }}
                  onClick={() => handleOccasionClick(occ.occasionValue)}
                >
                  Find {occ.word} look
                </button>
              </div>
            </div>
          ))}

          <div className="hs-occ-progress" aria-hidden="true">
            {OCCASION_SCENES.map((occ, idx) => (
              <span
                key={occ.key}
                ref={(el) => {
                  occDotRefs.current[idx] = el;
                }}
                className={`hs-occ-dot ${idx === 0 ? 'active' : ''}`}
              />
            ))}
          </div>
        </div>
      </section>

      <div className="hs-lower-wrap" ref={lowerWrapRef}>
        <svg
          id="hs-zari"
          ref={zariSvgRef}
          className="hs-zari-svg"
          aria-hidden="true"
          preserveAspectRatio="none"
        >
          <path ref={zariPathRef} d="" />
        </svg>

        {/* ==================== SCENE 4: HOW IT WORKS ==================== */}
        <section className="hs-how" aria-labelledby="hs-how-heading">
          <div className="hs-how-inner">
            <h2 id="hs-how-heading" className="hs-how-title">
              How it works
            </h2>
            <div className="hs-how-grid">
              {HOW_STEPS.map((step) => (
                <div key={step.num} className="hs-how-step">
                  <div className="hs-how-num">{step.num}</div>
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== END SECTION ==================== */}
        <section className="hs-end" aria-labelledby="hs-end-heading">
          <div className="hs-end-inner">
            <h2 id="hs-end-heading" className="hs-end-title">
              Your look is waiting
            </h2>
            <button type="button" className="hs-btn hs-btn-ivory" onClick={onFindLook}>
              Find my look
            </button>
          </div>
        </section>

        {/* Small Sell on SENSEL band */}
        <section className="hs-sell-band" aria-label="Sell on SENSEL">
          <div className="hs-sell-inner">
            <div>
              <h2 className="hs-sell-title">Sell on SENSEL</h2>
              <p className="hs-sell-desc">
                Local boutiques can apply to list wedding and festive pieces in one plain workspace.
              </p>
            </div>
            <button
              type="button"
              className="hs-btn hs-btn-outline-dark"
              onClick={onOpenSell}
            >
              Enrol your shop
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
