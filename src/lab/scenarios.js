/* Guided scenarios. Every number in an explanation is taken from the model run for that scenario. */
const vc = (peep, vt = 6) => ({ mode: 'vc', peep, vt, rr: 20 });
const aprv = (term = .75) => ({ mode: 'aprv', phigh: 28, plow: 0, thigh: 5, term });
const pct = x => `${Math.round(100 * x)}%`, f1 = x => x.toFixed(1), f2 = x => x.toFixed(2);

export const SCENARIOS = [
  {
    id: 'recruitability', name: 'Recruitability', patients: ['high', 'low'], from: vc(5), to: vc(15), action: 'Raise PEEP to 15',
    setup: 'Both patients have ARDS, and at PEEP 5 cmH2O a similar share of each lung is open. Each receives 6 mL/kg.',
    question: 'PEEP rises from 5 to 15 cmH2O. In which patient does driving pressure rise?', choices: ['Patient A', 'Patient B', 'Both'], answer: 1,
    explain: ([a, b]) => [
      `Recruitability is the share of airless lung that airway pressure can open. In patient A, the fraction of lung open at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. The lung held more gas, and more units received the same tidal volume. Driving pressure therefore changed little, from ${f1(a.before.dp)} to ${f1(a.after.dp)} cmH2O.`,
      `In patient B, little of the airless lung could open. The fraction open at end expiration rose only from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}. The added pressure stretched units that were already open. Driving pressure rose from ${f1(b.before.dp)} to ${f1(b.after.dp)} cmH2O. At end inspiration, ${pct(b.after.over)} of the open lung exceeded the model’s strain limit, a strain of about 1.5.`,
      'At PEEP 5, similar fractions of the two lungs were open. Raising PEEP opened more lung in patient A and raised driving pressure in patient B.'
    ]
  },
  {
    id: 'overdistension', name: 'Too much PEEP', patients: ['low', 'high'], from: vc(8), to: vc(20), action: 'Raise PEEP to 20',
    setup: 'Patient A has low recruitability and patient B has high recruitability. Both are ventilated at PEEP 8 cmH2O.',
    question: 'PEEP rises from 8 to 20 cmH2O. What happens to patient A?', choices: ['The dorsal lung opens', 'The open lung overdistends', 'Little changes'], answer: 1,
    explain: ([a, b]) => [
      `In patient A, plateau pressure rose from ${f1(a.before.pplat)} to ${f1(a.after.pplat)} cmH2O. The fraction of lung open at end expiration rose only from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. These pressures could not open the consolidated dorsal lung. The added pressure stretched units that were already open, and ${pct(a.after.over)} of the open lung exceeded the strain limit.`,
      `In patient B, the fraction of lung open at end expiration rose from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}. Of the open lung, ${pct(b.after.over)} exceeded the strain limit. Units next to airless tissue reach the limit first because stress concentrates there.`,
      'High PEEP also raises right ventricular afterload and lowers venous return. Neither effect is modeled here.'
    ]
  },
  {
    id: 'baby', name: 'The baby lung', patients: ['healthy', 'low'], from: vc(5), to: vc(5, 10), action: 'Raise tidal volume to 10 mL/kg',
    setup: 'Both patients have a predicted body weight of 70 kg, so 6 mL/kg is 420 mL in each. Patient A has a healthy lung that is open throughout. Patient B has ARDS with a small open region, the baby lung.',
    question: 'At the same tidal volume, how does tidal strain in patient B compare with that in patient A?', choices: ['The same', 'About one and a half times', 'More than twice'], answer: 2,
    explain: ([a, b]) => [
      `Tidal strain is tidal volume divided by the resting volume of the open lung. At 6 mL/kg, it was ${f2(a.before.dynamic)} in the healthy lung and ${f2(b.before.dynamic)} in the baby lung. At 10 mL/kg, it rose to ${f2(a.after.dynamic)} in the healthy lung and ${f2(b.after.dynamic)} in the baby lung.`,
      `Each open unit in patient B has the same elasticity as a healthy unit. At 6 mL/kg, compliance was ${Math.round(b.before.crs)} mL/cmH2O in patient B and ${Math.round(a.before.crs)} mL/cmH2O in patient A because fewer units were open in patient B. Predicted body weight describes the size of the healthy lung and gives no information about the size of the baby lung.`,
      `Driving pressure is tidal volume divided by compliance. At 6 mL/kg, the same tidal volume required ${f1(b.before.dp)} cmH2O in patient B and ${f1(a.before.dp)} cmH2O in patient A. At 10 mL/kg, driving pressure was ${f1(b.after.dp)} cmH2O in patient B and ${f1(a.after.dp)} cmH2O in patient A.`
    ]
  },
  {
    id: 'aprv', name: 'APRV: who benefits', patients: ['high', 'low'], from: vc(10), to: aprv(), action: 'Change to APRV 28/0',
    setup: 'Both patients receive 6 mL/kg with PEEP 10 cmH2O. Airway pressure release ventilation (APRV) holds airway pressure at 28 cmH2O (P high) for 5 seconds, then releases it to 0 (P low) until expiratory flow falls to 75% of its peak.',
    question: 'In which patient does sustained pressure at P high open more lung?', choices: ['Patient A', 'Patient B', 'Neither'], answer: 0,
    explain: ([a, b]) => [
      `In patient A, sustained pressure recruited units that open slowly or need high pressures. The release ended before most of them could close. The fraction of lung open at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. Despite a release volume of ${f1(a.after.vtkg)} mL/kg, tidal strain changed little, from ${f2(a.before.dynamic)} on volume control to ${f2(a.after.dynamic)} on APRV.`,
      `In patient B, the fraction open at end expiration rose only from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}, and most of the airless lung stayed closed. During volume control, the baby lung briefly reached ${pct(b.before.fill)} of its capacity at end inspiration. On APRV, P high held it near ${pct(b.after.fill)} of capacity for most of each cycle. Of the open lung, ${pct(b.after.over)} exceeded the strain limit.`,
      `P low was 0 cmH2O, but each release ended before the lungs emptied. Alveolar pressure at the end of the release was still ${f1(a.after.pee)} cmH2O in patient A and ${f1(b.after.pee)} cmH2O in patient B. This auto-PEEP keeps recruited units open, and the set P low does not show it. At about ${Math.round(b.after.rr)} releases a minute, minute ventilation fell from ${f1(a.before.minute)} L/min to ${f1(a.after.minute)} L/min in patient A and to ${f1(b.after.minute)} L/min in patient B. The release volume in patient B was only ${f1(b.after.vtkg)} mL/kg.`
    ]
  },
  {
    id: 'release', name: 'APRV: release time', patients: ['high', 'low'], from: aprv(.75), to: aprv(.25), action: 'Lengthen the release',
    setup: 'Both patients are on APRV 28/0 cmH2O. The release ends when expiratory flow falls to 75% of its peak, which takes about a third of a second.',
    question: 'The release is extended until flow falls to 25% of its peak. What happens to tidal strain?', choices: ['It falls', 'It is unchanged', 'It more than doubles'], answer: 2,
    explain: ([a, b]) => [
      `Holding pressure adds static strain. Cyclic work is done on the lung during each release and reinflation. Lengthening the release raised tidal strain from ${f2(a.before.dynamic)} to ${f2(a.after.dynamic)} in patient A. In patient B, tidal strain rose from ${f2(b.before.dynamic)} to ${f2(b.after.dynamic)}, and the alveolar pressure swing rose from ${f1(b.before.dp)} to ${f1(b.after.dp)} cmH2O.`,
      `P low is 0 cmH2O with both release times, so auto-PEEP keeps the recruited units open. With the longer release, alveolar pressure at the end of the release fell from ${f1(a.before.pee)} to ${f1(a.after.pee)} cmH2O in patient A. That loss of auto-PEEP raised the fraction of lung that closed and reopened with each release from ${pct(a.before.cyclic)} to ${pct(a.after.cyclic)}.`,
      `Mechanical power, the work done per minute, rose from ${f1(a.before.power)} to ${f1(a.after.power)} J/min in patient A and from ${f1(b.before.power)} to ${f1(b.after.power)} J/min in patient B. Spontaneous breaths at P high, absent here, would add to it. In an experiment at one large total strain, all pigs ventilated with entirely tidal strain developed pulmonary edema, and none ventilated with mainly static strain did (Protti 2013).`
    ]
  },
  {
    id: 'aprv-wall', name: 'APRV: chest wall', patients: ['high', 'wall'], from: vc(10), to: aprv(), action: 'Change to APRV 28/0',
    setup: 'The lungs are identical. Patient B has a stiff chest wall and high pleural pressure. Both change from 6 mL/kg with PEEP 10 cmH2O to APRV with P high 28 cmH2O and P low 0 cmH2O.',
    question: 'P high is the same in both patients. At end inspiration, how does transpulmonary pressure in patient B compare with that in patient A?', choices: ['Higher', 'About the same', 'More than a third lower'], answer: 2,
    explain: ([a, b]) => [
      `At end inspiration, transpulmonary pressure is the 28 cmH2O in the airway minus pleural pressure. In patient A, pleural pressure was ${f1(a.after.ppl)} cmH2O, leaving ${f1(a.after.pl)} cmH2O across the lung. In patient B, pleural pressure was ${f1(b.after.ppl)} cmH2O, leaving only ${f1(b.after.pl)} cmH2O across the lung.`,
      `The lower transpulmonary pressure opened less lung. The fraction open at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)} in patient A and from ${pct(b.before.openEE)} to ${pct(b.after.openEE)} in patient B.`,
      'The same P high can produce high lung stress in one patient and too little pressure to recruit in another. Kenny (2018) argues that lung stress at a given P high is higher in pulmonary than in extrapulmonary ARDS, because the lung accounts for more of the elastance of the respiratory system.'
    ]
  },
  {
    id: 'wall', name: 'Stiff chest wall', patients: ['high', 'wall'], from: vc(8), to: vc(18), action: 'Raise PEEP to 18',
    setup: 'The lungs are identical. Patient B has a stiff chest wall and high pleural pressure, as in severe obesity or abdominal hypertension.',
    question: 'At PEEP 18 cmH2O, which patient has the higher transpulmonary pressure at end inspiration?', choices: ['Patient A', 'Patient B', 'Equal'], answer: 0,
    explain: ([a, b]) => [
      `Plateau pressure was ${f1(a.after.pplat)} cmH2O in patient A and ${f1(b.after.pplat)} cmH2O in patient B. At end inspiration, transpulmonary pressure is plateau pressure minus pleural pressure. It was ${f1(a.after.pl)} cmH2O in patient A and ${f1(b.after.pl)} cmH2O in patient B.`,
      `In patient B, more of the added airway pressure went toward expanding the chest wall. At the same PEEP, less lung was open at end expiration in patient B (${pct(b.after.openEE)}) than in patient A (${pct(a.after.openEE)}).`,
      'A plateau pressure near 30 cmH2O carries less lung stress in patient B. Esophageal manometry estimates pleural pressure, which allows transpulmonary pressure to be calculated at the bedside.'
    ]
  },
  {
    id: 'eit', name: 'EIT and PEEP', patients: ['high', 'low'], from: vc(10), to: vc(10), action: 'Run the PEEP trials', panel: 'eit', titrate: true,
    setup: 'Electrical impedance tomography (EIT) measures regional changes in impedance as gas enters the lung. As PEEP falls, the compliance of each pixel is compared with its highest compliance during the trial.',
    question: 'More than half of the lung in patient B is airless at PEEP 6 cmH2O. How much collapse will EIT report there?', choices: ['Almost none', 'About a quarter', 'More than half'], answer: 0,
    explain: (_, [a, b]) => [
      `At PEEP 6, EIT reported ${pct(a.collapse[0])} collapse in patient A and ${pct(b.collapse[0])} in patient B. Yet ${pct(b.never)} of the lung in patient B was airless even at the start of the trial. EIT counts collapse when compliance falls. Consolidated lung that never receives gas shows no such fall.`,
      `The collapse and overdistension curves crossed at PEEP ${f1(a.crossing)} cmH2O in patient A and ${f1(b.crossing)} cmH2O in patient B. In patient B this is almost the lowest PEEP tested, because EIT found almost no collapse to offset. EIT estimates recruitability from the difference in collapse between PEEP 6 and 24 cmH2O, which was ${pct(a.delta)} in patient A and ${pct(b.delta)} in patient B.`,
      'EIT overdistension means that a pixel has lower compliance at higher PEEP. This functional signal appears before the strain limit is reached (dashed line “past limit”). It does not measure injury.'
    ]
  }
];
