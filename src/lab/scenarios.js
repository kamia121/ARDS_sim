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
      `Recruitability is the share of airless lung that airway pressure can open. In patient A, the open share at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. The same tidal volume then entered more lung, so driving pressure stayed near its starting value (${f1(a.before.dp)} to ${f1(a.after.dp)} cmH2O) while the lung held more gas.`,
      `Patient B had little to open (${pct(b.before.openEE)} to ${pct(b.after.openEE)}). The added pressure stretched units that were already open. Driving pressure rose from ${f1(b.before.dp)} to ${f1(b.after.dp)} cmH2O, and ${pct(b.after.over)} of the open lung passed the strain limit at end inspiration.`,
      'The two lungs looked alike at PEEP 5. The response to a change in pressure is what separated them.'
    ]
  },
  {
    id: 'overdistension', name: 'Too much PEEP', patients: ['low', 'high'], from: vc(8), to: vc(20), action: 'Raise PEEP to 20',
    setup: 'Patient A has low recruitability and patient B has high recruitability. Oxygenation is poor in both, and PEEP is about to be raised.',
    question: 'PEEP rises from 8 to 20 cmH2O. What happens to patient A?', choices: ['The dorsal lung opens', 'The open lung overdistends', 'Little changes'], answer: 1,
    explain: ([a, b]) => [
      `In patient A, plateau pressure rose from ${f1(a.before.pplat)} to ${f1(a.after.pplat)} cmH2O and the open share changed only from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. The consolidated dorsal lung has no opening pressure within this range, so ${pct(a.after.over)} of the open lung passed the strain limit.`,
      `Patient B opened from ${pct(b.before.openEE)} to ${pct(b.after.openEE)} of the lung, with ${pct(b.after.over)} past the limit. Units on the border of airless tissue reach it first, because stress concentrates there.`,
      'High PEEP also raises right ventricular afterload and lowers venous return. Neither effect is modeled here.'
    ]
  },
  {
    id: 'baby', name: 'The baby lung', patients: ['healthy', 'low'], from: vc(5), to: vc(5, 10), action: 'Raise tidal volume to 10 mL/kg',
    setup: 'Both patients have a predicted body weight of 70 kg, so 6 mL/kg is 420 mL in each. The healthy lung is open throughout. The ARDS lung has a small open region, the baby lung.',
    question: 'At the same tidal volume, how does tidal strain in patient B compare with the healthy lung?', choices: ['The same', 'About one and a half times', 'More than twice'], answer: 2,
    explain: ([a, b]) => [
      `Strain is the change in gas volume divided by the resting volume of the open lung. At 6 mL/kg, tidal strain was ${f2(a.before.dynamic)} in the healthy lung and ${f2(b.before.dynamic)} in the baby lung. At 10 mL/kg it was ${f2(a.after.dynamic)} and ${f2(b.after.dynamic)}.`,
      `Each open unit in patient B has the same elasticity as a healthy unit. Compliance is low (${Math.round(b.before.crs)} against ${Math.round(a.before.crs)} mL/cmH2O) because fewer units are open. Predicted body weight describes the size of the healthy lung and gives no information about the size of the baby lung.`,
      `Driving pressure is tidal volume divided by compliance, so it scales the breath to the lung that is open: ${f1(b.after.dp)} cmH2O in patient B and ${f1(a.after.dp)} cmH2O in patient A.`
    ]
  },
  {
    id: 'aprv', name: 'APRV: who benefits', patients: ['high', 'low'], from: vc(10), to: aprv(), action: 'Change to APRV 28/0',
    setup: 'Both patients receive 6 mL/kg with PEEP 10 cmH2O. APRV will hold P high at 28 cmH2O for 5 seconds and release to 0 until expiratory flow falls to 75% of its peak.',
    question: 'In which patient does the long time at P high open lung?', choices: ['Patient A', 'Patient B', 'Both'], answer: 0,
    explain: ([a, b]) => [
      `In patient A, sustained pressure opened units with slow or high opening pressures, and the release ended before most of them could close. The open share at end expiration rose from ${pct(a.before.openEE)} to ${pct(a.after.openEE)}. Tidal strain stayed near its value on volume control (${f2(a.before.dynamic)} and ${f2(a.after.dynamic)}), although the release volume was ${f1(a.after.vtkg)} mL/kg.`,
      `In patient B, the open share went from ${pct(b.before.openEE)} to ${pct(b.after.openEE)}. P high held the baby lung at ${pct(b.after.fill)} of its capacity for most of each cycle, a level above the ${pct(b.before.fill)} reached briefly at each volume-controlled peak, and ${pct(b.after.over)} of the open lung passed the strain limit. The closed lung stayed closed, so functional residual capacity was not restored.`,
      `Minute ventilation fell to ${f1(a.after.minute)} L/min in patient A and ${f1(b.after.minute)} L/min in patient B because there are about ${Math.round(b.after.rr)} releases a minute. The patients here make no spontaneous effort, which in practice can add to both ventilation and lung stress.`
    ]
  },
  {
    id: 'release', name: 'APRV: release time', patients: ['high', 'low'], from: aprv(.75), to: aprv(.25), action: 'Lengthen the release',
    setup: 'Both patients are on APRV 28/0 cmH2O. The release ends when expiratory flow falls to 75% of its peak, which takes about a third of a second.',
    question: 'The release is extended until flow falls to 25% of its peak. What happens to tidal strain?', choices: ['It falls', 'It is unchanged', 'It about doubles'], answer: 2,
    explain: ([a, b]) => [
      `Holding pressure adds static strain and does no cyclic work on the lung. Each release and reinflation does. Lengthening the release raised tidal strain from ${f2(a.before.dynamic)} to ${f2(a.after.dynamic)} in patient A and from ${f2(b.before.dynamic)} to ${f2(b.after.dynamic)} in patient B. The pressure swing in the alveoli rose from ${f1(b.before.dp)} to ${f1(b.after.dp)} cmH2O in patient B.`,
      `In patient A, ${pct(a.after.cyclic)} of the lung now closes on each release and reopens on the next inflation, up from ${pct(a.before.cyclic)}. P low is 0 cmH2O in both settings, so only the short release keeps those units open.`,
      `Mechanical power rose from ${f1(a.before.power)} to ${f1(a.after.power)} J/min in patient A and from ${f1(b.before.power)} to ${f1(b.after.power)} J/min in patient B. In pigs at the same total strain, mostly tidal strain caused edema and mostly static strain did not (Protti 2013).`
    ]
  },
  {
    id: 'wall', name: 'Stiff chest wall', patients: ['high', 'wall'], from: vc(8), to: vc(18), action: 'Raise PEEP to 18',
    setup: 'The lungs are identical. Patient B has a stiff chest wall and high pleural pressure, as in severe obesity or abdominal hypertension.',
    question: 'At PEEP 18 cmH2O, which patient has the higher transpulmonary pressure at end inspiration?', choices: ['Patient A', 'Patient B', 'Equal'], answer: 0,
    explain: ([a, b]) => [
      `Plateau pressure was ${f1(a.after.pplat)} cmH2O in patient A and ${f1(b.after.pplat)} cmH2O in patient B. Subtracting pleural pressure gives the pressure across the lung: ${f1(a.after.pl)} and ${f1(b.after.pl)} cmH2O.`,
      `In patient B, more of each increment in airway pressure expands the chest wall. The same PEEP therefore left patient B with less open lung at end expiration (${pct(b.after.openEE)} against ${pct(a.after.openEE)}).`,
      'A plateau pressure near 30 cmH2O carries less lung stress in patient B. Esophageal manometry estimates the difference at the bedside.'
    ]
  },
  {
    id: 'eit', name: 'EIT and PEEP', patients: ['high', 'low'], from: vc(10), to: vc(10), action: 'Run the PEEP trials', panel: 'eit', titrate: true,
    setup: 'Electrical impedance tomography (EIT) measures the regional change in impedance as gas enters the lung. In a falling PEEP trial, each pixel is compared with the best compliance it reached.',
    question: 'More than half of the lung in patient B is airless at PEEP 6 cmH2O. How much collapse will EIT report there?', choices: ['Almost none', 'About a quarter', 'More than half'], answer: 0,
    explain: (_, [a, b]) => [
      `EIT reported ${pct(a.collapse[0])} collapse at PEEP 6 in patient A and ${pct(b.collapse[0])} in patient B. Consolidated lung that never receives gas has no best compliance to lose, so EIT cannot count it. In patient B, ${pct(b.never)} of the lung stayed airless even at the start of the trial.`,
      `The collapse and overdistension curves crossed at PEEP ${f1(a.crossing)} cmH2O in patient A and ${f1(b.crossing)} cmH2O in patient B. Recruitability by EIT is the collapse removed between PEEP 6 and 24 cmH2O: ${pct(a.delta)} and ${pct(b.delta)}.`,
      'EIT overdistension means that a pixel lost compliance as PEEP rose. It appears before the strain limit is reached (dashed line “past limit”), so it is a functional signal and does not measure injury.'
    ]
  }
];
