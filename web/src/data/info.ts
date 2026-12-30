/**
 * Method, sources and privacy texts (settings → Info). Numbers come from the
 * engine's constants so the text cannot drift from the calculation. Sources are
 * those listed in app/DEVELOPMENT_SPEC.md (appendix).
 */
import {
  BETA_CONSERVATIVE, DEFAULT_ABSORPTION_MINUTES, ETHANOL_DENSITY, LIMIT_ABSOLUTE, LIMIT_GENERAL,
  LIMIT_RELATIVE, R_SIMPLE_FEMALE, R_SIMPLE_MALE, RESORPTION_FACTOR,
} from '../engine';
import { tr } from '../lib/lang';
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

const OPEN = tr('wird vor dem App-Store-Start ergänzt', 'to be added before the App Store launch');

export const INFO: InfoSection[] = [
  {
    id: 'method',
    title: tr('So wird gerechnet', 'How it is calculated'),
    blocks: [
      { p: tr('Promille-Pilot schätzt den Blutalkohol nach der Widmark-Formel, mit einem Verteilungsfaktor nach Seidl (2000) aus Gewicht, Größe und biologischem Geschlecht.', 'Promille-Pilot estimates blood alcohol with the Widmark formula, using a distribution factor after Seidl (2000) based on weight, height and biological sex. ‰ (per mille) is the unit used in Germany: 0.5 ‰ is roughly a BAC of 0.05%.') },
      {
        list: [
          tr(`Alkoholmenge = Menge × Vol.-% × ${fmtN1(ETHANOL_DENSITY)} g/ml.`, `Amount of alcohol = volume × ABV × ${fmtN1(ETHANOL_DENSITY)} g/ml.`),
          tr(`Der getrunkene Alkohol zählt zu ${fmtN1(RESORPTION_FACTOR * 100)} %, ohne Abzug.`, `The alcohol you drink counts at ${fmtN1(RESORPTION_FACTOR * 100)}%, with no deduction.`),
          tr(`Jeder Drink kommt gleichmäßig über ${DEFAULT_ABSORPTION_MINUTES} Minuten im Blut an.`, `Each drink enters the blood evenly over ${DEFAULT_ABSORPTION_MINUTES} minutes.`),
          tr(`Der Abbau ist mit ${fmtN1(BETA_CONSERVATIVE)} ‰ pro Stunde bewusst langsam angesetzt, damit die App 0,0 ‰ eher zu spät als zu früh anzeigt.`, `Breakdown is deliberately set slow at ${fmtN1(BETA_CONSERVATIVE)} ‰ per hour, so the app shows 0.0 ‰ too late rather than too early.`),
          tr(`Der Verteilungsfaktor ist nach oben begrenzt (${fmtDec(R_SIMPLE_MALE)} bei Männern, ${fmtDec(R_SIMPLE_FEMALE)} bei Frauen). So liegt die Schätzung nie unter der klassischen Widmark-Rechnung.`, `The distribution factor is capped (${fmtDec(R_SIMPLE_MALE)} for men, ${fmtDec(R_SIMPLE_FEMALE)} for women), so the estimate is never below the classic Widmark calculation.`),
          tr('Wasser verändert den Wert nicht. Die App merkt es sich nur für dich.', 'Water does not change the value. The app only keeps track of it for you.'),
        ],
      },
      { h: tr('Die Drink-Liste', 'The drinks list'), p: tr('Menge und Stärke in der Liste sind typische Werte, bei Cocktails aus üblichen Rezepten berechnet, ohne Schmelzwasser. Jede Bar schenkt anders ein. Wenn du es genauer weißt, passe den Drink an.', 'Amounts and strengths in the list are typical values; cocktails are calculated from common recipes, without melted ice. Every bar pours differently. If you know better, adjust the drink.') },
      { h: tr('Was die App nicht wissen kann', 'What the app cannot know'), p: tr('Mageninhalt, Tagesform, Medikamente, Krankheiten und vieles mehr verschieben den echten Wert deutlich. Das Ergebnis ist eine Schätzung, kein Messwert. Kein Medizinprodukt, keine medizinische oder rechtliche Entscheidungsgrundlage.', 'Stomach contents, how you feel that day, medication, illness and much more shift the real value considerably. The result is an estimate, not a measurement. Not a medical device and not a basis for medical or legal decisions.') },
      {
        h: tr('Grenzwerte in Deutschland', 'Legal limits in Germany'),
        list: [
          tr('Probezeit und unter 21: 0,0 ‰.', 'New drivers on probation and under 21: 0.0 ‰.'),
          tr(`Ab ${fmtN1(LIMIT_RELATIVE)} ‰: strafbar, wenn Fahrfehler oder ein Unfall dazukommen.`, `From ${fmtN1(LIMIT_RELATIVE)} ‰: a criminal offence if combined with driving errors or an accident.`),
          tr(`Ab ${fmtN1(LIMIT_GENERAL)} ‰: Ordnungswidrigkeit.`, `From ${fmtN1(LIMIT_GENERAL)} ‰: an administrative offence.`),
          tr(`Ab ${fmtN1(LIMIT_ABSOLUTE)} ‰: absolute Fahruntüchtigkeit, Straftat (§ 316 StGB).`, `From ${fmtN1(LIMIT_ABSOLUTE)} ‰: legally unfit to drive in every case, a criminal offence (Section 316 of the German Criminal Code).`),
          ...tr([], ['Other countries have different limits.']),
        ],
      },
      {
        h: tr('Quellen', 'Sources'),
        list: [
          'Seidl et al. (2000): The calculation of blood ethanol concentrations in males and females. PubMed 11197633.',
          'Alcohol calculations and their uncertainty. PMC4361698.',
          tr('Grenzwerte: ADAC „Promillegrenze Auto“, Bußgeldkatalog.', 'Limits: ADAC “Promillegrenze Auto”, Bußgeldkatalog (both in German).'),
        ],
      },
    ],
  },
  {
    id: 'privacy',
    title: tr('Datenschutz', 'Privacy'),
    blocks: [
      { p: tr('Dein Profil, deine Drinks und dein Wasser werden nur auf diesem Gerät gespeichert. Es gibt kein Konto, keine Auswertung und keine Übertragung dieser Daten durch die App.', 'Your profile, drinks and water are stored on this device only. There is no account, and the app neither analyses nor transmits this data.') },
      {
        h: tr('Werbung', 'Advertising'),
        p: CHANNEL === 'native'
          ? tr('Auf den Seiten „Verlauf“ und „Rückblick“ zeigt die App Werbung über Google AdMob. Dafür kann Google Gerätedaten verarbeiten. Wo es vorgeschrieben ist, fragt dich die App vorher in einem eigenen Dialog. Deine Drinks und Werte gibt die App nicht weiter. Im Profil kannst du die Werbung mit einem einmaligen Kauf entfernen; den Kauf wickelt Apple ab.', 'On the “Chart” and “Recap” pages the app shows ads through Google AdMob. Google may process device data for this. Where required, the app asks you first in a separate dialog. The app does not pass on your drinks or values. In your profile you can remove the ads with a one-time purchase, which is handled by Apple.')
          : tr('Diese Web-Version zeigt nur einen Platzhalter, keine echte Werbung, und kontaktiert keinen Werbedienst. Die spätere iPhone-App nutzt Google AdMob und fragt dich dafür nach deiner Einwilligung, wo es vorgeschrieben ist.', 'This web version shows only a placeholder, no real ads, and contacts no ad service. The later iPhone app uses Google AdMob and asks for your consent where required.'),
      },
      { h: tr('Verantwortlich', 'Responsible'), p: `${LEGAL.operatorName ?? `Name: ${OPEN}`}\n${LEGAL.address ?? tr(`Anschrift: ${OPEN}`, `Address: ${OPEN}`)}\n${LEGAL.email ?? tr(`E-Mail: ${OPEN}`, `Email: ${OPEN}`)}` },
    ],
  },
];
