import type { Theme } from '../types.js';
import { darken, lighten, mix, readableInk } from '../util/color.js';

/**
 * Erzeugt das Stylesheet einer generierten Website aus den Theme-Token.
 *
 * Alles steckt in einer Datei, es werden keine externen Ressourcen geladen –
 * die fertige Seite funktioniert damit auch auf einfachem Webspace ohne
 * Aufbau externer Verbindungen.
 */
export function renderCss(theme: Theme): string {
  const onPrimary = readableInk(theme.primary);
  const border = mix(theme.ink, '#ffffff', 0.86);
  const heroTint = lighten(theme.primary, 0.9);
  const sectionGap = theme.vibe === 'bold' ? '5.5rem' : theme.vibe === 'soft' ? '5rem' : '4.5rem';

  return `/* Automatisch erzeugt von Sitesmith – Theme: ${theme.name} */
:root {
  --primary: ${theme.primary};
  --primary-dark: ${darken(theme.primary, 0.18)};
  --on-primary: ${onPrimary};
  --accent: ${theme.accent};
  --surface: ${theme.surface};
  --bg: #ffffff;
  --ink: ${theme.ink};
  --muted: ${theme.muted};
  --border: ${border};
  --radius: ${theme.radius};
  --radius-sm: calc(${theme.radius} / 2);
  --shadow: 0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 32px -12px rgba(15, 23, 42, 0.18);
  --container: 1120px;
  --section-gap: ${sectionGap};
  --heading-font: ${theme.headingFont};
  --body-font: ${theme.bodyFont};
}

*, *::before, *::after { box-sizing: border-box; }

html { scroll-behavior: smooth; }
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}

body {
  margin: 0;
  font-family: var(--body-font);
  font-size: 1.0625rem;
  line-height: 1.65;
  color: var(--ink);
  background: var(--bg);
  -webkit-font-smoothing: antialiased;
}

h1, h2, h3, h4 { font-family: var(--heading-font); line-height: 1.15; margin: 0 0 0.5em; text-wrap: balance; }
h1 { font-size: clamp(2.1rem, 5vw, 3.4rem); letter-spacing: -0.02em; }
h2 { font-size: clamp(1.6rem, 3.4vw, 2.3rem); letter-spacing: -0.015em; }
h3 { font-size: 1.2rem; }
p { margin: 0 0 1em; }
p:last-child { margin-bottom: 0; }
img { max-width: 100%; height: auto; display: block; }

a { color: var(--primary-dark); }
a:focus-visible, button:focus-visible, summary:focus-visible, input:focus-visible, textarea:focus-visible {
  outline: 3px solid var(--accent);
  outline-offset: 2px;
  border-radius: var(--radius-sm);
}

.container { width: min(100% - 2.5rem, var(--container)); margin-inline: auto; }
.skip-link {
  position: absolute; left: -9999px; top: 0; z-index: 100;
  background: var(--primary); color: var(--on-primary); padding: 0.75rem 1.25rem;
}
.skip-link:focus { left: 0; }

/* ---------- Kopfbereich ---------- */
.site-header {
  position: sticky; top: 0; z-index: 50;
  background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--border);
}
.site-header .container { display: flex; align-items: center; gap: 1.5rem; min-height: 4.5rem; }
.brand { font-family: var(--heading-font); font-weight: 700; font-size: 1.15rem; color: var(--ink); text-decoration: none; margin-right: auto; }
.brand span { color: var(--primary); }
.nav { display: flex; gap: 0.35rem; align-items: center; }
.nav a {
  color: var(--muted); text-decoration: none; font-size: 0.95rem;
  padding: 0.5rem 0.7rem; border-radius: var(--radius-sm);
}
.nav a:hover { color: var(--ink); background: var(--surface); }
.nav-toggle {
  display: none; background: none; border: 1px solid var(--border);
  border-radius: var(--radius-sm); padding: 0.5rem 0.7rem; font: inherit; color: var(--ink); cursor: pointer;
}

/* ---------- Schaltflächen ---------- */
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem;
  padding: 0.85rem 1.5rem; border-radius: var(--radius); border: 1px solid transparent;
  font: inherit; font-weight: 600; text-decoration: none; cursor: pointer;
  transition: transform 0.15s ease, background-color 0.15s ease;
}
.btn:hover { transform: translateY(-1px); }
.btn-primary { background: var(--primary); color: var(--on-primary); }
.btn-primary:hover { background: var(--primary-dark); }
.btn-ghost { background: transparent; color: var(--ink); border-color: var(--border); }
.btn-ghost:hover { background: var(--surface); }

/* ---------- Sektionen ---------- */
section { padding-block: var(--section-gap); }
/* Abwechselnder Hintergrund – aber nur dort, wo die Sektion keinen eigenen mitbringt.
   Ohne das :not() würde diese Regel .hero, .trust und .cta-band überstimmen. */
section:not(.hero):not(.trust):not(.cta-band):nth-of-type(even) { background: var(--surface); }
.section-head { max-width: 44rem; margin-bottom: 2.75rem; }
.section-head p { color: var(--muted); font-size: 1.1rem; margin: 0; }
.eyebrow {
  display: inline-block; font-size: 0.8rem; font-weight: 700; letter-spacing: 0.12em;
  text-transform: uppercase; color: var(--primary); margin-bottom: 0.75rem;
}

/* ---------- Startbereich ---------- */
.hero {
  padding-block: calc(var(--section-gap) * 1.3);
  background: linear-gradient(170deg, ${heroTint} 0%, var(--bg) 65%);
}
.hero-inner { max-width: 46rem; }
.hero p { font-size: 1.2rem; color: var(--muted); max-width: 38rem; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 2rem; }

/* ---------- Vertrauensleiste ---------- */
.trust { padding-block: 2rem; border-block: 1px solid var(--border); background: var(--bg); }
.trust ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 1rem 2.5rem; }
.trust li { display: flex; gap: 0.6rem; align-items: baseline; color: var(--muted); font-size: 0.98rem; }
.trust strong { color: var(--ink); }
.trust li::before { content: "✓"; color: var(--primary); font-weight: 700; }

/* ---------- Raster und Karten ---------- */
.grid { display: grid; gap: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
.card {
  background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius);
  padding: 1.75rem; box-shadow: var(--shadow);
}
.card h3 { margin-bottom: 0.4rem; }
.card p { color: var(--muted); margin: 0; }

/* ---------- Über uns ---------- */
.about-grid { display: grid; gap: 2.5rem; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); align-items: start; }
.about-facts { list-style: none; margin: 0; padding: 1.75rem; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius); }
.about-facts li { padding-block: 0.6rem; border-bottom: 1px solid var(--border); color: var(--muted); }
.about-facts li:last-child { border-bottom: none; }
.about-facts strong { display: block; color: var(--ink); font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.06em; }

/* ---------- Ablauf ---------- */
.steps { list-style: none; counter-reset: step; margin: 0; padding: 0; display: grid; gap: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
.steps li { counter-increment: step; padding-top: 3.25rem; position: relative; }
.steps li::before {
  content: counter(step); position: absolute; top: 0; left: 0;
  width: 2.5rem; height: 2.5rem; display: grid; place-items: center;
  background: var(--primary); color: var(--on-primary); border-radius: 50%; font-weight: 700;
}
.steps h3 { margin-bottom: 0.3rem; }
.steps p { color: var(--muted); margin: 0; }

/* ---------- Galerie ---------- */
.gallery { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
.gallery figure { margin: 0; }
.gallery .placeholder {
  aspect-ratio: 4 / 3; border-radius: var(--radius); border: 1px dashed var(--border);
  background: linear-gradient(135deg, var(--surface), ${lighten(theme.accent, 0.82)});
  display: grid; place-items: center; color: var(--muted); font-size: 0.9rem; text-align: center; padding: 1rem;
}
.gallery figcaption { margin-top: 0.6rem; color: var(--muted); font-size: 0.95rem; }

/* ---------- Kundenstimmen ---------- */
.quotes { display: grid; gap: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr)); }
.quote { background: var(--bg); border: 1px solid var(--border); border-left: 4px solid var(--primary); border-radius: var(--radius); padding: 1.75rem; }
.quote blockquote { margin: 0 0 1rem; font-size: 1.05rem; }
.quote cite { font-style: normal; font-weight: 600; }
.quote .role { color: var(--muted); font-size: 0.9rem; }

/* ---------- Preise ---------- */
.plans { display: grid; gap: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); align-items: start; }
.plan { background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius); padding: 1.75rem; }
.plan.is-featured { border-color: var(--primary); box-shadow: var(--shadow); }
.plan .price { font-family: var(--heading-font); font-size: 1.6rem; font-weight: 700; margin-bottom: 1rem; }
.plan ul { list-style: none; margin: 0 0 1.5rem; padding: 0; }
.plan li { padding-block: 0.4rem; color: var(--muted); display: flex; gap: 0.5rem; }
.plan li::before { content: "•"; color: var(--primary); }

/* ---------- Fragen ---------- */
.faq { display: grid; gap: 0.75rem; max-width: 48rem; }
.faq details { background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius); padding: 1.1rem 1.4rem; }
.faq summary { font-weight: 600; cursor: pointer; list-style: none; display: flex; justify-content: space-between; gap: 1rem; }
.faq summary::-webkit-details-marker { display: none; }
.faq summary::after { content: "+"; color: var(--primary); font-weight: 700; }
.faq details[open] summary::after { content: "–"; }
.faq details[open] summary { margin-bottom: 0.75rem; }
.faq p { color: var(--muted); margin: 0; }

/* ---------- Handlungsaufruf ---------- */
.cta-band { background: var(--primary); color: var(--on-primary); }
.cta-band h2, .cta-band p { color: var(--on-primary); }
.cta-band p { opacity: 0.9; max-width: 40rem; }
.cta-band .btn-primary { background: var(--on-primary); color: var(--primary-dark); }

/* ---------- Kontakt ---------- */
.contact-grid { display: grid; gap: 2.5rem; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); align-items: start; }
.contact-details { list-style: none; margin: 0; padding: 0; }
.contact-details li { padding-block: 0.55rem; border-bottom: 1px solid var(--border); }
.contact-details li:last-child { border-bottom: none; }
.contact-details .label { display: block; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.07em; color: var(--muted); }
.contact-details a { color: var(--ink); text-decoration: none; font-weight: 600; }
.contact-details a:hover { color: var(--primary); }

form { display: grid; gap: 1rem; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius); padding: 1.75rem; }
.field { display: grid; gap: 0.35rem; }
label { font-size: 0.9rem; font-weight: 600; }
input, textarea {
  font: inherit; padding: 0.75rem 0.9rem; border: 1px solid var(--border);
  border-radius: var(--radius-sm); background: var(--bg); color: var(--ink); width: 100%;
}
textarea { min-height: 8rem; resize: vertical; }
.field-error { color: #b91c1c; font-size: 0.85rem; min-height: 1.2em; }
.form-note { color: var(--muted); font-size: 0.85rem; margin: 0; }

/* ---------- Fußbereich ---------- */
.site-footer { background: ${darken(theme.ink, 0.15)}; color: ${lighten(theme.ink, 0.75)}; padding-block: 3rem 2rem; }
.site-footer a { color: ${lighten(theme.ink, 0.85)}; }
.footer-grid { display: grid; gap: 2rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); margin-bottom: 2rem; }
.site-footer h3 { color: #fff; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.08em; }
.site-footer ul { list-style: none; margin: 0; padding: 0; }
.site-footer li { padding-block: 0.25rem; }
.footer-bottom { border-top: 1px solid rgba(255,255,255,0.14); padding-top: 1.5rem; display: flex; flex-wrap: wrap; gap: 0.75rem 1.5rem; font-size: 0.9rem; }
.footer-bottom nav { margin-left: auto; display: flex; gap: 1.25rem; }

/* ---------- Rechtsseiten ---------- */
.legal { max-width: 46rem; }
.legal h2 { margin-top: 2.5rem; font-size: 1.35rem; }
.legal .notice {
  background: var(--surface); border-left: 4px solid var(--accent);
  border-radius: var(--radius-sm); padding: 1rem 1.25rem; color: var(--muted); font-size: 0.95rem;
}

/* ---------- Schmale Bildschirme ---------- */
@media (max-width: 860px) {
  .about-grid, .contact-grid { grid-template-columns: 1fr; }
}
@media (max-width: 720px) {
  .nav-toggle { display: block; }
  .nav {
    position: absolute; inset: 4.5rem 1.25rem auto; flex-direction: column; align-items: stretch;
    background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius);
    padding: 0.5rem; box-shadow: var(--shadow);
  }
  .nav[hidden] { display: none; }
  .nav a { padding: 0.75rem; }
  .footer-bottom nav { margin-left: 0; }
}

/* ---------- Dunkles Erscheinungsbild ---------- */
@media (prefers-color-scheme: dark) {
  :root {
    --bg: ${darken(theme.ink, 0.35)};
    --surface: ${darken(theme.ink, 0.2)};
    --ink: #f1f5f9;
    --muted: ${lighten(theme.muted, 0.45)};
    --border: rgba(255, 255, 255, 0.14);
    --primary: ${lighten(theme.primary, 0.28)};
    --primary-dark: ${lighten(theme.primary, 0.42)};
    --on-primary: ${darken(theme.ink, 0.45)};
  }
  .card, .plan, .quote, form, .about-facts, .faq details { background: var(--surface); }
  .site-footer { background: ${darken(theme.ink, 0.5)}; }
}

@media print {
  .site-header, .nav-toggle, form, .cta-band { display: none; }
  body { color: #000; background: #fff; }
}
`;
}
