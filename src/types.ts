/**
 * Domänenmodell von Sitesmith.
 *
 * Der Datenfluss ist bewusst linear:
 *   Customer -> Project(Brief) -> Agent-Run -> SiteModel -> gerenderte Dateien (Build)
 * Jeder Build ist unveränderlich und versioniert, damit das Dashboard jederzeit
 * auf eine ältere Version zurückrollen kann.
 */

export type Id = string;
export type IsoDate = string;

export interface Customer {
  id: Id;
  name: string;
  contactName?: string;
  email?: string;
  phone?: string;
  notes?: string;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/** Tonalität der Texte – steuert Prompt und Offline-Bausteine. */
export type Tone = 'sachlich' | 'freundlich' | 'hochwertig' | 'verspielt' | 'technisch';

export type SectionKind =
  | 'hero'
  | 'trust'
  | 'services'
  | 'about'
  | 'process'
  | 'gallery'
  | 'testimonials'
  | 'pricing'
  | 'faq'
  | 'cta'
  | 'contact';

export interface BusinessInfo {
  legalName?: string;
  street?: string;
  zip?: string;
  city?: string;
  country?: string;
  email?: string;
  phone?: string;
  vatId?: string;
  managingDirector?: string;
  openingHours?: string;
}

/** Das Briefing, das der Kunde bzw. die Agentur ausfüllt. */
export interface Brief {
  companyName: string;
  industry: string;
  /** Ein bis zwei Sätze: Was macht das Unternehmen? */
  description: string;
  audience: string;
  /** Alleinstellungsmerkmale, je ein kurzer Satz. */
  usps: string[];
  services: string[];
  tone: Tone;
  language: 'de' | 'en';
  /** Primärfarbe als Hex, z. B. #2563eb. Leer = Agent wählt passend zur Branche. */
  primaryColor?: string;
  themeId?: string;
  sections: SectionKind[];
  callToAction?: string;
  domain?: string;
  business: BusinessInfo;
  /** Freitext, der 1:1 in den Prompt wandert. */
  extraNotes?: string;
}

export type ProjectStatus = 'entwurf' | 'generiert' | 'veroeffentlicht';

export interface Project {
  id: Id;
  customerId: Id;
  name: string;
  slug: string;
  status: ProjectStatus;
  brief: Brief;
  /** Build-Id der aktuell aktiven Version. */
  currentBuildId?: Id;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

/* ------------------------------------------------------------------ */
/* Was der Agent produziert                                            */
/* ------------------------------------------------------------------ */

export interface Theme {
  id: string;
  name: string;
  primary: string;
  accent: string;
  surface: string;
  ink: string;
  muted: string;
  headingFont: string;
  bodyFont: string;
  radius: string;
  /** Layout-Charakter, steuert Abstände und Hero-Variante. */
  vibe: 'clean' | 'bold' | 'editorial' | 'soft';
}

export interface NavItem {
  label: string;
  href: string;
}

/** Inhalt einer Sektion – bewusst locker typisiert, jeder Block liest, was er braucht. */
export interface Section {
  id: string;
  kind: SectionKind;
  heading?: string;
  subheading?: string;
  body?: string;
  items?: SectionItem[];
  cta?: { label: string; href: string };
}

export interface SectionItem {
  title: string;
  text?: string;
  icon?: string;
  meta?: string;
  price?: string;
  features?: string[];
  highlight?: boolean;
}

export interface SeoMeta {
  title: string;
  description: string;
  keywords: string[];
  ogTitle: string;
  ogDescription: string;
}

export interface Page {
  path: string;
  title: string;
  sections: Section[];
  seo: SeoMeta;
  /** Statische Rechtsseiten werden als fertiges HTML-Fragment eingebettet. */
  rawHtml?: string;
}

/** Das vollständige, renderbare Modell einer Website. */
export interface SiteModel {
  brand: string;
  tagline: string;
  language: 'de' | 'en';
  theme: Theme;
  nav: NavItem[];
  pages: Page[];
  business: BusinessInfo;
  /** Wunschdomain aus dem Briefing – für sitemap.xml und robots.txt. */
  domain?: string;
  /** Kommt der Text vom Modell oder aus den Offline-Bausteinen? */
  contentSource: 'llm' | 'offline';
}

export interface QualityIssue {
  level: 'info' | 'warn' | 'error';
  code: string;
  message: string;
}

export interface QualityReport {
  score: number;
  issues: QualityIssue[];
  stats: {
    pages: number;
    sections: number;
    words: number;
    bytes: number;
  };
}

export interface BuildFile {
  path: string;
  bytes: number;
}

export interface Build {
  id: Id;
  projectId: Id;
  version: number;
  createdAt: IsoDate;
  contentSource: 'llm' | 'offline';
  model?: string;
  themeId: string;
  files: BuildFile[];
  quality: QualityReport;
  /** Verzeichnis relativ zum Sites-Verzeichnis. */
  dir: string;
}

export type RunStatus = 'wartend' | 'laeuft' | 'fertig' | 'fehler';

export interface RunLogEntry {
  at: IsoDate;
  step: string;
  message: string;
  level: 'info' | 'warn' | 'error';
}

export interface AgentRun {
  id: Id;
  projectId: Id;
  status: RunStatus;
  startedAt: IsoDate;
  finishedAt?: IsoDate;
  buildId?: Id;
  error?: string;
  log: RunLogEntry[];
}

export interface Database {
  customers: Customer[];
  projects: Project[];
  builds: Build[];
  runs: AgentRun[];
}
