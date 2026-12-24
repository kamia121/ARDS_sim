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
    aim: 'Collapsed lung that we can open again with pressure is called recruitable. Some patients have a lot of it, and others have almost none.',
    setup: 'Both patients have ARDS with a similar amount of open lung, but the airless part of each lung looks different. We start with a low PEEP of 5 cmH2O.',
    question: 'We raise PEEP from 5 to 15. In which patient does driving pressure (the pressure needed to deliver each breath) rise?', choices: ['Patient A', 'Patient B', 'Both'], answer: 1,
    watch: 'Watch the dark red areas at the back of each lung, which is the bottom of the picture, and then compare driving pressure.',
    short: ([a, b]) => [
      `Driving pressure rose in patient B, from ${f1(b.before.dp)} to ${f1(b.after.dp)} cmH2O, and hardly changed in patient A (${f1(a.before.dp)} to ${f1(a.after.dp)} cmH2O).`,
      `PEEP recruited lung in patient A, as the open lung increased from ${pct(a.before.openEE)} to ${pct(a.after.openEE)} and each breath was shared by more of the lung. Patient B had little to recruit, so the extra pressure stretched the lung that was already open.`,
      'These two patients had a similar amount of open lung at PEEP 5. Raising PEEP and watching driving pressure helps us tell them apart at the bedside. In patient A, recruitment made each breath easier and stretching made it harder, and the two nearly balanced.'
    ],
    explain: ([a, b]) => [
      `Recruitability is the share of airless lung that airway pressure can open. In patient A, the fraction of lung open at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. The lung held more gas, and more units received the same tidal volume. Driving pressure therefore changed little, from ${f1(a.before.dp)} to ${f1(a.after.dp)} cmH2O.`,
      `In patient B, little of the airless lung could open. The fraction open at end expiration rose only from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}. The added pressure stretched units that were already open. Driving pressure rose from ${f1(b.before.dp)} to ${f1(b.after.dp)} cmH2O. At end inspiration, ${pct(b.after.over)} of the open lung exceeded the model’s strain limit, a strain of about 1.5.`,
      'At PEEP 5, similar fractions of the two lungs were open. Raising PEEP opened more lung in patient A and raised driving pressure in patient B.'
    ]
  },
  {
    id: 'overdistension', name: 'Too much PEEP', patients: ['low', 'high'], from: vc(8), to: vc(20), action: 'Raise PEEP to 20',
    aim: 'We give the same PEEP to two patients with very different amounts of recruitable lung.', reads: ['Transpulmonary, end inspiration'],
    setup: 'Patient A has little recruitable lung, and patient B has a lot. Both start at PEEP 8 cmH2O.',
    question: 'We raise PEEP to 20. What happens to patient A?', choices: ['The back of the lung opens', 'The open lung overdistends', 'Little changes'], answer: 1,
    watch: 'Watch the open lung at the top of the picture, as it changes from blue to yellow, orange and red when it is stretched.',
    short: ([a, b]) => [
      `PEEP of 20 overdistended ${pct(a.after.over)} of the open lung in patient A, compared with ${pct(b.after.over)} in patient B.`,
      `The back of the lung in patient A is filled in, and pressure did not open it. The pressure went to the lung that was already open. Open lung only increased from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. The same PEEP increased open lung in patient B from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}.`,
      'Oxygenation alone may not reveal overdistension. We should suspect it when driving pressure rises after we increase PEEP.'
    ],
    explain: ([a, b]) => [
      `In patient A, plateau pressure rose from ${f1(a.before.pplat)} to ${f1(a.after.pplat)} cmH2O. The fraction of lung open at end expiration rose only from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. These pressures could not open the consolidated dorsal lung. The added pressure stretched units that were already open, and ${pct(a.after.over)} of the open lung exceeded the strain limit.`,
      `In patient B, the fraction of lung open at end expiration rose from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}. Of the open lung, ${pct(b.after.over)} exceeded the strain limit. Units next to airless tissue reach the limit first because stress concentrates there.`,
      'High PEEP raises right ventricular afterload and lowers venous return, and this model does not include either effect.'
    ]
  },
  {
    id: 'baby', name: 'The baby lung', patients: ['healthy', 'low'], from: vc(5), to: vc(5, 10), action: 'Raise tidal volume to 10 mL/kg',
    aim: 'The part of the lung that still takes in air in ARDS can be as small as the lung of a child, which is why we call it the baby lung.',
    setup: 'Both patients are the same size and receive the same breath. Patient A has a healthy lung, and less than half of the lung is open in patient B.',
    question: 'We raise tidal volume to 10 mL/kg in both patients. Compared with patient A, how much does each breath stretch the open lung in patient B (tidal strain)?', choices: ['The same', 'About one and a half times', 'More than twice'], answer: 2,
    watch: 'Compare how the color of the open lung changes with each breath, and then compare tidal strain and driving pressure.', reads: ['Tidal / static strain'],
    short: ([a, b]) => [
      `The open lung in patient B was stretched more than twice as much, with a tidal strain of ${f2(b.after.dynamic)} compared with ${f2(a.after.dynamic)} in patient A. Driving pressure at 10 mL/kg was ${f1(b.after.dp)} cmH2O compared with ${f1(a.after.dp)} cmH2O.`,
      'We size the breath from predicted body weight, which tells us how large a healthy lung would be. The whole breath in ARDS goes to the small part of the lung that is still open.',
      'Driving pressure helps us here, as it reflects the size of the breath relative to the size of the open lung.'
    ],
    explain: ([a, b]) => [
      `Tidal strain is tidal volume divided by the resting volume of the open lung. At 6 mL/kg, it was ${f2(a.before.dynamic)} in the healthy lung and ${f2(b.before.dynamic)} in the baby lung. At 10 mL/kg, it rose to ${f2(a.after.dynamic)} in the healthy lung and ${f2(b.after.dynamic)} in the baby lung.`,
      `Each open unit in patient B has the same elasticity as a healthy unit. At 6 mL/kg, compliance was ${Math.round(b.before.crs)} mL/cmH2O in patient B and ${Math.round(a.before.crs)} mL/cmH2O in patient A because fewer units were open in patient B. Predicted body weight describes the size of the healthy lung and gives no information about the size of the baby lung.`,
      `Driving pressure is tidal volume divided by compliance. At 6 mL/kg, the same tidal volume required ${f1(b.before.dp)} cmH2O in patient B and ${f1(a.before.dp)} cmH2O in patient A. At 10 mL/kg, driving pressure was ${f1(b.after.dp)} cmH2O in patient B and ${f1(a.after.dp)} cmH2O in patient A.`
    ]
  },
  {
    id: 'wall', name: 'Stiff chest wall', patients: ['high', 'wall'], from: vc(8), to: vc(18), action: 'Raise PEEP to 18',
    aim: 'A high plateau pressure usually makes us worry about overdistension. It can mislead us when the chest wall is stiff.',
    setup: 'Both patients have the same lung, but patient B has a stiff chest wall, as we see with a tense abdomen or severe obesity.',
    question: 'We raise PEEP to 18. Which patient has the higher transpulmonary pressure, which is the pressure that stretches the lung itself at the end of a breath in?', choices: ['Patient A', 'Patient B', 'Equal'], answer: 0,
    watch: 'Compare plateau pressure in the two patients, and then compare transpulmonary pressure.', reads: ['Transpulmonary, end inspiration'],
    short: ([a, b]) => [
      `Transpulmonary pressure was higher in patient A, even though plateau pressure was higher in patient B (${f1(b.after.pplat)} vs ${f1(a.after.pplat)} cmH2O).`,
      `Part of the pressure in patient B went into moving the chest wall. Transpulmonary pressure was ${f1(b.after.pl)} cmH2O in patient B and ${f1(a.after.pl)} cmH2O in patient A.`,
      'An esophageal balloon can estimate the pressure around the lung, which helps us decide whether a high plateau pressure comes from the lung or the chest wall.'
    ],
    explain: ([a, b]) => [
      `Plateau pressure was ${f1(a.after.pplat)} cmH2O in patient A and ${f1(b.after.pplat)} cmH2O in patient B. At end inspiration, transpulmonary pressure is plateau pressure minus pleural pressure. It was ${f1(a.after.pl)} cmH2O in patient A and ${f1(b.after.pl)} cmH2O in patient B.`,
      `In patient B, more of the added airway pressure went toward expanding the chest wall. At the same PEEP, less lung was open at end expiration in patient B (${pct(b.after.openEE)}) than in patient A (${pct(a.after.openEE)}).`,
      'A plateau pressure near 30 cmH2O carries less lung stress in patient B. Esophageal manometry estimates pleural pressure, which allows transpulmonary pressure to be calculated at the bedside.'
    ]
  },
  {
    id: 'aprv', name: 'APRV: who responds', patients: ['high', 'low'], from: vc(10), to: aprv(), action: 'Change to APRV 28/0',
    aim: 'APRV holds a high pressure most of the time and releases it briefly to clear carbon dioxide. The long hold can recruit lung if there is lung to recruit.',
    setup: 'Both patients start on volume control with PEEP 10, and the pictures show how much dark red (recruitable) lung each one has. We then change to APRV, which holds 28 cmH2O (P high) for 5 seconds and drops to 0 (P low) for about a third of a second.',
    question: 'In which patient does the long hold recruit more lung?', choices: ['Patient A', 'Patient B', 'Neither'], answer: 0,
    watch: 'Watch whether the dark red areas open, and watch the color of the open lung while the pressure is held.',
    short: ([a, b]) => [
      `The long hold recruited more lung in patient A. Open lung increased from ${pct(a.before.openEE)} to ${pct(a.after.openEE)} in patient A and from ${pct(b.before.openEE)} to ${pct(b.after.openEE)} in patient B.`,
      `There was little to recruit in patient B, so the hold kept a small baby lung at about ${pct(b.after.fill)} of its capacity for most of each cycle. This overdistended ${pct(b.after.over)} of the open lung.`,
      'In our view, APRV is best reserved for a patient with a lot of recruitable lung. In other patients, it recruits very little and can hold the baby lung near its total lung capacity (TLC). To our knowledge, no trial has tested whether recruitability determines who benefits.'
    ],
    explain: ([a, b]) => [
      `In patient A, sustained pressure recruited units that open slowly or need high pressures. The release ended before most of them could close. The fraction of lung open at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. Despite a release volume of ${f1(a.after.vtkg)} mL/kg, tidal strain changed little, from ${f2(a.before.dynamic)} on volume control to ${f2(a.after.dynamic)} on APRV.`,
      `In patient B, the fraction open at end expiration rose only from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}, and most of the airless lung stayed closed. During volume control, the baby lung briefly reached ${pct(b.before.fill)} of its capacity at end inspiration. On APRV, P high held it near ${pct(b.after.fill)} of capacity for most of each cycle. Of the open lung, ${pct(b.after.over)} exceeded the strain limit.`,
      `P low was 0 cmH2O, but each release ended before the lungs emptied. Alveolar pressure at the end of the release was still ${f1(a.after.pee)} cmH2O in patient A and ${f1(b.after.pee)} cmH2O in patient B. This auto-PEEP keeps recruited units open, and the set P low does not show it. At about ${Math.round(b.after.rr)} releases a minute, minute ventilation fell from ${f1(a.before.minute)} L/min to ${f1(a.after.minute)} L/min in patient A and to ${f1(b.after.minute)} L/min in patient B. The release volume in patient B was only ${f1(b.after.vtkg)} mL/kg.`
    ]
  },
  {
    id: 'release', name: 'APRV: release time', patients: ['high', 'low'], from: aprv(.75), to: aprv(.25), action: 'Lengthen the release',
    aim: 'The release time in APRV determines how much the lung empties. If the release is too long, areas of the lung collapse and then snap open again.',
    setup: 'Both patients are on APRV. We end each release after about a third of a second, when gas is still leaving the lung at 75% of its peak flow.',
    question: 'We lengthen the release so that more gas leaves, until flow falls to 25% of its peak. What happens to the stretch from each breath (tidal strain)?', choices: ['It falls', 'It is unchanged', 'It more than doubles'], answer: 2,
    watch: 'Watch for purple in patient A, as purple lung is collapsing and reopening with every release. Compare tidal strain before and after.', reads: ['Tidal / static strain', 'Alveolar pressure, end expiration'],
    short: ([a, b]) => [
      `Tidal strain more than doubled in both patients, and ${pct(a.after.cyclic)} of the lung in patient A now collapsed and reopened with every release, compared with ${pct(a.before.cyclic)} before.`,
      `A short release traps gas in the lung, and the pressure left behind (auto-PEEP) keeps the lung open. The longer release let more gas out, and auto-PEEP in patient A fell from ${f1(a.before.pee)} to ${f1(a.after.pee)} cmH2O.`,
      'When P low is 0, the release time does the work that PEEP does in other modes. We should set it as carefully as we set PEEP.'
    ],
    explain: ([a, b]) => [
      `Holding pressure adds static strain. Cyclic work is done on the lung during each release and reinflation. Lengthening the release raised tidal strain from ${f2(a.before.dynamic)} to ${f2(a.after.dynamic)} in patient A. In patient B, tidal strain rose from ${f2(b.before.dynamic)} to ${f2(b.after.dynamic)}, and the alveolar pressure swing rose from ${f1(b.before.dp)} to ${f1(b.after.dp)} cmH2O.`,
      `P low is 0 cmH2O with both release times, so auto-PEEP keeps the recruited units open. With the longer release, alveolar pressure at the end of the release fell from ${f1(a.before.pee)} to ${f1(a.after.pee)} cmH2O in patient A. That loss of auto-PEEP raised the fraction of lung that closed and reopened with each release from ${pct(a.before.cyclic)} to ${pct(a.after.cyclic)}.`,
      `Mechanical power, the work done per minute, rose from ${f1(a.before.power)} to ${f1(a.after.power)} J/min in patient A and from ${f1(b.before.power)} to ${f1(b.after.power)} J/min in patient B. Spontaneous breaths at P high, absent here, would add to it. In an experiment at one large total strain, all pigs ventilated with entirely tidal strain developed pulmonary edema, and none ventilated with mainly static strain did (Protti 2013).`
    ]
  },
  {
    id: 'aprv-regions', name: 'APRV: trapped pressure', patients: ['high', 'low'], regional: true, panel: 'regions', reads: ['Alveolar pressure, end expiration'], from: vc(10), to: aprv(), action: 'Change to APRV',
    aim: 'A short release in APRV traps pressure in the lung, and this auto-PEEP keeps the lung open. The ventilator shows us one number for it, but the lung is heterogeneous.',
    setup: 'Both patients start on volume control with PEEP 10, and every region of the lung empties to about the same pressure. In this lesson, each of four regions from front to back can fill and empty at its own speed.',
    question: 'We change to APRV with a P low of 0. Where is the least pressure left at the end of the release?', choices: ['The front', 'It is the same everywhere', 'The back'], answer: 2,
    watch: 'Watch the lines under “Regions.” They stay together on volume control and spread apart during the short release.',
    short: ([a, b]) => [
      `The back of the lung kept the least pressure. In patient A, ${f1(a.after.trapped[3])} cmH2O was left at the back and ${f1(a.after.trapped[0])} cmH2O at the front, while an expiratory hold would show ${f1(a.after.holdPee)} cmH2O.`,
      `The back emptied faster because less of it was open. A small amount of open lung loses its pressure quickly, and the release ended before the front could catch up. In patient B, very little lung was open behind the front half, and the middle back region kept only ${f1(b.after.trapped[2])} cmH2O.`,
      'The back is the part of the lung that needs the most pressure to stay open, so one auto-PEEP number may be falsely reassuring. This is a prediction of the model, and it only partly agrees with measurements in patients.'
    ],
    explain: ([a, b]) => [
      `At the end of the release, the pressures from front to back were ${a.after.trapped.map(f1).join(', ')} cmH2O in patient A. In patient B, they were ${b.after.trapped.slice(0, 3).map(f1).join(', ')} cmH2O in the first three regions, and the back region had almost no open lung (${pct(b.after.openRegions[3])}). On volume control at PEEP 10, the regions of patient A differed by ${f1(Math.max(...a.before.trapped) - Math.min(...a.before.trapped))} cmH2O because the breath out lasted long enough for all of them to empty.`,
      'All four regions have the same airway resistance, and half of the total resistance is placed in the shared central airway. Both are assumptions, as we did not find a study that measured regional resistance in ARDS. The differences come from how much lung is open in each region and how far it is stretched.',
      'We compared the model with a study of 20 patients with ARDS, in whom EIT showed that the back of the lung filled more slowly than the front and emptied faster at PEEP 0, 8 and 15 (Pulletz 2012). The highly recruitable lung matched the slow filling at all three levels but matched the fast emptying only at PEEP 0. The lung with low recruitability matched the fast emptying at all three levels and did not match the slow filling. This lesson should be interpreted cautiously for that reason.'
    ]
  },
  {
    id: 'aprv-wall', name: 'APRV: chest wall', patients: ['high', 'wall'], from: vc(10), to: aprv(), action: 'Change to APRV 28/0',
    aim: 'The ventilator has to move both the lung and the chest wall. When the chest wall is stiff, more of the pressure goes into moving it, and less is left to stretch the lung.',
    setup: 'Both patients have the same lung, but patient B has a stiff chest wall. We change both to APRV with the same P high of 28 cmH2O.',
    question: 'How does the pressure that stretches the lung itself (transpulmonary pressure) compare in patient B?', choices: ['Higher', 'About the same', 'More than a third lower'], answer: 2,
    watch: 'Compare transpulmonary pressure, and then compare how much of the dark red lung opens in each patient.', reads: ['Transpulmonary, end inspiration'],
    short: ([a, b]) => [
      `Transpulmonary pressure was more than a third lower in patient B, at ${f1(b.after.pl)} cmH2O compared with ${f1(a.after.pl)} cmH2O in patient A.`,
      `Less of the lung opened in patient B for this reason, as open lung reached ${pct(b.after.openEE)} compared with ${pct(a.after.openEE)} in patient A.`,
      'We set the same pressure on the ventilator in both patients, but less of it was available to stretch the lung in patient B. P high should be interpreted cautiously when the chest wall is stiff.'
    ],
    explain: ([a, b]) => [
      `At end inspiration, transpulmonary pressure is the 28 cmH2O in the airway minus pleural pressure. In patient A, pleural pressure was ${f1(a.after.ppl)} cmH2O, leaving ${f1(a.after.pl)} cmH2O across the lung. In patient B, pleural pressure was ${f1(b.after.ppl)} cmH2O, leaving only ${f1(b.after.pl)} cmH2O across the lung.`,
      `The lower transpulmonary pressure opened less lung. The fraction open at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)} in patient A and from ${pct(b.before.openEE)} to ${pct(b.after.openEE)} in patient B.`,
      'The same P high can produce high lung stress in one patient and too little pressure to recruit in another. Kenny (2018) argues that lung stress at a given P high is higher in pulmonary than in extrapulmonary ARDS, because the lung accounts for more of the elastance of the respiratory system.'
    ]
  },
  {
    id: 'eit', name: 'EIT and PEEP', patients: ['high', 'low'], from: vc(10), to: vc(10), action: 'Run the PEEP trials', panel: 'eit', titrate: true,
    aim: 'Electrical impedance tomography (EIT) uses a belt of electrodes around the chest to show us where each breath goes.',
    setup: 'Both patients start at PEEP 10. We raise PEEP to 24 and then lower it in steps to 6. EIT marks the areas that lose compliance (take in less air for the same pressure) from collapse or overdistension at each step.',
    question: 'More than half of the lung in patient B has no air in it at PEEP 6. How much collapse will EIT report?', choices: ['Almost none', 'About a quarter', 'More than half'], answer: 0,
    watch: 'Watch the two curves. Overdistension falls as we lower PEEP, and collapse rises if there is recruitable lung to lose. The PEEP where they cross is a compromise between the two.',
    short: ([ra, rb], [a, b]) => [
      `EIT reported ${pct(b.collapse[0])} collapse in patient B even though ${pct(b.never)} of the lung never opened. EIT can only detect collapse in areas that received air at some point during the trial.`,
      `The curves crossed at PEEP ${f1(a.crossing)} in patient A and ${f1(b.crossing)} in patient B, and we then set PEEP to the nearest whole number in each patient. Overdistended lung in patient B went from ${pct(rb.before.over)} to ${pct(rb.after.over)}, which you can see under “Before and after.”`,
      'EIT can help us find the patient who may benefit from more PEEP. However, trials have not shown that setting PEEP with EIT improves survival.'
    ],
    explain: (_, [a, b]) => [
      `At PEEP 6, EIT reported ${pct(a.collapse[0])} collapse in patient A and ${pct(b.collapse[0])} in patient B. Yet ${pct(b.never)} of the lung in patient B was airless even at the start of the trial. EIT counts collapse when compliance falls. Consolidated lung that never receives gas shows no such fall.`,
      `The collapse and overdistension curves crossed at PEEP ${f1(a.crossing)} cmH2O in patient A and ${f1(b.crossing)} cmH2O in patient B. In patient B this is almost the lowest PEEP tested, because EIT found almost no collapse to offset. EIT estimates recruitability from the difference in collapse between PEEP 6 and 24 cmH2O, which was ${pct(a.delta)} in patient A and ${pct(b.delta)} in patient B.`,
      'EIT overdistension means that a pixel has lower compliance at higher PEEP. This functional signal appears before the strain limit is reached (dashed line “overdistended (actual)”). It does not measure injury.'
    ]
  }
];
