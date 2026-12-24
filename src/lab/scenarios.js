/*
 * Guided lessons. Every number in an explanation is taken from the model run for that lesson.
 * aim, setup, question, watch and short are written for a medical student or resident. explain holds the detail for fellows and attendings.
 */
const vc = (peep, vt = 6) => ({ mode: 'vc', peep, vt, rr: 20 });
const aprv = (term = .75) => ({ mode: 'aprv', phigh: 28, plow: 0, thigh: 5, term });
const pct = x => `${Math.round(100 * x)}%`, f1 = x => x.toFixed(1), f2 = x => x.toFixed(2);

export const SCENARIOS = [
  {
    id: 'recruitability', name: 'Recruitability', patients: ['high', 'low'], from: vc(5), to: vc(15), action: 'Raise PEEP to 15',
    aim: 'Collapsed lung that pressure can reopen is called recruitable. Some patients have a lot of it and some have almost none.',
    setup: 'Both patients have ARDS and have about the same amount of open lung. PEEP is low, at 5 cmH2O.',
    question: 'PEEP goes up from 5 to 15. In which patient does driving pressure rise?', choices: ['Patient A', 'Patient B', 'Both'], answer: 1,
    watch: 'Watch the dark red areas at the back of each lung, which is the bottom of the picture. Then compare driving pressure.',
    short: ([a, b]) => [
      `Driving pressure rose in patient B, from ${f1(b.before.dp)} to ${f1(b.after.dp)} cmH2O. In patient A it hardly moved, from ${f1(a.before.dp)} to ${f1(a.after.dp)}.`,
      `PEEP opened new lung in patient A: open lung went from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. Each breath now spreads over more lung. Patient B had little to open, so the extra pressure stretched lung that was already open.`,
      'The two patients looked alike at PEEP 5. Raising PEEP and watching driving pressure is one way to tell them apart.'
    ],
    explain: ([a, b]) => [
      `Recruitability is the share of airless lung that airway pressure can open. In patient A, the fraction of lung open at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. The lung held more gas, and more units received the same tidal volume. Driving pressure therefore changed little, from ${f1(a.before.dp)} to ${f1(a.after.dp)} cmH2O.`,
      `In patient B, little of the airless lung could open. The fraction open at end expiration rose only from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}. The added pressure stretched units that were already open. Driving pressure rose from ${f1(b.before.dp)} to ${f1(b.after.dp)} cmH2O. At end inspiration, ${pct(b.after.over)} of the open lung exceeded the model’s strain limit, a strain of about 1.5.`,
      'At PEEP 5, similar fractions of the two lungs were open. Raising PEEP opened more lung in patient A and raised driving pressure in patient B.'
    ]
  },
  {
    id: 'overdistension', name: 'Too much PEEP', patients: ['low', 'high'], from: vc(8), to: vc(20), action: 'Raise PEEP to 20',
    aim: 'More PEEP is not always better. When there is little left to open, extra pressure overstretches the lung that is working.',
    setup: 'Patient A has little lung that can open. Patient B has a lot. Both start at PEEP 8 cmH2O.',
    question: 'PEEP goes up to 20. What happens to patient A?', choices: ['The dorsal lung opens', 'The open lung overdistends', 'Little changes'], answer: 1,
    watch: 'Watch the open lung at the top of the picture. It turns from blue to yellow, orange and red as it is stretched further.',
    short: ([a, b]) => [
      `Patient A’s open lung was overstretched: ${pct(a.after.over)} of it went past the model’s safe limit, compared with ${pct(b.after.over)} in patient B.`,
      `The lung at the back of patient A is filled with fluid and cells, and pressure did not open it. Open lung only went from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. In patient B, the same PEEP raised open lung from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}.`,
      'Oxygen level alone may not reveal this harm. A rising driving pressure after a PEEP increase is a warning sign.'
    ],
    explain: ([a, b]) => [
      `In patient A, plateau pressure rose from ${f1(a.before.pplat)} to ${f1(a.after.pplat)} cmH2O. The fraction of lung open at end expiration rose only from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. These pressures could not open the consolidated dorsal lung. The added pressure stretched units that were already open, and ${pct(a.after.over)} of the open lung exceeded the strain limit.`,
      `In patient B, the fraction of lung open at end expiration rose from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}. Of the open lung, ${pct(b.after.over)} exceeded the strain limit. Units next to airless tissue reach the limit first because stress concentrates there.`,
      'High PEEP also raises right ventricular afterload and lowers venous return. Neither effect is modeled here.'
    ]
  },
  {
    id: 'baby', name: 'The baby lung', patients: ['healthy', 'low'], from: vc(5), to: vc(5, 10), action: 'Raise tidal volume to 10 mL/kg',
    aim: 'In ARDS, the part of the lung that still takes in air can be as small as a child’s. It is called the baby lung.',
    setup: 'Both patients are the same size and get the same breath. Patient A’s lung is healthy. In patient B, less than half of the lung is open.',
    question: 'With the same breath, how much more is patient B’s open lung stretched?', choices: ['The same', 'About one and a half times', 'More than twice'], answer: 2,
    watch: 'Compare how much the color of the open lung changes with each breath. Then compare driving pressure.',
    short: ([a, b]) => [
      `More than twice as much. At 10 mL/kg, driving pressure reached ${f1(b.after.dp)} cmH2O in patient B and ${f1(a.after.dp)} in patient A.`,
      'The breath is sized from the patient’s height, which predicts how big a healthy lung would be. In ARDS, that whole breath goes into the small part that is still open.',
      'Driving pressure helps here because it reflects the size of the breath compared with the size of the open lung.'
    ],
    explain: ([a, b]) => [
      `Tidal strain is tidal volume divided by the resting volume of the open lung. At 6 mL/kg, it was ${f2(a.before.dynamic)} in the healthy lung and ${f2(b.before.dynamic)} in the baby lung. At 10 mL/kg, it rose to ${f2(a.after.dynamic)} in the healthy lung and ${f2(b.after.dynamic)} in the baby lung.`,
      `Each open unit in patient B has the same elasticity as a healthy unit. At 6 mL/kg, compliance was ${Math.round(b.before.crs)} mL/cmH2O in patient B and ${Math.round(a.before.crs)} mL/cmH2O in patient A because fewer units were open in patient B. Predicted body weight describes the size of the healthy lung and gives no information about the size of the baby lung.`,
      `Driving pressure is tidal volume divided by compliance. At 6 mL/kg, the same tidal volume required ${f1(b.before.dp)} cmH2O in patient B and ${f1(a.before.dp)} cmH2O in patient A. At 10 mL/kg, driving pressure was ${f1(b.after.dp)} cmH2O in patient B and ${f1(a.after.dp)} cmH2O in patient A.`
    ]
  },
  {
    id: 'aprv', name: 'APRV: who benefits', patients: ['high', 'low'], from: vc(10), to: aprv(), action: 'Change to APRV 28/0',
    aim: 'APRV holds a high pressure most of the time and lets it go briefly to clear carbon dioxide. The long hold can open lung, if there is lung to open.',
    setup: 'Both patients start on ordinary volume control at PEEP 10. APRV will hold 28 cmH2O (P high) for 5 seconds, then drop to 0 (P low) for about a third of a second.',
    question: 'In which patient does the long hold open more lung?', choices: ['Patient A', 'Patient B', 'Neither'], answer: 0,
    watch: 'Watch whether the dark red lung opens, and what color the open lung has while the pressure is held.',
    short: ([a, b]) => [
      `Patient A. Open lung went from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}, compared with ${pct(b.before.openEE)} to ${pct(b.after.openEE)} in patient B.`,
      `In patient B, the hold mostly kept a small lung nearly full, at about ${pct(b.after.fill)} of what it can hold, for most of every cycle. ${pct(b.after.over)} of that open lung was overstretched.`,
      'APRV may suit a lung that can be opened. In a lung that cannot, it can stretch the baby lung without giving much back.'
    ],
    explain: ([a, b]) => [
      `In patient A, sustained pressure recruited units that open slowly or need high pressures. The release ended before most of them could close. The fraction of lung open at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. Despite a release volume of ${f1(a.after.vtkg)} mL/kg, tidal strain changed little, from ${f2(a.before.dynamic)} on volume control to ${f2(a.after.dynamic)} on APRV.`,
      `In patient B, the fraction open at end expiration rose only from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}, and most of the airless lung stayed closed. During volume control, the baby lung briefly reached ${pct(b.before.fill)} of its capacity at end inspiration. On APRV, P high held it near ${pct(b.after.fill)} of capacity for most of each cycle. Of the open lung, ${pct(b.after.over)} exceeded the strain limit.`,
      `P low was 0 cmH2O, but each release ended before the lungs emptied. Alveolar pressure at the end of the release was still ${f1(a.after.pee)} cmH2O in patient A and ${f1(b.after.pee)} cmH2O in patient B. This auto-PEEP keeps recruited units open, and the set P low does not show it. At about ${Math.round(b.after.rr)} releases a minute, minute ventilation fell from ${f1(a.before.minute)} L/min to ${f1(a.after.minute)} L/min in patient A and to ${f1(b.after.minute)} L/min in patient B. The release volume in patient B was only ${f1(b.after.vtkg)} mL/kg.`
    ]
  },
  {
    id: 'release', name: 'APRV: release time', patients: ['high', 'low'], from: aprv(.75), to: aprv(.25), action: 'Lengthen the release',
    aim: 'In APRV, the length of each release decides how much the lung empties. A long release lets lung collapse and then snaps it open again.',
    setup: 'Both patients are on APRV. Each release stops early, when flow out of the lung has fallen to 75% of its peak. That takes about a third of a second.',
    question: 'The release is made longer, until flow falls to 25% of its peak. What happens to the stretch of each breath (tidal strain)?', choices: ['It falls', 'It is unchanged', 'It more than doubles'], answer: 2,
    watch: 'Watch for purple in patient A. Purple lung closes and reopens with every release.',
    short: ([a, b]) => [
      `It more than doubled in both patients. In patient A, ${pct(a.after.cyclic)} of the lung now closed and reopened with every release, up from ${pct(a.before.cyclic)}.`,
      `A short release traps some gas, and the trapped gas acts like PEEP. The pressure left in patient A’s lung fell from ${f1(a.before.pee)} to ${f1(a.after.pee)} cmH2O with the longer release.`,
      'With P low set at 0, the release time does the job that PEEP does in other modes. Changing it changes how much lung stays open.'
    ],
    explain: ([a, b]) => [
      `Holding pressure adds static strain. Cyclic work is done on the lung during each release and reinflation. Lengthening the release raised tidal strain from ${f2(a.before.dynamic)} to ${f2(a.after.dynamic)} in patient A. In patient B, tidal strain rose from ${f2(b.before.dynamic)} to ${f2(b.after.dynamic)}, and the alveolar pressure swing rose from ${f1(b.before.dp)} to ${f1(b.after.dp)} cmH2O.`,
      `P low is 0 cmH2O with both release times, so auto-PEEP keeps the recruited units open. With the longer release, alveolar pressure at the end of the release fell from ${f1(a.before.pee)} to ${f1(a.after.pee)} cmH2O in patient A. That loss of auto-PEEP raised the fraction of lung that closed and reopened with each release from ${pct(a.before.cyclic)} to ${pct(a.after.cyclic)}.`,
      `Mechanical power, the work done per minute, rose from ${f1(a.before.power)} to ${f1(a.after.power)} J/min in patient A and from ${f1(b.before.power)} to ${f1(b.after.power)} J/min in patient B. Spontaneous breaths at P high, absent here, would add to it. In an experiment at one large total strain, all pigs ventilated with entirely tidal strain developed pulmonary edema, and none ventilated with mainly static strain did (Protti 2013).`
    ]
  },
  {
    id: 'aprv-wall', name: 'APRV: chest wall', patients: ['high', 'wall'], from: vc(10), to: aprv(), action: 'Change to APRV 28/0',
    aim: 'The ventilator pushes against the lung and the chest wall together. With a stiff chest wall, less of the pressure reaches the lung.',
    setup: 'These two patients have identical lungs. Patient B has a stiff chest wall. Both change to APRV with the same P high, 28 cmH2O.',
    question: 'How does the pressure that stretches the lung itself (transpulmonary pressure) compare in patient B?', choices: ['Higher', 'About the same', 'More than a third lower'], answer: 2,
    watch: 'Compare how much dark red lung opens in each patient at the same ventilator setting.',
    short: ([a, b]) => [
      `It was more than a third lower: ${f1(b.after.pl)} cmH2O in patient B and ${f1(a.after.pl)} in patient A.`,
      `With less pressure across the lung, less of it opened. Open lung reached ${pct(b.after.openEE)} in patient B and ${pct(a.after.openEE)} in patient A.`,
      'The number on the ventilator is the same in both patients. The lung feels something different in each.'
    ],
    explain: ([a, b]) => [
      `At end inspiration, transpulmonary pressure is the 28 cmH2O in the airway minus pleural pressure. In patient A, pleural pressure was ${f1(a.after.ppl)} cmH2O, leaving ${f1(a.after.pl)} cmH2O across the lung. In patient B, pleural pressure was ${f1(b.after.ppl)} cmH2O, leaving only ${f1(b.after.pl)} cmH2O across the lung.`,
      `The lower transpulmonary pressure opened less lung. The fraction open at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)} in patient A and from ${pct(b.before.openEE)} to ${pct(b.after.openEE)} in patient B.`,
      'The same P high can produce high lung stress in one patient and too little pressure to recruit in another. Kenny (2018) argues that lung stress at a given P high is higher in pulmonary than in extrapulmonary ARDS, because the lung accounts for more of the elastance of the respiratory system.'
    ]
  },
  {
    id: 'wall', name: 'Stiff chest wall', patients: ['high', 'wall'], from: vc(8), to: vc(18), action: 'Raise PEEP to 18',
    aim: 'A high plateau pressure usually suggests a stretched lung. With a stiff chest wall, that can be misleading.',
    setup: 'These two patients have identical lungs. Patient B has a stiff chest wall, as can happen with a tense abdomen or severe obesity.',
    question: 'PEEP goes up to 18. In which patient is the lung itself under more pressure at the end of a breath in?', choices: ['Patient A', 'Patient B', 'Equal'], answer: 0,
    watch: 'Compare plateau pressure in the two patients, then compare how much lung is open.',
    short: ([a, b]) => [
      `Patient A, even though plateau pressure was higher in patient B (${f1(b.after.pplat)} and ${f1(a.after.pplat)} cmH2O).`,
      `Part of the pressure in patient B went into moving the chest wall. The pressure across the lung itself was ${f1(b.after.pl)} cmH2O in patient B and ${f1(a.after.pl)} in patient A.`,
      'The same plateau pressure can mean different things in different patients. A balloon in the esophagus can estimate the pressure outside the lung and help separate the two.'
    ],
    explain: ([a, b]) => [
      `Plateau pressure was ${f1(a.after.pplat)} cmH2O in patient A and ${f1(b.after.pplat)} cmH2O in patient B. At end inspiration, transpulmonary pressure is plateau pressure minus pleural pressure. It was ${f1(a.after.pl)} cmH2O in patient A and ${f1(b.after.pl)} cmH2O in patient B.`,
      `In patient B, more of the added airway pressure went toward expanding the chest wall. At the same PEEP, less lung was open at end expiration in patient B (${pct(b.after.openEE)}) than in patient A (${pct(a.after.openEE)}).`,
      'A plateau pressure near 30 cmH2O carries less lung stress in patient B. Esophageal manometry estimates pleural pressure, which allows transpulmonary pressure to be calculated at the bedside.'
    ]
  },
  {
    id: 'eit', name: 'EIT and PEEP', patients: ['high', 'low'], from: vc(10), to: vc(10), action: 'Run the PEEP trials', panel: 'eit', titrate: true,
    aim: 'Electrical impedance tomography (EIT) is a belt of electrodes around the chest. It shows at the bedside where each breath goes.',
    setup: 'Both patients start at PEEP 10. In a PEEP trial, PEEP is lowered in steps from 24 to 6. At each step, EIT marks lung that has become stiffer because it collapsed or because it was overstretched.',
    question: 'At PEEP 6, more than half of patient B’s lung has no air in it. How much collapse will EIT report?', choices: ['Almost none', 'About a quarter', 'More than half'], answer: 0,
    watch: 'Watch the two curves. Collapse grows as PEEP falls, and overdistension grows as PEEP rises. The PEEP where they cross is a compromise between the two.',
    short: ([ra, rb], [a, b]) => [
      `Almost none: ${pct(b.collapse[0])}, even though ${pct(b.never)} of patient B’s lung never opened. EIT can only report the loss of lung that took in air at some point in the trial.`,
      `The curves crossed at PEEP ${f1(a.crossing)} in patient A and ${f1(b.crossing)} in patient B, and each patient has now been set to the nearest whole number. The tab called Before and after shows the result. Overstretched lung in patient B went from ${pct(rb.before.over)} to ${pct(rb.after.over)}.`,
      'EIT can help show which patient has lung to gain from PEEP. Trials have not shown that setting PEEP this way saves lives.'
    ],
    explain: (_, [a, b]) => [
      `At PEEP 6, EIT reported ${pct(a.collapse[0])} collapse in patient A and ${pct(b.collapse[0])} in patient B. Yet ${pct(b.never)} of the lung in patient B was airless even at the start of the trial. EIT counts collapse when compliance falls. Consolidated lung that never receives gas shows no such fall.`,
      `The collapse and overdistension curves crossed at PEEP ${f1(a.crossing)} cmH2O in patient A and ${f1(b.crossing)} cmH2O in patient B. In patient B this is almost the lowest PEEP tested, because EIT found almost no collapse to offset. EIT estimates recruitability from the difference in collapse between PEEP 6 and 24 cmH2O, which was ${pct(a.delta)} in patient A and ${pct(b.delta)} in patient B.`,
      'EIT overdistension means that a pixel has lower compliance at higher PEEP. This functional signal appears before the strain limit is reached (dashed line “past limit”). It does not measure injury.'
    ]
  }
];
