import { parseBrief } from './agent/brief.js';
import type { Store } from './store/db.js';
import type { Customer, Project } from './types.js';
import { newId, nowIso, uniqueSlug } from './util/id.js';

/**
 * Beispieldaten, damit das Dashboard nicht leer startet und man den Agenten
 * sofort ausprobieren kann.
 */

interface SeedEntry {
  customer: Omit<Customer, 'id' | 'createdAt' | 'updatedAt'>;
  brief: Record<string, unknown>;
}

const SEEDS: SeedEntry[] = [
  {
    customer: {
      name: 'Elektro Vogt GmbH',
      contactName: 'Andrea Vogt',
      email: 'vogt@elektro-vogt.example',
      phone: '0561 123456',
      notes: 'Meisterbetrieb, will vor allem Anfragen für Ladestationen.',
    },
    brief: {
      companyName: 'Elektro Vogt',
      industry: 'Elektrotechnik',
      description:
        'Wir installieren, prüfen und warten Elektroanlagen für Wohnhäuser, Hausverwaltungen und Gewerbe im Raum Kassel.',
      audience: 'Hausbesitzer, Hausverwaltungen und kleine Gewerbebetriebe',
      usps: ['Meisterbetrieb mit eigener Werkstatt', 'Notdienst rund um die Uhr', 'Festpreise vor Auftragsbeginn'],
      services: ['Elektroinstallation', 'Ladestationen für E-Autos', 'Smart-Home-Technik', 'Prüfung nach DGUV V3'],
      tone: 'sachlich',
      language: 'de',
      primaryColor: '#1d6fa5',
      sections: ['hero', 'trust', 'services', 'about', 'process', 'faq', 'cta', 'contact'],
      callToAction: 'Termin anfragen',
      domain: 'elektro-vogt.example',
      business: {
        legalName: 'Elektro Vogt GmbH',
        street: 'Bahnhofstraße 12',
        zip: '34117',
        city: 'Kassel',
        email: 'info@elektro-vogt.example',
        phone: '0561 123456',
        managingDirector: 'Andrea Vogt',
        openingHours: 'Mo–Fr 7:30–17 Uhr',
      },
    },
  },
  {
    customer: {
      name: 'Praxis am Stadtgarten',
      contactName: 'Dr. Nils Brehm',
      email: 'kontakt@praxis-stadtgarten.example',
      phone: '0221 998877',
      notes: 'Neue Praxis, braucht vor allem Sprechzeiten und Anfahrt.',
    },
    brief: {
      companyName: 'Praxis am Stadtgarten',
      industry: 'Physiotherapie',
      description:
        'In der Praxis am Stadtgarten behandeln wir Beschwerden am Bewegungsapparat – von der Erstbefundung bis zur begleitenden Trainingstherapie.',
      audience: 'Patientinnen und Patienten mit Rezept sowie Selbstzahler',
      usps: ['Termine auch am frühen Abend', 'Behandlung immer bei derselben Therapeutin', 'Barrierefreie Räume'],
      services: ['Krankengymnastik', 'Manuelle Therapie', 'Lymphdrainage', 'Trainingstherapie'],
      tone: 'freundlich',
      language: 'de',
      sections: ['hero', 'services', 'about', 'testimonials', 'faq', 'contact'],
      callToAction: 'Termin vereinbaren',
      business: {
        legalName: 'Praxis am Stadtgarten – Nils Brehm',
        street: 'Gartenstraße 4',
        zip: '50678',
        city: 'Köln',
        email: 'kontakt@praxis-stadtgarten.example',
        phone: '0221 998877',
        managingDirector: 'Nils Brehm',
        openingHours: 'Mo–Do 8–19 Uhr, Fr 8–14 Uhr',
      },
    },
  },
];

export interface SeedResult {
  customers: Customer[];
  projects: Project[];
}

/** Legt die Beispieldaten an. Bereits vorhandene Kunden werden übersprungen. */
export function seed(store: Store): SeedResult {
  const result: SeedResult = { customers: [], projects: [] };

  for (const entry of SEEDS) {
    if (store.listCustomers().some((existing) => existing.name === entry.customer.name)) continue;

    const customer = store.addCustomer({
      id: newId('cust'),
      ...entry.customer,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
    result.customers.push(customer);

    const parsed = parseBrief(entry.brief);
    if (!parsed.ok) throw new Error(`Beispieldaten fehlerhaft: ${JSON.stringify(parsed.errors)}`);

    const project = store.addProject({
      id: newId('proj'),
      customerId: customer.id,
      name: parsed.brief.companyName,
      slug: uniqueSlug(parsed.brief.companyName, store.takenSlugs()),
      status: 'entwurf',
      brief: parsed.brief,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
    result.projects.push(project);
  }

  return result;
}
