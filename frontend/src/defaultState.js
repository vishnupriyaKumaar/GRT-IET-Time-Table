export const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_NAMES = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };

// Day whose last period holds the combined activity slot. Mirrors
// activityDayOf() in backend/utils/generator.js.
export function activityDayOf(days) {
  if (!days || days.length === 0) return null;
  return days.includes('Sat') ? 'Sat' : days[days.length - 1];
}

// The college's departments. Every class belongs to exactly one of these.
export const DEPARTMENTS = ['CSE', 'AIDS', 'ECE', 'EEE', 'MBA', 'IT', 'BME', 'S&H'];

// Names for each department's own lab rooms. Every department has its OWN
// separate physical set of 4 labs - e.g. CSE's "Lab 1" and AIDS's "Lab 1"
// are different rooms - this is just the shared name list used per class.
export const LAB_ROOMS = ['Lab 1', 'Lab 2', 'Lab 3', 'Lab 4'];

let classSeq = 1;
let subjSeq = 1;

export function uid(prefix, n) { return prefix + n; }

export function newSubject() {
  return { id: uid('s', subjSeq++), code: '', name: '', hours: 2, faculty: '', isLab: false, block: 2, labRoom: '' };
}

export function newClass(name, department) {
  return { id: uid('c', classSeq++), name: name || ('Class ' + classSeq), department: department || DEPARTMENTS[0], libraryHours: 0, libraryFaculty: '', subjects: [newSubject()] };
}

export function defaultConfig() {
  return {
    // College default: Saturday is a holiday, 8 periods Monday to Friday.
    // Both can be changed any time from the Admin section at the top.
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    periodsPerDay: 8,
    startTime: '09:00',
    periodLen: 50,
    maxPerDay: 1,
    recessOn: true, recessAfter: 2, recessLen: 15,
    lunchOn: true, lunchAfter: 4, lunchLen: 40,
        break2On: true, break2After: 6, break2Len: 15,
    reserveSatActivities: true,
    satLabels: ['Sports Period', 'Club Activity', 'Counsellor Period', 'Library Period'],
    // Branding: lets the user replace the header/export logo from the
    // website itself (Branding panel) instead of it being a fixed file in
    // the code, and toggle the "(An Autonomous Institution)" subtitle line
    // on/off. logoDataUrl is a "data:image/png;base64,..." string, or null
    // to use the college's default crest.
    brand: { logoDataUrl: null, showAutonomousLine: false },
    // Editable copy of the department list - starts as the built-in 8 but
    // the user can add more (e.g. a newly-started department) from the
    // "Classes, subjects & faculty" panel. Kept on config so it saves and
    // reloads along with everything else.
    departments: [...DEPARTMENTS],
    // Editable copy of the lab-room name list - same idea as departments
    // above. This is college-wide: adding "Lab 5" here makes it available
    // to every department's lab dropdown at once (each department still
    // gets its OWN physical room per name - see LAB_ROOMS comment in
    // generator.js), and removing one takes it away from all of them too.
    labRooms: [...LAB_ROOMS],
    classes: [newClass('Class 1', DEPARTMENTS[0])],
  };
}

function mkClass(name, department, libraryHours, libraryFaculty, subjectDefs) {
  const subjects = subjectDefs.map(s => ({ id: uid('s', subjSeq++), block: 2, isLab: false, labRoom: '', ...s }));
  return { id: uid('c', classSeq++), name, department, libraryHours, libraryFaculty, subjects };
}

/**
 * The REAL GRT Institute CSE-department class data, taken directly from
 * the college's own official, signed & stamped class timetables (13
 * classes, spanning batches 2020-2024 through 2023-2027, II/III/IV year,
 * both odd and even semesters). Subject codes, exact weekly hours and
 * faculty names are copied as-is from those sheets - nothing scaled down
 * or approximated. Two "sibling" classes sharing a batch/year (e.g. the
 * two II/3 and two II/5 classes) are genuinely two different sections
 * that happened to be scanned separately, each kept with its own
 * as-printed hours since they differ slightly. libraryHours is left at 0
 * for every class because "Library" is already one of the four combined
 * activities in the single reserved last-hour-of-Saturday slot (see
 * config.reserveSatActivities / config.satLabels), not a separate
 * subject - matching how the official sheets themselves show it (a
 * single "LIB/SPORTS/COUN" or "Sports/Club/Counsellor/Library" cell in
 * the very last Saturday period). A few subjects on the official sheets
 * are taught as two parallel sub-batches sharing the same periods (shown
 * there as "(1)/(2)" pairs, e.g. Honors electives, or two labs run
 * side-by-side) - that per-period batch-splitting isn't something this
 * generator models, so those are represented here as a single subject
 * with its own dedicated hours instead.
 */
function grtClassPresets() {
  return [
    // Page 1: BATCH 2022-2026, II/4, AY2023-24 EVEN. Advisor: Ms.Kalaivani S
    mkClass('CSE II/4 (2022-26 \u00b7 Even)', 'CSE', 0, 'Ms.Kalaivani S', [
      { code: 'CS3452', name: 'Theory of Computation', hours: 6, faculty: 'Ms.Edith Esther E' },
      { code: 'CS3491', name: 'Artificial Intelligence & Machine Learning', hours: 7, faculty: 'Ms.Varshadevi S' },
      { code: 'CS3492', name: 'Database Management Systems', hours: 5, faculty: 'Ms.Kalaivani S' },
      { code: 'CS3401', name: 'Algorithm', hours: 7, faculty: 'Ms.Shanmugavalli H' },
      { code: 'CS3451', name: 'Introduction to Operating Systems', hours: 5, faculty: 'Ms.Aarthi V' },
      { code: 'GE3451', name: 'Environmental Sciences and Sustainability', hours: 3, faculty: 'Mr.Abdul Kareem D' },
      { code: 'CS3461', name: 'Operating Systems Laboratory', hours: 2, faculty: 'Ms.Aarthi V', isLab: true, block: 2, labRoom: 'Lab 1' },
      { code: 'CS3481', name: 'Database Management Systems Laboratory', hours: 2, faculty: 'Mr.Abdul Kareem D', isLab: true, block: 2, labRoom: 'Lab 2' },
    ]),
    // Page 2: BATCH 2021-2025, II/6, AY2023-24 EVEN. Advisor: Ms.Sundhari M
    mkClass('CSE II/6 (2021-25 \u00b7 Even)', 'CSE', 0, 'Ms.Sundhari M', [
      { code: 'CCS356', name: 'Object Oriented Software Engineering', hours: 7, faculty: 'Dr.Kamal N' },
      { code: 'CS3691', name: 'Embedded System & IOT', hours: 7, faculty: 'Ms.Sundhari.M' },
      { code: 'OBT351', name: 'Food Nutrition and Health', hours: 3, faculty: 'Ms.Malathi S' },
      { code: 'CCS354', name: 'Network Security (PE)', hours: 7, faculty: 'Ms.Priya V' },
      { code: 'CCS341', name: 'Data Warehousing', hours: 7, faculty: 'Ms.Kalaivani S' },
      { code: 'CCS345', name: 'Ethics and AI', hours: 7, faculty: 'Ms.Shanmugavalli H' },
      { code: 'MX3089', name: 'Industrial Safety', hours: 3, faculty: 'Mr.Abdul Kareem D' },
    ]),
    // Page 3: BATCH 2020-2024, IV/8, AY2023-24 EVEN. Advisor: Ms.Malathi S
    mkClass('CSE IV/8 (2020-24 \u00b7 Even) \u2014 Project', 'CSE', 0, 'Ms.Malathi S', [
      { code: 'CS8078', name: 'Green Computing (PE-V)', hours: 4, faculty: 'Ms.Malathi S' },
      { code: 'GE8076', name: 'Professional Ethics', hours: 4, faculty: 'Ms.Sundhari.M' },
      { code: 'CS8811', name: 'Project Work', hours: 20, faculty: 'Ms.Varshadevi S' },
    ]),
    // Page 4: BATCH 2022-2026, II/3 (Section A), AY2023-24 ODD. Advisor: Ms.Shanmugavalli H
    mkClass('CSE II/3-A (2022-26 \u00b7 Odd)', 'CSE', 0, 'Ms.Shanmugavalli H', [
      { code: 'MA3354', name: 'Discrete Mathematics', hours: 6, faculty: 'Mr.Mani' },
      { code: 'CS3352', name: 'Digital System Design and Computer', hours: 7, faculty: 'Ms.Shanmugavalli H' },
      { code: 'CS3353', name: 'Foundations of Data Science', hours: 6, faculty: 'Ms.Edith Esther E' },
      { code: 'CS3351', name: 'Data Structures', hours: 5, faculty: 'Ms.Shanmugavalli H' },
      { code: 'CS3391', name: 'Object Oriented Programming', hours: 5, faculty: 'Ms.Aarthi V' },
      { code: 'CS3361', name: 'Data Structures Lab', hours: 3, faculty: 'Mr.Yogan Gandhi R', isLab: true, block: 3, labRoom: 'Lab 1' },
      { code: 'CS3381', name: 'Object Oriented Programming Lab', hours: 3, faculty: 'Ms.Aarthi V', isLab: true, block: 3, labRoom: 'Lab 2' },
      { code: 'CS3362', name: 'Data Science Lab', hours: 4, faculty: 'Ms.Shanmugavalli H', isLab: true, block: 4, labRoom: 'Lab 3' },
      { code: 'GE3361', name: 'Professional Development', hours: 2, faculty: 'Dr.Kamal N' },
    ]),
    // Page 5: BATCH 2021-2025, II/5 (Section A), AY2023-24 ODD. Advisor: Ms.Malathi S
    mkClass('CSE II/5-A (2021-25 \u00b7 Odd)', 'CSE', 0, 'Ms.Malathi S', [
      { code: 'CS3591', name: 'Computer Networks', hours: 7, faculty: 'Ms.Malathi S' },
      { code: 'CS3501', name: 'Compiler Design', hours: 7, faculty: 'Mr.Yogan Gandhi R' },
      { code: 'CCS366', name: 'Software Testing and Automation (PE2)', hours: 6, faculty: 'Dr.Kamal N' },
      { code: 'CB3491', name: 'Cryptography and Cyber Security', hours: 5, faculty: 'Ms.V.Priya' },
      { code: 'CS3551', name: 'Distributed Computing', hours: 5, faculty: 'Ms.Kalaivani S' },
      { code: 'CCS346', name: 'Exploratory Data Analysis (PE1)', hours: 6, faculty: 'Ms.Edith Esther E' },
      { code: 'MX3084', name: 'Disaster Risk Reduction and Management', hours: 5, faculty: 'Mr.Yogan Gandhi R' },
    ]),
    // Page 6: BATCH 2020-2024, II/7 (Section A), AY2023-24 ODD. Advisor: Ms.Malathi S
    mkClass('CSE II/7-A (2020-24 \u00b7 Odd)', 'CSE', 0, 'Ms.Malathi S', [
      { code: 'MG8591', name: 'Principles of Management', hours: 6, faculty: 'Mr.D.Arivukkarasu' },
      { code: 'CS8792', name: 'Cryptography and Network Security', hours: 6, faculty: 'Mrs.V.Priya' },
      { code: 'CS8791', name: 'Cloud Computing', hours: 6, faculty: 'Mrs.S.Kalaivani' },
      { code: 'OME753', name: 'System Engineering (OE2)', hours: 6, faculty: 'Mrs.S.Malathi' },
      { code: 'GE8074', name: 'Human Rights (PE)', hours: 4, faculty: 'Mr.Purshothaman.G' },
      { code: 'CS8711', name: 'Cloud Computing Laboratory', hours: 2, faculty: 'Mrs.S.Kalaivani', isLab: true, block: 2, labRoom: 'Lab 1' },
      { code: 'IT8761', name: 'Security Laboratory', hours: 2, faculty: 'Mrs.V.Priya', isLab: true, block: 2, labRoom: 'Lab 2' },
    ]),
    // Page 7: BATCH 2022-2026, II/3 (Section B), AY2023-24 ODD. Advisor: Ms.Shanmugavalli H
    mkClass('CSE II/3-B (2022-26 \u00b7 Odd)', 'CSE', 0, 'Ms.Shanmugavalli H', [
      { code: 'MA3354', name: 'Discrete Mathematics', hours: 6, faculty: 'Mr.Mani' },
      { code: 'CS3352', name: 'Digital System Design and Computer', hours: 8, faculty: 'Ms.Shanmugavalli H' },
      { code: 'CS3353', name: 'Foundations of Data Science', hours: 5, faculty: 'Ms.Edith Esther E' },
      { code: 'CS3351', name: 'Data Structures', hours: 5, faculty: 'Ms.Shanmugavalli H' },
      { code: 'CS3391', name: 'Object Oriented Programming', hours: 5, faculty: 'Ms.Aarthi V' },
      { code: 'CS3361', name: 'Data Structures Lab', hours: 3, faculty: 'Mr.Yogan Gandhi R', isLab: true, block: 3, labRoom: 'Lab 1' },
      { code: 'CS3381', name: 'Object Oriented Programming Lab', hours: 3, faculty: 'Ms.Aarthi V', isLab: true, block: 3, labRoom: 'Lab 2' },
      { code: 'CS3362', name: 'Data Science Lab', hours: 3, faculty: 'Ms.Shanmugavalli H', isLab: true, block: 3, labRoom: 'Lab 3' },
      { code: 'GE3361', name: 'Professional Development', hours: 2, faculty: 'Dr.Kamal N' },
    ]),
    // Page 8: BATCH 2021-2025, II/5 (Section B), AY2023-24 ODD. Advisor: Ms.Malathi S
    mkClass('CSE II/5-B (2021-25 \u00b7 Odd)', 'CSE', 0, 'Ms.Malathi S', [
      { code: 'CS3591', name: 'Computer Networks', hours: 7, faculty: 'Ms.Malathi S' },
      { code: 'CS3501', name: 'Compiler Design', hours: 7, faculty: 'Mr.Yogan Gandhi R' },
      { code: 'CCS366', name: 'Software Testing and Automation (PE2)', hours: 7, faculty: 'Dr.Kamal N' },
      { code: 'CB3491', name: 'Cryptography and Cyber Security', hours: 5, faculty: 'Ms.V.Priya' },
      { code: 'CS3551', name: 'Distributed Computing', hours: 5, faculty: 'Ms.Kalaivani S' },
      { code: 'CCS346', name: 'Exploratory Data Analysis (PE1)', hours: 7, faculty: 'Ms.Edith Esther E' },
      { code: 'MX3084', name: 'Disaster Risk Reduction and Management', hours: 3, faculty: 'Mr.Yogan Gandhi R' },
    ]),
    // Page 9: BATCH 2020-2024, II/7 (Section B), AY2023-24 ODD. Advisor: Ms.Malathi S
    mkClass('CSE II/7-B (2020-24 \u00b7 Odd)', 'CSE', 0, 'Ms.Malathi S', [
      { code: 'MG8591', name: 'Principles of Management', hours: 6, faculty: 'Mr.D.Arivukkarasu' },
      { code: 'CS8792', name: 'Cryptography and Network Security', hours: 7, faculty: 'Mrs.V.Priya' },
      { code: 'CS8791', name: 'Cloud Computing', hours: 7, faculty: 'Mrs.S.Kalaivani' },
      { code: 'OME753', name: 'System Engineering (OE2)', hours: 6, faculty: 'Mrs.S.Malathi' },
      { code: 'GE8074', name: 'Human Rights (PE)', hours: 4, faculty: 'Mr.Purshothaman.G' },
      { code: 'CS8711', name: 'Cloud Computing Laboratory', hours: 2, faculty: 'Mrs.S.Kalaivani', isLab: true, block: 2, labRoom: 'Lab 1' },
      { code: 'IT8761', name: 'Security Laboratory', hours: 2, faculty: 'Mrs.V.Priya', isLab: true, block: 2, labRoom: 'Lab 2' },
    ]),
    // Page 10: BATCH 2023-2027, II/4 "CSE A", AY2024-25 EVEN. Advisor: Ms.Shanmugavalli H
    mkClass("CSE II/4-A (2023-27 \u00b7 Even)", 'CSE', 0, 'Ms.Shanmugavalli H', [
      { code: 'CS3452', name: 'Theory of Computation', hours: 6, faculty: 'Ms.Priya V' },
      { code: 'CS3491', name: 'Artificial Intelligence & Machine Learning', hours: 7, faculty: 'Ms.Edith Esther E' },
      { code: 'CS3492', name: 'Database Management Systems', hours: 5, faculty: 'Ms.Shanmugavalli H' },
      { code: 'CS3401', name: 'Algorithm', hours: 7, faculty: 'Ms.Nagambika V S' },
      { code: 'CS3451', name: 'Introduction to Operating Systems', hours: 5, faculty: 'Ms.Malathi S' },
      { code: 'GE3451', name: 'Environmental Sciences and Sustainability', hours: 3, faculty: 'Ms.Aarthi V' },
      { code: 'CS3461', name: 'Operating Systems Laboratory', hours: 2, faculty: 'Mr.Vinayagam T A', isLab: true, block: 2, labRoom: 'Lab 1' },
      { code: 'CS3481', name: 'Database Management Systems Laboratory', hours: 2, faculty: 'Ms.Shanmugavalli H', isLab: true, block: 2, labRoom: 'Lab 2' },
    ]),
    // Page 11: BATCH 2023-2027, II/4 "CSE B", AY2024-25 EVEN. Advisor: Ms.V S Nagambika
    mkClass("CSE II/4-B (2023-27 \u00b7 Even)", 'CSE', 0, 'Ms.V S Nagambika', [
      { code: 'CS3452', name: 'Theory of Computation', hours: 6, faculty: 'Mr.Vinayagam T A' },
      { code: 'CS3491', name: 'Artificial Intelligence & Machine Learning', hours: 7, faculty: 'Ms.Edith Esther E' },
      { code: 'CS3492', name: 'Database Management Systems', hours: 5, faculty: 'Ms.Shanmugavalli H' },
      { code: 'CS3401', name: 'Algorithm', hours: 7, faculty: 'Ms.V S Nagambika' },
      { code: 'CS3451', name: 'Introduction to Operating Systems', hours: 5, faculty: 'Ms.Sundhari M' },
      { code: 'GE3451', name: 'Environmental Sciences and Sustainability', hours: 3, faculty: 'Dr.Sarathi' },
      { code: 'CS3461', name: 'Operating Systems Laboratory', hours: 2, faculty: 'Ms.Saritha Pusuleti', isLab: true, block: 2, labRoom: 'Lab 1' },
      { code: 'CS3481', name: 'Database Management Systems Laboratory', hours: 2, faculty: 'Ms.Kalaivani S', isLab: true, block: 2, labRoom: 'Lab 2' },
    ]),
    // Page 12: BATCH 2022-2026, III/6, AY2024-25 EVEN. Advisor: Ms.V S Nagambika
    mkClass('CSE III/6 (2022-26 \u00b7 Even)', 'CSE', 0, 'Ms.V S Nagambika', [
      { code: 'CCS356', name: 'Object Oriented Software Engineering', hours: 7, faculty: 'Dr.Kamal N' },
      { code: 'CS3691', name: 'Embedded System & IOT', hours: 7, faculty: 'Ms.Saritha Pusuleti' },
      { code: 'OBT351', name: 'Food, Nutrition and Health', hours: 4, faculty: 'Ms.Malathi S' },
      { code: 'MX3089', name: 'Industrial Safety', hours: 3, faculty: 'Mr.Vinayagam T A' },
      { code: 'CCS341', name: 'Data Warehousing', hours: 5, faculty: 'Ms.Aarthi V' },
      { code: 'CCS375', name: 'Web Technologies', hours: 5, faculty: 'Ms.Sundhari M' },
      { code: 'CCS370', name: 'UI & UX Design (PE-V)', hours: 5, faculty: 'Ms.Aarthi V' },
      { code: 'CCS345', name: 'Ethics and AI', hours: 5, faculty: 'Mr.Abdul Kareem D' },
    ]),
    // Page 13: BATCH 2022-2026, IV/8, AY2024-25 EVEN. Advisor: Ms.V S Nagambika
    mkClass('CSE IV/8 (2022-26 \u00b7 Even) \u2014 Project', 'CSE', 0, 'Ms.V S Nagambika', [
      { code: 'CS3811', name: 'Project Work / Internship', hours: 20, faculty: 'Dr.Kamal N' },
    ]),
  ];
}

/**
 * One sample class per remaining department (AIDS, ECE, EEE, MBA, IT,
 * BME, S&H), so "Load sample data -> All departments" demonstrates a
 * real multi-department run. A few faculty names (e.g. Dr. Vijayalakshmi
 * A for Maths, Dr. Nagarajan R for Communication Skills) are deliberately
 * reused across departments, the same way real faculty float between
 * departments at the college - the generator keeps every one of them
 * clash-free across the whole combined timetable, not just within one
 * department.
 */
function otherDeptPresets() {
  return [
    mkClass('II AIDS - A (Sem 3)', 'AIDS', 1, 'Class Advisor', [
      { code: 'MA24303', name: 'Discrete Mathematics', hours: 5, faculty: 'Dr. Vijayalakshmi A' },
      { code: 'AD24301', name: 'Machine Learning Fundamentals', hours: 4, faculty: 'Dr. Bala Subramanian K' },
      { code: 'AD24302', name: 'Python for Data Science', hours: 4, faculty: 'Ms. Revathi S' },
      { code: 'AD24303', name: 'Probability and Statistics', hours: 3, faculty: 'Ms. Padmapriya V' },
      { code: 'CSECS', name: 'Communication Skills', hours: 1, faculty: 'Dr. Nagarajan R', block: 1 },
      { code: 'AD24304L', name: 'Machine Learning Lab', hours: 4, faculty: 'Dr. Bala Subramanian K', isLab: true, block: 4, labRoom: 'Lab 2' },
      { code: 'AD24305L', name: 'Python Lab', hours: 3, faculty: 'Ms. Revathi S', isLab: true, block: 3, labRoom: 'Lab 4' },
    ]),
    mkClass('II ECE - A (Sem 3)', 'ECE', 1, 'Class Advisor', [
      { code: 'MA24303', name: 'Discrete Mathematics', hours: 5, faculty: 'Mr. Sudhakar P K' },
      { code: 'EC24301', name: 'Electronic Devices and Circuits', hours: 4, faculty: 'Dr. Ramesh Babu T' },
      { code: 'EC24302', name: 'Signals and Systems', hours: 4, faculty: 'Ms. Geetha R' },
      { code: 'EC24303', name: 'Computer Organisation and Digital Principles', hours: 3, faculty: 'Ms. Sindhubarathy B' },
      { code: 'CSECS', name: 'Communication Skills', hours: 1, faculty: 'Dr. Nagarajan R', block: 1 },
      { code: 'EC24304L', name: 'Electronic Devices Lab', hours: 4, faculty: 'Dr. Ramesh Babu T', isLab: true, block: 4, labRoom: 'Lab 1' },
      { code: 'EC24305L', name: 'Digital Electronics Lab', hours: 3, faculty: 'Ms. Geetha R', isLab: true, block: 3, labRoom: 'Lab 3' },
    ]),
    mkClass('II EEE - A (Sem 3)', 'EEE', 1, 'Class Advisor', [
      { code: 'MA24303', name: 'Discrete Mathematics', hours: 5, faculty: 'Dr. Vijayalakshmi A' },
      { code: 'EE24301', name: 'Electrical Circuit Analysis', hours: 4, faculty: 'Mr. Karthikeyan S' },
      { code: 'EE24302', name: 'Electromagnetic Theory', hours: 4, faculty: 'Ms. Lakshmi Priya N' },
      { code: 'EE24303', name: 'Electrical Machines - I', hours: 3, faculty: 'Mr. Balaji R' },
      { code: 'CSECS', name: 'Communication Skills', hours: 1, faculty: 'Dr. Nagarajan R', block: 1 },
      { code: 'EE24304L', name: 'Electrical Circuits Lab', hours: 4, faculty: 'Mr. Karthikeyan S', isLab: true, block: 4, labRoom: 'Lab 3' },
      { code: 'EE24305L', name: 'Electrical Machines Lab', hours: 3, faculty: 'Mr. Balaji R', isLab: true, block: 3, labRoom: 'Lab 1' },
    ]),
    mkClass('I MBA - A (Sem 1)', 'MBA', 1, 'Class Advisor', [
      { code: 'MG24101', name: 'Principles of Management', hours: 4, faculty: 'Dr. Gurumoorthi S K' },
      { code: 'MG24102', name: 'Managerial Economics', hours: 4, faculty: 'Ms. Durga D' },
      { code: 'MG24103', name: 'Financial Accounting', hours: 4, faculty: 'Mr. Prasad M' },
      { code: 'MG24104', name: 'Business Statistics', hours: 3, faculty: 'Ms. Padmapriya V' },
      { code: 'CSECS', name: 'Communication Skills', hours: 1, faculty: 'Dr. Nagarajan R', block: 1 },
      { code: 'MG24105L', name: 'Business Statistics Lab', hours: 3, faculty: 'Ms. Padmapriya V', isLab: true, block: 3, labRoom: 'Lab 2' },
    ]),
    mkClass('II IT - A (Sem 3)', 'IT', 1, 'Class Advisor', [
      { code: 'MA24303', name: 'Discrete Mathematics', hours: 5, faculty: 'Mr. Sudhakar P K' },
      { code: 'IT24301', name: 'Data Structures and Algorithms', hours: 4, faculty: 'Ms. Jayalakshmi P' },
      { code: 'IT24302', name: 'Web Technology', hours: 4, faculty: 'Ms. Aarthi V' },
      { code: 'IT24303', name: 'Computer Networks', hours: 3, faculty: 'Dr. Anitha R' },
      { code: 'CSECS', name: 'Communication Skills', hours: 1, faculty: 'Dr. Nagarajan R', block: 1 },
      { code: 'IT24304L', name: 'Data Structures Lab', hours: 4, faculty: 'Ms. Jayalakshmi P', isLab: true, block: 4, labRoom: 'Lab 4' },
      { code: 'IT24305L', name: 'Web Technology Lab', hours: 3, faculty: 'Ms. Aarthi V', isLab: true, block: 3, labRoom: 'Lab 2' },
    ]),
    mkClass('II BME - A (Sem 3)', 'BME', 1, 'Class Advisor', [
      { code: 'MA24303', name: 'Discrete Mathematics', hours: 5, faculty: 'Dr. Vijayalakshmi A' },
      { code: 'BM24301', name: 'Human Anatomy and Physiology', hours: 4, faculty: 'Dr. Kamal N' },
      { code: 'BM24302', name: 'Biomedical Instrumentation', hours: 4, faculty: 'Ms. Shivagami S' },
      { code: 'EC24303', name: 'Computer Organisation and Digital Principles', hours: 3, faculty: 'Ms. Sindhubarathy B' },
      { code: 'CSECS', name: 'Communication Skills', hours: 1, faculty: 'Dr. Nagarajan R', block: 1 },
      { code: 'BM24303L', name: 'Biomedical Instrumentation Lab', hours: 4, faculty: 'Ms. Shivagami S', isLab: true, block: 4, labRoom: 'Lab 1' },
    ]),
    mkClass('I S&H - A (Common)', 'S&H', 0, '', [
      { code: 'MA24101', name: 'Engineering Mathematics - I', hours: 5, faculty: 'Dr. Vijayalakshmi A' },
      { code: 'PH24101', name: 'Engineering Physics', hours: 4, faculty: 'Dr. Meena V' },
      { code: 'CY24101', name: 'Engineering Chemistry', hours: 4, faculty: 'Ms. Vanathi S' },
      { code: 'CSECS', name: 'Communication Skills', hours: 3, faculty: 'Dr. Nagarajan R' },
      { code: 'PH24102L', name: 'Physics Lab', hours: 3, faculty: 'Dr. Meena V', isLab: true, block: 3, labRoom: 'Lab 3' },
    ]),
  ];
}

/** Named, individually-loadable sample presets shown in the "Load sample data" menu.
 * Only the two combined "load everything at once" presets are kept here -
 * per-class and per-department single presets were deliberately removed
 * from this dropdown (the underlying data in grtClassPresets()/
 * otherDeptPresets() still exists and still powers these two, it's just
 * not individually selectable anymore). */
export function samplePresets() {
  const others = otherDeptPresets();
  return [
    { key: 'cse-all', label: 'GRT · CSE dept (all 13 classes)', build: () => withClasses(grtClassPresets()) },
    // Splits the same 13 real classes by which semester they actually run
    // in - Odd (Aug-Dec) vs Even (Jan-May) - since classes from different
    // semesters never really share a timetable at the same time. Loading
    // one of these two instead of "all 13 classes" avoids the false
    // faculty-clash shortfalls that show up when Odd- and Even-semester
    // classes (which share some of the same teachers) are forced into one
    // combined week together.
    { key: 'cse-even', label: 'GRT · CSE dept \u2014 Even semester classes only', build: () => withClasses(grtClassPresets().filter(c => c.name.includes('Even'))) },
    { key: 'cse-odd', label: 'GRT · CSE dept \u2014 Odd semester classes only', build: () => withClasses(grtClassPresets().filter(c => c.name.includes('Odd'))) },
    { key: 'all-depts', label: '\u2605 All 8 departments (multi-dept demo)', build: () => withClasses([...grtClassPresets(), ...others]) },
  ];
}

function withClasses(classes) {
  const cfg = defaultConfig();
  cfg.maxPerDay = 2; // these real datasets use double periods for some subjects
  cfg.classes = classes;
  return cfg;
}
