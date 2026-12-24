/**
 * Method, sources and privacy texts (settings → Info). Numbers come from the
 * engine's constants so the text cannot drift from the calculation. Sources are
 * those listed in app/DEVELOPMENT_SPEC.md (appendix).
 */
import {
  BETA_CONSERVATIVE, DEFAULT_ABSORPTION_MINUTES, ETHANOL_DENSITY, LIMIT_ABSOLUTE, LIMIT_GENERAL,
  LIMIT_RELATIVE, R_SIMPLE_FEMALE, R_SIMPLE_MALE, RESORPTION_FACTOR,
} from '../engine';
import { fmtDec, fmtN1 } from '../lib/format';
import { CHANNEL } from '../platform/channel';
import { LEGAL } from './legal';

export interface InfoBlock {
  h?: string;
  p?: string;
  list?: string[];
}
export interface InfoSection {
  id: string;
  title: string;
  blocks: InfoBlock[];
}

const OPEN = 'wird vor dem App-Store-Start ergänzt';

export const INFO: InfoSection[] = [
  {
    id: 'method',
    title: 'So wird gerechnet',
    blocks: [
      { p: 'Promille-Pilot schätzt den Blutalkohol nach der Widmark-Formel, mit einem Verteilungsfaktor nach Seidl (2000) aus Gewicht, Größe und biologischem Geschlecht.' },
      {
        list: [
          `Alkoholmenge = Menge × Vol.-% × ${fmtN1(ETHANOL_DENSITY)} g/ml.`,
          `Der getrunkene Alkohol zählt zu ${fmtN1(RESORPTION_FACTOR * 100)} %, ohne Abzug.`,
          `Jeder Drink kommt gleichmäßig über ${DEFAULT_ABSORPTION_MINUTES} Minuten im Blut an.`,
          `Der Abbau ist mit ${fmtN1(BETA_CONSERVATIVE)} ‰ pro Stunde bewusst langsam angesetzt, damit die App 0,0 ‰ eher zu spät als zu früh anzeigt.`,
          `Der Verteilungsfaktor ist nach oben begrenzt (${fmtDec(R_SIMPLE_MALE)} bei Männern, ${fmtDec(R_SIMPLE_FEMALE)} bei Frauen). So liegt die Schätzung nie unter der klassischen Widmark-Rechnung.`,
          'Wasser verändert den Wert nicht. Die App merkt es sich nur für dich.',
        ],
      },
      { h: 'Die Drink-Liste', p: 'Menge und Stärke in der Liste sind typische Werte, bei Cocktails aus üblichen Rezepten berechnet, ohne Schmelzwasser. Jede Bar schenkt anders ein. Wenn du es genauer weißt, passe den Drink an.' },
      { h: 'Was die App nicht wissen kann', p: 'Mageninhalt, Tagesform, Medikamente, Krankheiten und vieles mehr verschieben den echten Wert deutlich. Das Ergebnis ist eine Schätzung, kein Messwert. Kein Medizinprodukt, keine medizinische oder rechtliche Entscheidungsgrundlage.' },
      {
        h: 'Grenzwerte in Deutschland',
        list: [
          'Probezeit und unter 21: 0,0 ‰.',
          `Ab ${fmtN1(LIMIT_RELATIVE)} ‰: strafbar, wenn Fahrfehler oder ein Unfall dazukommen.`,
          `Ab ${fmtN1(LIMIT_GENERAL)} ‰: Ordnungswidrigkeit.`,
          `Ab ${fmtN1(LIMIT_ABSOLUTE)} ‰: absolute Fahruntüchtigkeit, Straftat (§ 316 StGB).`,
        ],
      },
      {
        h: 'Quellen',
        list: [
          'Seidl et al. (2000): The calculation of blood ethanol concentrations in males and females. PubMed 11197633.',
          'Alcohol calculations and their uncertainty. PMC4361698.',
          'Grenzwerte: ADAC „Promillegrenze Auto“, Bußgeldkatalog.',
        ],
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Datenschutz',
    blocks: [
      { p: 'Dein Profil, deine Drinks und dein Wasser werden nur auf diesem Gerät gespeichert. Es gibt kein Konto, keine Auswertung und keine Übertragung dieser Daten durch die App.' },
      {
        h: 'Werbung',
        p: CHANNEL === 'native'
          ? 'Auf den Seiten „Verlauf“ und „Rückblick“ zeigt die App Werbung über Google AdMob. Dafür kann Google Gerätedaten verarbeiten. Wo es vorgeschrieben ist, fragt dich die App vorher in einem eigenen Dialog. Deine Drinks und Werte gibt die App nicht weiter. Im Profil kannst du die Werbung mit einem einmaligen Kauf entfernen; den Kauf wickelt Apple ab.'
          : 'Diese Web-Version zeigt nur einen Platzhalter, keine echte Werbung, und kontaktiert keinen Werbedienst. Die spätere iPhone-App nutzt Google AdMob und fragt dich dafür nach deiner Einwilligung, wo es vorgeschrieben ist.',
      },
      { h: 'Verantwortlich', p: `${LEGAL.operatorName ?? `Name: ${OPEN}`}\n${LEGAL.address ?? `Anschrift: ${OPEN}`}\n${LEGAL.email ?? `E-Mail: ${OPEN}`}` },
    ],
  },
];
