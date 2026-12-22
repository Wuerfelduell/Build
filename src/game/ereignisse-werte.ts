// Dorfereignisse. Die Hausgrenze und das Ende des Laufs bleiben Sache von BALANCE.
export const EREIGNIS_WERTE = {
  /** Schalter für neue Vorfälle, Entscheidungen und Morgenfolgen. */
  an: true,
  /** Erster Tag, an dem das Dorf den Meister um eine Entscheidung bittet. */
  abTag: 2,
  /** Frühester und spätester Abstand ab der Entscheidung, in Tagen (einschließlich). */
  abstandTage: [2, 3],
  /** Kleinster Kontostand bei einer Ausgabe. Bestehende Krämerschulden bleiben bestehen. */
  kasseMin: 0,
  /** Kleinste und größte Änderung durch einen Münzeintrag. */
  muenzen: [-8, 8],
  /** Unter- und Obergrenze des persönlichen Vertrauens. */
  vertrauen: [-100, 100],
  /** Kleinste und größte Änderung bei einer Person. */
  einzeln: [-8, 10],
  /** Kleinste und größte Änderung pro anwesender Person bei „alle“. */
  alle: [-2, 3],
  /** Niedrigste Nebelstufe. */
  nebelMin: 0,
  /** Ab dieser Stufe darf eine Wahl den Nebel nicht mehr anheben. */
  nebelStopp: 7,
  /** Höchstens so viele Stufen pro Wahl, einschließlich ihrer Morgenfolge. */
  nebelSchritt: 1,
  /** Kleinste und größte Gabe an Saat oder Zutaten. */
  gabe: [1, 3],
  /** Früheste und späteste Morgenfolge in Tagen. */
  spaeter: [1, 4],
} as const;

export const ARTEN = ["fest", "streit", "fund", "tote", "fremde", "nebel", "vieh", "handel", "kinder", "werkstatt"] as const;
