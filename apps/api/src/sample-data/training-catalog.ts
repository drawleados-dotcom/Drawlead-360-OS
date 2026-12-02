/**
 * Training & Coaching OS sample catalogue: for each of the 12 subcategories,
 * five courses / programs (the first three are the subcategory's flagship
 * programs), five trainers and the kind of learners it serves. All names,
 * numbers and links are fictional.
 */
export type Mode = 'ONLINE' | 'OFFLINE' | 'HYBRID';

export interface CourseSpec {
  name: string;
  category: string;
  mode: Mode;
  format?: 'GROUP' | 'INDIVIDUAL';
  level: string;
  weeks: number;
  hours: number;
  sessions: number;
  fee: number;
  admission: number;
  prereq: string;
  objectives: string[];
  /** "Module title: lesson; lesson; lesson" */
  modules: string[];
  trainer: string;
  packages?: [name: string, sessions: number, price: number][];
}

/** [name, role, employment, qualifications, specialisations, years, sessionRate, monthlySalary] */
export type TrainerSpec = [string, string, 'FULL_TIME' | 'PART_TIME' | 'VISITING' | 'FREELANCE', string, string[], number, number, number];

export interface SubSpec {
  short: string;
  courses: CourseSpec[];
  trainers: TrainerSpec[];
  education: string[];
  occupations: string[];
  objectives: string[];
  /** Guardian details for school-age learners. */
  minors?: boolean;
}

export const TEAM: [name: string, role: string, phone: string, email: string][] = [
  ['Kavitha Raman', 'Academy Coordinator', '+91 98401 55001', 'kavitha.raman@brightpath.example'],
  ['Arun Prakash', 'Admissions Counsellor', '+91 98401 55002', 'arun.prakash@brightpath.example'],
  ['Deepa Suresh', 'Accounts Executive', '+91 98401 55003', 'deepa.suresh@brightpath.example'],
];

export const CATALOG: Record<string, SubSpec> = {
  'business-training-coach': {
    short: 'Business Coaching',
    courses: [
      { name: 'Business Growth Coaching', category: 'Coaching', mode: 'HYBRID', level: 'Advanced', weeks: 12, hours: 36, sessions: 12, fee: 45000, admission: 2000, prereq: 'Running a business for at least one year', objectives: ['Build a 12-month growth plan', 'Identify the most profitable customer segments', 'Run a weekly KPI review with the team'], modules: ['Business diagnosis: Business health check; Vision and 3-year goals; SWOT for your company', 'Customers & revenue: Ideal customer profile; Pricing for profit; Sales pipeline basics', 'Operations & team: Delegation and SOPs; Hiring the first managers; Cash-flow discipline', 'Growth roadmap: 90-day sprints; KPI dashboard; Accountability reviews'], trainer: 'Certified business coach with 10+ years running or advising SMEs', packages: [['Quarterly review pack', 4, 16000]] },
      { name: 'Entrepreneurship Training', category: 'Foundation', mode: 'OFFLINE', level: 'Beginner', weeks: 8, hours: 32, sessions: 16, fee: 18000, admission: 1000, prereq: 'None: open to aspiring founders', objectives: ['Validate a business idea with real customers', 'Write a lean business plan', 'Pitch confidently to lenders and investors'], modules: ['Idea validation: Problem interviews; Market sizing; MVP thinking', 'Business model: Lean canvas; Unit economics; Company structures in India', 'Funding & launch: MSME schemes and bank loans; Pitch deck; Launch checklist'], trainer: 'Founder-mentor with startup incubation experience' },
      { name: 'Business Strategy', category: 'Professional', mode: 'ONLINE', level: 'Intermediate', weeks: 6, hours: 18, sessions: 6, fee: 24000, admission: 1000, prereq: 'Owner or senior manager role', objectives: ['Analyse competition with proven frameworks', 'Choose where to play and how to win', 'Turn strategy into a one-page plan'], modules: ['Strategic analysis: Five forces; Value chain; Competitor mapping', 'Strategic choices: Positioning; Blue-ocean moves; Growth options matrix', 'Execution: OKRs; Strategy reviews; Communicating the plan'], trainer: 'MBA with strategy consulting background' },
      { name: 'Financial Management for SMEs', category: 'Professional', mode: 'HYBRID', level: 'Intermediate', weeks: 6, hours: 24, sessions: 8, fee: 15000, admission: 500, prereq: 'Basic bookkeeping knowledge', objectives: ['Read a P&L and balance sheet', 'Forecast cash flow for 12 months', 'Plan GST and working capital'], modules: ['Financial statements: P&L; Balance sheet; Ratios that matter', 'Cash & working capital: Cash-flow forecast; Receivables control; Inventory days', 'Compliance & funding: GST basics; Bank credit; Budgeting'], trainer: 'Chartered accountant who works with small businesses' },
      { name: 'Family Business Succession Workshop', category: 'Workshop', mode: 'OFFLINE', level: 'Advanced', weeks: 2, hours: 12, sessions: 4, fee: 22000, admission: 0, prereq: 'Family business owners and next-generation leaders', objectives: ['Agree a family constitution', 'Plan roles for the next generation', 'Set up a governance calendar'], modules: ['Family & business: Values; Roles; Conflict resolution', 'Succession plan: Readiness check; Transition timeline; Governance'], trainer: 'Family-business advisor' },
    ],
    trainers: [
      ['Ramesh Venkataraman', 'Lead Business Coach', 'FULL_TIME', 'MBA (IIM-B), ICF PCC', ['Growth strategy', 'SME coaching'], 18, 0, 95000],
      ['Shalini Iyer', 'Senior Trainer', 'FULL_TIME', 'MBA, Certified Management Consultant', ['Entrepreneurship', 'Business models'], 11, 0, 72000],
      ['Karthik Sundar', 'Trainer', 'PART_TIME', 'CA, B.Com', ['SME finance', 'GST'], 8, 2200, 0],
      ['Dr. Meenakshi Raghavan', 'Visiting Faculty', 'VISITING', 'PhD (Strategy)', ['Business strategy', 'Family business'], 22, 6000, 0],
      ['Vivek Anand', 'Freelance Coach', 'FREELANCE', 'Startup founder, mentor at a TBI', ['Pitching', 'Fundraising'], 9, 3500, 0],
    ],
    education: ['B.Com', 'BBA', 'B.E. (Mechanical)', 'MBA', 'Diploma in Business Management'],
    occupations: ['Owner, textile trading firm', 'Co-founder, D2C snacks brand', 'Director, logistics company', 'Owner, interior design studio', 'Managing partner, CA firm'],
    objectives: ['Double revenue in two years without burning out', 'Build a second line of managers', 'Get the business investor-ready', 'Fix cash-flow gaps', 'Launch a new product line'],
  },
  'communication-coach': {
    short: 'Communication Coaching',
    courses: [
      { name: 'Public Speaking', category: 'Professional', mode: 'OFFLINE', level: 'Beginner', weeks: 6, hours: 18, sessions: 12, fee: 12000, admission: 500, prereq: 'None', objectives: ['Overcome stage fear', 'Structure a five-minute talk', 'Use voice and body language with purpose'], modules: ['Stage presence: Handling nervousness; Posture and eye contact; Voice warm-ups', 'Speech craft: Openings that hook; Story structure; Strong closings', 'Live practice: Impromptu speaking; Recorded speeches; Peer feedback'], trainer: 'Toastmasters DTM or certified speaking coach' },
      { name: 'Presentation Skills', category: 'Professional', mode: 'HYBRID', level: 'Intermediate', weeks: 4, hours: 16, sessions: 8, fee: 14500, admission: 500, prereq: 'Some experience presenting at work', objectives: ['Design clear slides', 'Present data persuasively', 'Handle tough questions'], modules: ['Message first: Audience analysis; Key-message pyramid; Storyboarding', 'Slides that work: Visual hierarchy; Charts and data; Less text', 'Delivery: Rehearsal techniques; Q&A handling; Virtual presentations'], trainer: 'Corporate presentation coach' },
      { name: 'Professional Communication', category: 'Foundation', mode: 'ONLINE', level: 'Beginner', weeks: 6, hours: 18, sessions: 12, fee: 9500, admission: 0, prereq: 'Basic spoken English', objectives: ['Write clear emails', 'Speak confidently in meetings', 'Give and receive feedback'], modules: ['Workplace writing: Email etiquette; Reports and minutes; Chat tone', 'Meetings & calls: Speaking up; Running a meeting; Phone and video calls', 'Interpersonal: Active listening; Feedback models; Difficult conversations'], trainer: 'Soft-skills trainer with corporate experience' },
      { name: 'Voice & Accent Training', category: 'Advanced', mode: 'HYBRID', level: 'Intermediate', weeks: 4, hours: 12, sessions: 8, fee: 11000, admission: 500, prereq: 'Intermediate English', objectives: ['Neutralise strong mother-tongue influence', 'Improve pronunciation and stress', 'Speak at a clear pace'], modules: ['Sounds: Vowels and consonants; Problem sounds; Minimal pairs', 'Rhythm: Word stress; Sentence stress; Intonation'], trainer: 'Certified voice and accent trainer' },
      { name: 'Executive Storytelling (1:1)', category: 'Coaching', mode: 'ONLINE', format: 'INDIVIDUAL', level: 'Advanced', weeks: 8, hours: 8, sessions: 8, fee: 32000, admission: 0, prereq: 'Senior professionals', objectives: ['Build a personal story bank', 'Tell stories that drive decisions', 'Use stories in town halls'], modules: ['Story bank: Finding stories; Story structure; Practice'], trainer: 'Executive communication coach', packages: [['4-session starter', 4, 18000]] },
    ],
    trainers: [
      ['Anitha Krishnan', 'Lead Communication Coach', 'FULL_TIME', 'MA English, Toastmasters DTM', ['Public speaking', 'Storytelling'], 14, 0, 78000],
      ['Joseph Daniel', 'Senior Trainer', 'FULL_TIME', 'MBA, Certified Soft Skills Trainer', ['Presentation skills', 'Business writing'], 10, 0, 64000],
      ['Priyanka Menon', 'Trainer', 'PART_TIME', 'MA Mass Communication', ['Voice & accent', 'Meetings'], 6, 1800, 0],
      ['Rajiv Bhaskar', 'Visiting Faculty', 'VISITING', 'Former news anchor', ['Media training', 'Voice'], 20, 5000, 0],
      ['Nandini Gopal', 'Freelance Coach', 'FREELANCE', 'ICF ACC, Communication coach', ['Executive presence'], 9, 3000, 0],
    ],
    education: ['B.E. (CSE)', 'B.Sc. Physics', 'MBA', 'B.A. English', 'B.Com'],
    occupations: ['Software engineer', 'Sales manager', 'HR executive', 'Bank relationship manager', 'Final-year engineering student'],
    objectives: ['Speak without fear at team meetings', 'Lead client presentations', 'Prepare for a promotion panel', 'Improve clarity on calls', 'Build confidence for interviews'],
  },
  'educational-facility': {
    short: 'Educational Facility',
    courses: [
      { name: 'Academic Foundation Program', category: 'Foundation', mode: 'OFFLINE', level: 'Beginner', weeks: 24, hours: 96, sessions: 48, fee: 36000, admission: 3000, prereq: 'Students of Class 8 to 10', objectives: ['Strengthen Maths and Science fundamentals', 'Build study habits and time discipline', 'Improve school exam scores'], modules: ['Mathematics: Algebra; Geometry; Data handling', 'Science: Physics concepts; Chemistry basics; Biology essentials', 'Study skills: Note making; Revision cycles; Exam strategy'], trainer: 'Graduate teachers with B.Ed. and 5+ years in school teaching' },
      { name: 'STEM Workshop', category: 'Workshop', mode: 'OFFLINE', level: 'Beginner', weeks: 4, hours: 16, sessions: 8, fee: 6500, admission: 500, prereq: 'Students of Class 5 to 9', objectives: ['Build simple robots and circuits', 'Learn block coding', 'Think like an engineer'], modules: ['Electronics: Circuits; Sensors; Arduino basics', 'Coding: Block coding; Loops and logic; Mini game', 'Build: Line-follower robot; Science fair project'], trainer: 'STEM educator with robotics lab experience' },
      { name: 'Skill Development', category: 'Professional', mode: 'HYBRID', level: 'Beginner', weeks: 12, hours: 48, sessions: 24, fee: 15000, admission: 1000, prereq: 'Age 17+', objectives: ['Learn workplace digital skills', 'Communicate professionally', 'Become job-ready'], modules: ['Digital skills: MS Office; Email and cloud tools; Typing', 'Workplace: Communication; Teamwork; Etiquette', 'Job readiness: Resume; Mock interviews; Internship project'], trainer: 'Certified skills trainer (NSDC)' },
      { name: 'Olympiad Preparation', category: 'Advanced', mode: 'HYBRID', level: 'Advanced', weeks: 12, hours: 36, sessions: 24, fee: 12000, admission: 500, prereq: 'Strong school Maths and Science', objectives: ['Solve Olympiad-level problems', 'Improve speed and accuracy', 'Prepare for NSO / IMO'], modules: ['Problem solving: Number theory; Logical reasoning; Science puzzles', 'Practice: Timed tests; Past papers; Error analysis'], trainer: 'Olympiad mentor' },
      { name: 'Summer Science Camp', category: 'Workshop', mode: 'OFFLINE', level: 'Beginner', weeks: 2, hours: 20, sessions: 10, fee: 4500, admission: 0, prereq: 'Class 4 to 8', objectives: ['Hands-on experiments', 'Curiosity and teamwork', 'Present a project'], modules: ['Experiments: Chemistry fun; Physics toys; Nature walk'], trainer: 'Science educator' },
    ],
    trainers: [
      ['Lakshmi Narayanan', 'Head of Academics', 'FULL_TIME', 'M.Sc. Mathematics, B.Ed.', ['Mathematics', 'Curriculum design'], 19, 0, 82000],
      ['Suresh Kumar', 'Senior Science Teacher', 'FULL_TIME', 'M.Sc. Physics, B.Ed.', ['Physics', 'Chemistry'], 13, 0, 61000],
      ['Divya Ramesh', 'STEM Instructor', 'PART_TIME', 'B.E. (ECE)', ['Robotics', 'Coding'], 5, 1500, 0],
      ['Prof. Gopalan Iyer', 'Visiting Faculty', 'VISITING', 'PhD Chemistry (retd. professor)', ['Chemistry', 'Olympiads'], 30, 3500, 0],
      ['Farah Sheikh', 'Freelance Trainer', 'FREELANCE', 'NSDC certified trainer', ['Employability skills'], 7, 1800, 0],
    ],
    education: ['Class 8 (CBSE)', 'Class 9 (State Board)', 'Class 10 (CBSE)', 'Class 12 (State Board)', 'B.Sc. (1st year)'],
    occupations: ['Student', 'Student', 'Student', 'Student', 'Job seeker'],
    objectives: ['Score above 90% in board exams', 'Clear concepts in Maths', 'Build a science fair project', 'Get job-ready', 'Prepare for Olympiads'],
    minors: true,
  },
  'education-services-tutor': {
    short: 'Tuition & Tutoring',
    courses: [
      { name: 'Mathematics Tuition', category: 'Tuition', mode: 'OFFLINE', level: 'Intermediate', weeks: 36, hours: 108, sessions: 72, fee: 24000, admission: 1000, prereq: 'Class 9 to 12 students', objectives: ['Master the board syllabus chapter by chapter', 'Score 90+ in Mathematics', 'Build speed for competitive exams'], modules: ['Algebra: Polynomials; Quadratic equations; Progressions', 'Geometry & trigonometry: Triangles; Circles; Trigonometric identities', 'Calculus & statistics: Limits; Derivatives; Probability'], trainer: 'M.Sc. Mathematics with board-exam coaching experience' },
      { name: 'Science Tuition', category: 'Tuition', mode: 'HYBRID', level: 'Intermediate', weeks: 36, hours: 108, sessions: 72, fee: 26000, admission: 1000, prereq: 'Class 9 to 12 students', objectives: ['Understand Physics, Chemistry and Biology concepts', 'Write board answers that score', 'Do practicals with confidence'], modules: ['Physics: Motion; Electricity; Optics', 'Chemistry: Chemical reactions; Periodic table; Carbon compounds', 'Biology: Life processes; Heredity; Environment'], trainer: 'Subject teachers with B.Ed.' },
      { name: 'Exam Preparation', category: 'Exam prep', mode: 'ONLINE', level: 'Advanced', weeks: 12, hours: 60, sessions: 30, fee: 18000, admission: 500, prereq: 'Class 10 or 12, board exam this year', objectives: ['Revise the full syllabus in 12 weeks', 'Practise with timed mock papers', 'Fix weak chapters'], modules: ['Revision plan: Syllabus map; Weak-chapter list; Daily targets', 'Mock tests: Full papers; Section tests; Analysis', 'Exam craft: Time management; Answer presentation; Stress control'], trainer: 'Experienced board-exam evaluators' },
      { name: 'NEET Foundation (Biology)', category: 'Exam prep', mode: 'HYBRID', level: 'Advanced', weeks: 24, hours: 96, sessions: 48, fee: 32000, admission: 1500, prereq: 'Class 11 or 12 (Biology)', objectives: ['Build NCERT Biology mastery', 'Solve MCQs quickly', 'Track progress with weekly tests'], modules: ['Botany: Plant physiology; Genetics; Ecology', 'Zoology: Human physiology; Evolution; Biotechnology'], trainer: 'NEET Biology faculty' },
      { name: 'One-to-one Home Tutoring', category: 'Tuition', mode: 'OFFLINE', format: 'INDIVIDUAL', level: 'Intermediate', weeks: 12, hours: 24, sessions: 24, fee: 21600, admission: 0, prereq: 'Any class', objectives: ['Personal attention on weak areas', 'Homework support', 'Monthly progress report to parents'], modules: ['Personal plan: Diagnostic test; Weekly plan; Parent review'], trainer: 'Experienced home tutor', packages: [['8-class pack', 8, 7200], ['16-class pack', 16, 13600]] },
    ],
    trainers: [
      ['Venkatesh Subramanian', 'Lead Maths Tutor', 'FULL_TIME', 'M.Sc. Mathematics, B.Ed.', ['Board Maths', 'JEE Maths'], 16, 0, 70000],
      ['Revathi Shankar', 'Science Tutor', 'FULL_TIME', 'M.Sc. Chemistry, B.Ed.', ['Chemistry', 'Physics'], 12, 0, 58000],
      ['Harini Balaji', 'Biology Tutor', 'PART_TIME', 'M.Sc. Zoology', ['Biology', 'NEET'], 7, 1200, 0],
      ['Dr. Prakash Rao', 'Visiting Faculty', 'VISITING', 'PhD Physics', ['Physics', 'Exam strategy'], 24, 3000, 0],
      ['Aishwarya Mohan', 'Freelance Tutor', 'FREELANCE', 'B.Tech, home tutor', ['Maths', 'Science'], 5, 900, 0],
    ],
    education: ['Class 9 (CBSE)', 'Class 10 (CBSE)', 'Class 10 (State Board)', 'Class 11 (CBSE)', 'Class 12 (State Board)'],
    occupations: ['Student', 'Student', 'Student', 'Student', 'Student'],
    objectives: ['Score 95% in board Maths', 'Clear doubts in Physics numericals', 'Prepare for NEET along with school', 'Improve from 60% to 80%', 'Finish revision before pre-boards'],
    minors: true,
  },
  'language-teaching': {
    short: 'Language School',
    courses: [
      { name: 'Spoken English', category: 'Foundation', mode: 'HYBRID', level: 'Beginner', weeks: 12, hours: 48, sessions: 36, fee: 9500, admission: 500, prereq: 'Basic reading of English', objectives: ['Speak fluently in daily situations', 'Use correct grammar while speaking', 'Build vocabulary of 1,500 words'], modules: ['Basics: Sentence patterns; Tenses in use; Everyday vocabulary', 'Conversations: Introductions; Phone calls; Shopping and travel', 'Fluency: Group discussions; Role plays; Storytelling'], trainer: 'CELTA / TESOL certified English trainer' },
      { name: 'French Language', category: 'Foreign language', mode: 'OFFLINE', level: 'Beginner', weeks: 16, hours: 64, sessions: 32, fee: 16500, admission: 1000, prereq: 'None (DELF A1 track)', objectives: ['Reach CEFR A1 level', 'Hold simple conversations in French', 'Prepare for the DELF A1 exam'], modules: ['Bonjour: Alphabet and sounds; Greetings; Numbers', 'Daily life: Family; Food and shopping; Time and dates', 'Exam prep: Listening; Reading; Speaking test practice'], trainer: 'DALF C1 certified French teacher' },
      { name: 'Business English', category: 'Professional', mode: 'ONLINE', level: 'Intermediate', weeks: 8, hours: 24, sessions: 16, fee: 12500, admission: 500, prereq: 'Intermediate spoken English', objectives: ['Write professional emails', 'Speak confidently in meetings', 'Negotiate and present in English'], modules: ['Writing: Emails; Reports; Proposals', 'Speaking: Meetings; Presentations; Negotiations', 'Workplace: Small talk; Cross-cultural communication; Phone English'], trainer: 'Business English (BEC) trainer' },
      { name: 'IELTS Preparation', category: 'Exam prep', mode: 'HYBRID', level: 'Advanced', weeks: 8, hours: 40, sessions: 20, fee: 15000, admission: 500, prereq: 'Upper-intermediate English', objectives: ['Target band 7+', 'Master all four modules', 'Practise with full mock tests'], modules: ['Listening & reading: Question types; Skimming; Timing', 'Writing & speaking: Task 1 and 2; Cue cards; Mock interviews'], trainer: 'IELTS trainer with band 8.5' },
      { name: 'German A1', category: 'Foreign language', mode: 'ONLINE', level: 'Beginner', weeks: 12, hours: 60, sessions: 30, fee: 18000, admission: 1000, prereq: 'None', objectives: ['Reach CEFR A1', 'Basic conversations', 'Goethe A1 exam readiness'], modules: ['Grundlagen: Sounds; Greetings; Numbers', 'Alltag: Family; Shopping; Appointments'], trainer: 'Goethe-certified German trainer' },
    ],
    trainers: [
      ['Priya Raman', 'Lead Language Trainer', 'FULL_TIME', 'MA English, CELTA', ['Spoken English', 'IELTS'], 13, 0, 68000],
      ['Claire Fernandes', 'French Trainer', 'FULL_TIME', 'MA French, DALF C1', ['French', 'DELF prep'], 9, 0, 62000],
      ['Mohammed Rizwan', 'Trainer', 'PART_TIME', 'BA English, TESOL', ['Business English', 'Phonetics'], 6, 1500, 0],
      ['Dr. Anjali Deshpande', 'Visiting Faculty', 'VISITING', 'PhD Linguistics', ['Linguistics', 'Accent training'], 21, 4500, 0],
      ['Stefan Weber', 'Freelance Trainer', 'FREELANCE', 'Goethe-Zertifikat C2', ['German'], 8, 2500, 0],
    ],
    education: ['B.E. (ECE)', 'B.Sc. Nursing', 'BBA', 'Class 12', 'M.Com'],
    occupations: ['IT support engineer', 'Staff nurse', 'Customer service executive', 'College student', 'Accountant'],
    objectives: ['Speak English confidently at work', 'Clear DELF A1 for a study plan in France', 'Get IELTS band 7 for Canada', 'Write better client emails', 'Prepare for an overseas nursing job'],
  },
  'leadership-coach': {
    short: 'Leadership Coaching',
    courses: [
      { name: 'Executive Leadership', category: 'Coaching', mode: 'HYBRID', level: 'Advanced', weeks: 16, hours: 32, sessions: 16, fee: 85000, admission: 0, prereq: 'Senior managers and CXOs', objectives: ['Lead with a clear vision', 'Build a high-trust senior team', 'Lead change with confidence'], modules: ['Self-leadership: 360 feedback; Values and purpose; Leadership brand', 'Leading others: Trust; Coaching conversations; Delegation', 'Leading change: Change models; Stakeholder alignment; Resilience'], trainer: 'ICF MCC executive coach with CXO coaching experience', packages: [['Leadership 360 + 6 sessions', 6, 48000]] },
      { name: 'Team Leadership', category: 'Professional', mode: 'OFFLINE', level: 'Intermediate', weeks: 8, hours: 24, sessions: 8, fee: 28000, admission: 1000, prereq: 'People managers with 2+ direct reports', objectives: ['Run effective one-on-ones', 'Give feedback that improves performance', 'Handle conflict in the team'], modules: ['First-time manager: Role shift; One-on-ones; Setting expectations', 'Performance: Feedback; Recognition; Underperformance', 'Team health: Conflict; Motivation; Team rituals'], trainer: 'Leadership trainer with corporate L&D experience' },
      { name: 'Decision-Making Skills', category: 'Workshop', mode: 'ONLINE', level: 'Intermediate', weeks: 4, hours: 12, sessions: 4, fee: 16000, admission: 0, prereq: 'Managers and team leads', objectives: ['Use structured decision frameworks', 'Reduce bias in decisions', 'Decide faster under uncertainty'], modules: ['Frameworks: Decision matrix; Pre-mortem; Reversible vs irreversible', 'Bias & data: Cognitive biases; Data-informed decisions; Group decisions'], trainer: 'Organisational psychologist' },
      { name: 'Women in Leadership Circle', category: 'Coaching', mode: 'HYBRID', level: 'Intermediate', weeks: 12, hours: 18, sessions: 6, fee: 30000, admission: 0, prereq: 'Women managers', objectives: ['Build executive presence', 'Negotiate for growth', 'Grow a sponsor network'], modules: ['Presence: Voice; Visibility; Personal brand', 'Growth: Negotiation; Sponsorship; Career plan'], trainer: 'Leadership coach' },
      { name: 'Leadership Off-site Program', category: 'Workshop', mode: 'OFFLINE', level: 'Advanced', weeks: 1, hours: 16, sessions: 2, fee: 120000, admission: 0, prereq: 'Corporate leadership teams', objectives: ['Align on strategy', 'Build team trust', 'Agree a 90-day plan'], modules: ['Off-site: Strategy alignment; Trust labs; Action plan'], trainer: 'Senior facilitator' },
    ],
    trainers: [
      ['Dr. Sanjay Mehta', 'Lead Executive Coach', 'FULL_TIME', 'PhD OB, ICF MCC', ['Executive coaching', 'Change leadership'], 24, 0, 120000],
      ['Rekha Pillai', 'Leadership Coach', 'FULL_TIME', 'MBA (HR), ICF PCC', ['Team leadership', 'Women in leadership'], 15, 0, 85000],
      ['Arvind Sharma', 'Facilitator', 'PART_TIME', 'MA Psychology', ['Decision making', 'Team effectiveness'], 9, 3000, 0],
      ['Col. (Retd.) Natarajan', 'Visiting Faculty', 'VISITING', 'Indian Army veteran', ['Leading under pressure'], 30, 8000, 0],
      ['Tara Joseph', 'Freelance Coach', 'FREELANCE', 'ICF ACC', ['First-time managers'], 7, 4000, 0],
    ],
    education: ['MBA', 'B.Tech', 'CA', 'M.Sc. Statistics', 'B.E. (Civil)'],
    occupations: ['VP Engineering', 'Regional sales head', 'Plant manager', 'Product manager', 'Finance controller'],
    objectives: ['Step up from manager to leader of managers', 'Build trust in a newly merged team', 'Prepare for the CEO succession pool', 'Handle conflict between senior leads', 'Lead a culture change programme'],
  },
  'learning-centre': {
    short: 'Learning Centre',
    courses: [
      { name: 'Computer Fundamentals', category: 'Foundation', mode: 'OFFLINE', level: 'Beginner', weeks: 8, hours: 40, sessions: 24, fee: 6500, admission: 500, prereq: 'None', objectives: ['Use Windows and the internet safely', 'Work with Word, Excel and PowerPoint', 'Type 30 words per minute'], modules: ['Basics: Computer parts; Windows; Files and folders', 'Office tools: Word; Excel; PowerPoint', 'Internet: Email; Online safety; Digital payments'], trainer: 'Computer instructor with MS Office certification' },
      { name: 'Personality Development', category: 'Professional', mode: 'HYBRID', level: 'Beginner', weeks: 6, hours: 24, sessions: 12, fee: 8500, admission: 500, prereq: 'Age 16+', objectives: ['Build self-confidence', 'Improve grooming and etiquette', 'Communicate with impact'], modules: ['Self: Self-awareness; Confidence; Goal setting', 'Image: Grooming; Body language; Etiquette', 'Expression: Public speaking; Group discussion; Teamwork'], trainer: 'Soft-skills and personality development trainer' },
      { name: 'Career Readiness', category: 'Professional', mode: 'HYBRID', level: 'Beginner', weeks: 6, hours: 30, sessions: 15, fee: 10500, admission: 500, prereq: 'Final-year students and fresh graduates', objectives: ['Write a strong resume', 'Crack aptitude tests', 'Do well in interviews'], modules: ['Career plan: Interests and strengths; Job roles; LinkedIn', 'Aptitude: Quantitative; Logical; Verbal', 'Interviews: HR round; Technical basics; Mock interviews'], trainer: 'Placement trainer' },
      { name: 'Tally Prime with GST', category: 'Professional', mode: 'OFFLINE', level: 'Intermediate', weeks: 8, hours: 40, sessions: 20, fee: 9000, admission: 500, prereq: 'Commerce background', objectives: ['Maintain books in Tally Prime', 'File GST returns', 'Prepare payroll'], modules: ['Accounting: Ledgers; Vouchers; Reports', 'GST & payroll: GST setup; Returns; Payroll'], trainer: 'Tally certified trainer' },
      { name: 'Advanced Excel', category: 'Advanced', mode: 'ONLINE', level: 'Advanced', weeks: 4, hours: 16, sessions: 8, fee: 5500, admission: 0, prereq: 'Basic Excel', objectives: ['Pivot tables', 'Lookups', 'Dashboards'], modules: ['Analysis: Lookups; Pivot tables; Charts', 'Automation: Macros intro; Dashboards'], trainer: 'Excel trainer' },
    ],
    trainers: [
      ['Senthil Kumar', 'Centre Head & Lead Trainer', 'FULL_TIME', 'MCA, MOS Expert', ['Computer fundamentals', 'Excel'], 14, 0, 60000],
      ['Gayathri Mohan', 'Senior Trainer', 'FULL_TIME', 'MBA, Certified Soft Skills Trainer', ['Personality development', 'Career readiness'], 10, 0, 52000],
      ['Bala Murugan', 'Trainer', 'PART_TIME', 'B.Com, Tally Certified', ['Tally', 'GST'], 6, 1000, 0],
      ['Shruti Agarwal', 'Visiting Faculty', 'VISITING', 'HR head, campus recruiter', ['Interviews', 'Resume building'], 16, 3000, 0],
      ['Imran Basha', 'Freelance Trainer', 'FREELANCE', 'Aptitude trainer', ['Quantitative aptitude'], 8, 1500, 0],
    ],
    education: ['Class 12', 'B.Com (final year)', 'B.Sc. Computer Science', 'B.A. Economics', 'Diploma (EEE)'],
    occupations: ['College student', 'Homemaker returning to work', 'Fresh graduate', 'Shop assistant', 'Retired bank officer'],
    objectives: ['Get a first office job', 'Use computers for my own business', 'Crack campus placements', 'Become confident in interviews', 'Learn Excel for work'],
  },
  'life-coach': {
    short: 'Life Coaching',
    courses: [
      { name: 'Personal Development', category: 'Coaching', mode: 'HYBRID', level: 'Beginner', weeks: 8, hours: 16, sessions: 8, fee: 18000, admission: 0, prereq: 'None', objectives: ['Understand your strengths and values', 'Build habits that stick', 'Create a personal vision'], modules: ['Know yourself: Strengths; Values; Life wheel', 'Habits: Habit loops; Routines; Tracking', 'Vision: Vision board; Annual goals; Review rhythm'], trainer: 'ICF-certified life coach' },
      { name: 'Goal Setting', category: 'Workshop', mode: 'ONLINE', level: 'Beginner', weeks: 4, hours: 8, sessions: 4, fee: 7500, admission: 0, prereq: 'None', objectives: ['Set clear SMART goals', 'Break goals into weekly actions', 'Stay accountable'], modules: ['Clarity: Life areas; SMART goals; Priorities', 'Action: Weekly planning; Accountability partner; Reviews'], trainer: 'Certified goal-setting coach' },
      { name: 'Time Management', category: 'Workshop', mode: 'OFFLINE', level: 'Beginner', weeks: 4, hours: 8, sessions: 4, fee: 6500, admission: 0, prereq: 'None', objectives: ['Plan your week in 30 minutes', 'Beat procrastination', 'Protect deep-work time'], modules: ['Planning: Weekly plan; Time audit; Eisenhower matrix', 'Focus: Procrastination; Deep work; Digital boundaries'], trainer: 'Productivity coach' },
      { name: 'Stress & Resilience Coaching', category: 'Coaching', mode: 'ONLINE', format: 'INDIVIDUAL', level: 'Intermediate', weeks: 8, hours: 8, sessions: 8, fee: 24000, admission: 0, prereq: 'None', objectives: ['Recognise stress triggers', 'Build a resilience toolkit', 'Restore work-life balance'], modules: ['Resilience: Triggers; Mindfulness; Boundaries'], trainer: 'Life coach with wellbeing certification', packages: [['4-session pack', 4, 12500]] },
      { name: 'Relationship & Life Balance Workshop', category: 'Workshop', mode: 'OFFLINE', level: 'Beginner', weeks: 1, hours: 6, sessions: 2, fee: 4500, admission: 0, prereq: 'None', objectives: ['Communicate needs clearly', 'Balance roles at home and work', 'Plan quality time'], modules: ['Balance: Roles; Communication; Rituals'], trainer: 'Life coach' },
    ],
    trainers: [
      ['Malini Srinivasan', 'Lead Life Coach', 'FULL_TIME', 'MA Psychology, ICF PCC', ['Personal development', 'Habits'], 15, 0, 70000],
      ['Ashwin Raj', 'Life Coach', 'FULL_TIME', 'ICF ACC, NLP Practitioner', ['Goal setting', 'Productivity'], 8, 0, 55000],
      ['Sneha Varghese', 'Coach', 'PART_TIME', 'MSc Counselling Psychology', ['Stress & resilience'], 6, 2000, 0],
      ['Swami Prakashananda', 'Visiting Faculty', 'VISITING', 'Meditation teacher', ['Mindfulness'], 25, 4000, 0],
      ['Rohini Nair', 'Freelance Coach', 'FREELANCE', 'ICF ACC', ['Relationships', 'Life balance'], 6, 2500, 0],
    ],
    education: ['B.Tech', 'MBA', 'B.A. Psychology', 'M.Sc. Nursing', 'B.Com'],
    occupations: ['Software architect', 'Homemaker', 'Entrepreneur', 'Doctor (resident)', 'Bank officer'],
    objectives: ['Find clarity after a career break', 'Stop procrastinating on my startup idea', 'Balance a demanding job and family', 'Build a morning routine', 'Manage anxiety before big decisions'],
  },
  'management-coach': {
    short: 'Management Coaching',
    courses: [
      { name: 'Project Management', category: 'Professional', mode: 'HYBRID', level: 'Intermediate', weeks: 8, hours: 35, sessions: 16, fee: 22000, admission: 1000, prereq: 'Graduates with 2+ years of work experience', objectives: ['Plan and schedule projects', 'Manage risk, scope and stakeholders', 'Prepare for the PMP / CAPM exam'], modules: ['Initiation & planning: Charter; WBS; Schedule and budget', 'Execution & control: Earned value; Risk register; Change control', 'Agile & exam prep: Scrum basics; Hybrid projects; Mock exam'], trainer: 'PMP-certified project manager (PMI REP)' },
      { name: 'People Management', category: 'Professional', mode: 'OFFLINE', level: 'Intermediate', weeks: 6, hours: 24, sessions: 12, fee: 19500, admission: 1000, prereq: 'New and mid-level managers', objectives: ['Hire and onboard well', 'Set goals and review performance', 'Coach and retain good people'], modules: ['Hiring: Job design; Interviews; Onboarding', 'Performance: Goal setting; Reviews; PIPs', 'Engagement: Coaching; Recognition; Retention'], trainer: 'HR leader with people-management coaching experience' },
      { name: 'Operations Management', category: 'Professional', mode: 'ONLINE', level: 'Intermediate', weeks: 8, hours: 32, sessions: 16, fee: 21000, admission: 1000, prereq: 'Supervisors and operations staff', objectives: ['Map and improve processes', 'Apply Lean and Six Sigma basics', 'Track operations KPIs'], modules: ['Processes: Process mapping; Bottlenecks; SOPs', 'Lean & quality: 5S; Kaizen; Six Sigma Yellow Belt', 'Control: KPIs; Capacity planning; Inventory basics'], trainer: 'Six Sigma Black Belt with plant experience' },
      { name: 'Agile Scrum Master', category: 'Advanced', mode: 'ONLINE', level: 'Advanced', weeks: 3, hours: 16, sessions: 6, fee: 18500, admission: 500, prereq: 'Team leads in software or product teams', objectives: ['Run Scrum events', 'Coach a Scrum team', 'PSM I exam readiness'], modules: ['Scrum: Roles; Events; Artifacts', 'Coaching: Facilitation; Metrics; Scaling'], trainer: 'Certified Scrum trainer' },
      { name: 'Manager 1:1 Coaching', category: 'Coaching', mode: 'ONLINE', format: 'INDIVIDUAL', level: 'Intermediate', weeks: 12, hours: 12, sessions: 12, fee: 42000, admission: 0, prereq: 'Managers', objectives: ['Personal development plan', 'Weekly accountability', 'Solve real team issues'], modules: ['Coaching: Goals; Weekly sessions; Review'], trainer: 'Management coach', packages: [['6-session pack', 6, 22000]] },
    ],
    trainers: [
      ['Raghunathan Krishnamurthy', 'Lead Management Trainer', 'FULL_TIME', 'MBA, PMP, PMI-ACP', ['Project management', 'Agile'], 20, 0, 98000],
      ['Bhavani Shankar', 'Senior Trainer', 'FULL_TIME', 'MBA (HR), SHRM-CP', ['People management', 'Performance'], 12, 0, 74000],
      ['Naveen Chandran', 'Trainer', 'PART_TIME', 'B.E. (Production), Six Sigma Black Belt', ['Lean', 'Operations'], 10, 2500, 0],
      ['Usha Ramachandran', 'Visiting Faculty', 'VISITING', 'Former COO, manufacturing', ['Operations strategy'], 28, 6500, 0],
      ['Kevin D’Souza', 'Freelance Trainer', 'FREELANCE', 'Certified Scrum Trainer', ['Scrum', 'Kanban'], 9, 3500, 0],
    ],
    education: ['B.E. (Mechanical)', 'MBA', 'B.Tech (IT)', 'M.Com', 'B.Sc. Chemistry'],
    occupations: ['Project lead, IT services', 'Production supervisor', 'Team manager, BPO', 'Operations executive, logistics', 'Site engineer'],
    objectives: ['Clear PMP this year', 'Manage my first team well', 'Cut process delays in the plant', 'Move into a programme manager role', 'Lead a Lean initiative'],
  },
  'online-training': {
    short: 'Online Academy',
    courses: [
      { name: 'Web Development', category: 'Technology', mode: 'ONLINE', level: 'Beginner', weeks: 16, hours: 96, sessions: 48, fee: 35000, admission: 1500, prereq: 'Comfort with computers; no coding needed', objectives: ['Build responsive websites with HTML, CSS and JavaScript', 'Create React front-ends', 'Deploy a portfolio project'], modules: ['Web basics: HTML5; CSS and Flexbox; Responsive design', 'JavaScript: Fundamentals; DOM; Fetch and APIs', 'React & deployment: Components; State; Deploying to the cloud'], trainer: 'Full-stack developer with teaching experience' },
      { name: 'Digital Marketing', category: 'Marketing', mode: 'ONLINE', level: 'Beginner', weeks: 12, hours: 60, sessions: 30, fee: 28000, admission: 1000, prereq: 'Graduates and business owners', objectives: ['Run Google and Meta ad campaigns', 'Grow traffic with SEO and content', 'Measure results in GA4'], modules: ['Foundations: Marketing funnel; Personas; Content plan', 'Channels: SEO; Google Ads; Social media ads', 'Analytics: GA4; Conversion tracking; Reporting'], trainer: 'Google Ads and Meta certified marketer' },
      { name: 'Online Professional Skills', category: 'Professional', mode: 'ONLINE', level: 'Beginner', weeks: 6, hours: 24, sessions: 12, fee: 8500, admission: 0, prereq: 'None', objectives: ['Work productively with remote tools', 'Communicate well online', 'Manage time while working from home'], modules: ['Remote tools: Google Workspace; Slack and Teams; Trello', 'Online communication: Email; Video calls; Async updates', 'Self-management: Time blocking; Focus; Well-being'], trainer: 'Remote-work and productivity trainer' },
      { name: 'Data Analytics with Python', category: 'Technology', mode: 'ONLINE', level: 'Intermediate', weeks: 12, hours: 72, sessions: 36, fee: 32000, admission: 1500, prereq: 'Basic maths and Excel', objectives: ['Clean and analyse data with pandas', 'Visualise insights', 'Build a capstone dashboard'], modules: ['Python: Basics; pandas; NumPy', 'Analysis: Cleaning; EDA; Visualisation', 'Capstone: SQL; Dashboard; Presentation'], trainer: 'Data analyst trainer' },
      { name: 'UI/UX Design Essentials', category: 'Design', mode: 'ONLINE', level: 'Beginner', weeks: 8, hours: 40, sessions: 16, fee: 22000, admission: 1000, prereq: 'None', objectives: ['Research users', 'Design in Figma', 'Build a case study'], modules: ['UX: Research; Personas; Journeys', 'UI: Figma; Components; Prototypes'], trainer: 'Product designer' },
    ],
    trainers: [
      ['Arjun Natarajan', 'Lead Instructor (Tech)', 'FULL_TIME', 'B.Tech CSE, AWS Certified Developer', ['JavaScript', 'React'], 11, 0, 90000],
      ['Pooja Venkat', 'Marketing Instructor', 'FULL_TIME', 'MBA (Marketing), Google Ads certified', ['SEO', 'Performance marketing'], 9, 0, 70000],
      ['Siddharth Rao', 'Instructor', 'PART_TIME', 'M.Sc. Data Science', ['Python', 'Analytics'], 6, 2000, 0],
      ['Neha Kapoor', 'Visiting Faculty', 'VISITING', 'Design lead at a product company', ['UI/UX', 'Figma'], 12, 5000, 0],
      ['Rahul Menon', 'Freelance Instructor', 'FREELANCE', 'Remote team coach', ['Remote productivity'], 7, 1800, 0],
    ],
    education: ['B.Sc. Mathematics', 'B.Com', 'B.E. (Mechanical)', 'BCA', 'MBA'],
    occupations: ['Career switcher (from mechanical)', 'Small business owner', 'Fresh graduate', 'Content writer', 'Sales executive'],
    objectives: ['Switch to a web developer job', 'Run ads for my own boutique', 'Land a remote job', 'Build a data portfolio', 'Freelance as a designer'],
  },
  'sales-training-coach': {
    short: 'Sales Training',
    courses: [
      { name: 'Sales Fundamentals', category: 'Foundation', mode: 'OFFLINE', level: 'Beginner', weeks: 4, hours: 20, sessions: 8, fee: 12000, admission: 500, prereq: 'New sales executives', objectives: ['Understand the sales process end to end', 'Prospect and qualify leads', 'Close with confidence'], modules: ['Sales process: Prospecting; Qualification (BANT); Discovery calls', 'Selling: Value pitch; Objection handling; Closing', 'Discipline: CRM habits; Follow-ups; Daily targets'], trainer: 'Sales trainer with 10+ years in B2B and retail sales' },
      { name: 'Negotiation Skills', category: 'Professional', mode: 'HYBRID', level: 'Intermediate', weeks: 3, hours: 12, sessions: 6, fee: 15000, admission: 0, prereq: 'Sales and purchase professionals', objectives: ['Prepare a negotiation plan', 'Protect margins under pressure', 'Reach win-win agreements'], modules: ['Preparation: BATNA; Anchors; Concession plan', 'At the table: Tactics; Reading the other side; Closing the deal'], trainer: 'Negotiation coach (Harvard PON alumnus)' },
      { name: 'Customer Relationship Management', category: 'Professional', mode: 'ONLINE', level: 'Intermediate', weeks: 4, hours: 16, sessions: 8, fee: 13500, admission: 500, prereq: 'Account managers and sales staff', objectives: ['Build long-term customer relationships', 'Use a CRM to manage accounts', 'Grow repeat and referral business'], modules: ['Relationships: Customer journey; Trust; Service recovery', 'CRM in practice: Account plans; Pipeline hygiene; Forecasting', 'Growth: Upselling; Referrals; Key account management'], trainer: 'Key account manager turned trainer' },
      { name: 'Inside Sales & Telecalling', category: 'Foundation', mode: 'ONLINE', level: 'Beginner', weeks: 2, hours: 10, sessions: 5, fee: 6000, admission: 0, prereq: 'Telecallers', objectives: ['Open calls well', 'Qualify quickly', 'Book appointments'], modules: ['Calling: Scripts; Openers; Objections', 'Conversion: Qualification; Appointment setting'], trainer: 'Inside sales coach' },
      { name: 'Sales Leadership Coaching', category: 'Coaching', mode: 'HYBRID', format: 'INDIVIDUAL', level: 'Advanced', weeks: 12, hours: 12, sessions: 12, fee: 54000, admission: 0, prereq: 'Sales managers', objectives: ['Coach reps weekly', 'Run pipeline reviews', 'Hit team quota'], modules: ['Leadership: Coaching reps; Pipeline reviews; Incentives'], trainer: 'Sales leadership coach' },
    ],
    trainers: [
      ['Manoj Pillai', 'Lead Sales Trainer', 'FULL_TIME', 'MBA (Marketing)', ['B2B selling', 'Sales process'], 17, 0, 85000],
      ['Kalpana Reddy', 'Senior Sales Coach', 'FULL_TIME', 'MBA, Certified Sales Professional', ['CRM', 'Key accounts'], 12, 0, 70000],
      ['Dinesh Babu', 'Trainer', 'PART_TIME', 'BBA', ['Telecalling', 'Retail sales'], 8, 1500, 0],
      ['Vikram Sethi', 'Visiting Faculty', 'VISITING', 'Former national sales head', ['Negotiation', 'Sales leadership'], 25, 7000, 0],
      ['Sowmya Iyengar', 'Freelance Coach', 'FREELANCE', 'ICF ACC', ['Sales coaching'], 8, 3000, 0],
    ],
    education: ['BBA', 'B.Com', 'MBA (Marketing)', 'B.Sc.', 'Diploma in Retail'],
    occupations: ['Sales executive, real estate', 'Medical representative', 'Inside sales, SaaS', 'Showroom manager', 'Insurance advisor'],
    objectives: ['Hit 120% of monthly target', 'Handle price objections better', 'Move into key account management', 'Build a referral pipeline', 'Become a team leader'],
  },
  other: {
    short: 'Career & Custom Training',
    courses: [
      { name: 'Career Coaching', category: 'Coaching', mode: 'HYBRID', level: 'Intermediate', weeks: 6, hours: 12, sessions: 6, fee: 15000, admission: 0, prereq: 'Students and working professionals', objectives: ['Choose a career direction with clarity', 'Build a 12-month career plan', 'Present yourself well online'], modules: ['Discovery: Interests and aptitude; Values; Career options', 'Planning: Skill gaps; Learning plan; Networking', 'Branding: Resume; LinkedIn; Personal pitch'], trainer: 'Certified career coach (GCDF)' },
      { name: 'Interview Preparation', category: 'Workshop', mode: 'ONLINE', level: 'Beginner', weeks: 2, hours: 10, sessions: 5, fee: 5500, admission: 0, prereq: 'Job seekers', objectives: ['Answer common questions with STAR stories', 'Handle technical and HR rounds', 'Negotiate the offer'], modules: ['Preparation: Research; STAR stories; Questions to ask', 'Practice: Mock HR interview; Group discussion; Offer negotiation'], trainer: 'HR interviewer and recruiter' },
      { name: 'Customized Training', category: 'Corporate', mode: 'HYBRID', level: 'Intermediate', weeks: 4, hours: 24, sessions: 8, fee: 60000, admission: 0, prereq: 'Designed for corporate teams', objectives: ['Address the team’s specific skill gaps', 'Practise on real workplace scenarios', 'Measure improvement after training'], modules: ['Needs analysis: Stakeholder interviews; Skill gap survey; Training design', 'Delivery: Workshops; Role plays; Action learning', 'Impact: Post-training assessment; Manager review; Report'], trainer: 'Senior corporate trainer' },
      { name: 'Campus to Corporate', category: 'Workshop', mode: 'OFFLINE', level: 'Beginner', weeks: 2, hours: 16, sessions: 4, fee: 4500, admission: 0, prereq: 'Final-year students', objectives: ['Workplace etiquette', 'Email basics', 'First 90 days plan'], modules: ['Transition: Etiquette; Communication; Expectations'], trainer: 'Corporate trainer' },
      { name: 'Train-the-Trainer', category: 'Professional', mode: 'OFFLINE', level: 'Advanced', weeks: 3, hours: 24, sessions: 6, fee: 25000, admission: 1000, prereq: 'Aspiring trainers', objectives: ['Design a session', 'Facilitate adults', 'Evaluate learning'], modules: ['Design: ADDIE; Objectives; Activities', 'Delivery: Facilitation; Engagement; Evaluation'], trainer: 'Master trainer' },
    ],
    trainers: [
      ['Dr. Kavya Sriram', 'Lead Career Coach', 'FULL_TIME', 'PhD Psychology, GCDF', ['Career planning', 'Psychometrics'], 16, 0, 75000],
      ['Hari Krishnan', 'Corporate Trainer', 'FULL_TIME', 'MBA, Certified Master Trainer', ['Custom programs', 'Train-the-trainer'], 14, 0, 72000],
      ['Ayesha Khan', 'Trainer', 'PART_TIME', 'MA HRM', ['Interview skills'], 6, 1500, 0],
      ['Rajesh Iyer', 'Visiting Faculty', 'VISITING', 'Talent acquisition head', ['Hiring', 'Offer negotiation'], 18, 4500, 0],
      ['Meera Joseph', 'Freelance Coach', 'FREELANCE', 'Career coach, ICF ACC', ['Career transitions'], 7, 2500, 0],
    ],
    education: ['B.E. (ECE)', 'B.A. Economics', 'MBA', 'B.Sc. Biotechnology', 'M.Com'],
    occupations: ['Final-year student', 'Software tester', 'Job seeker after a break', 'HR coordinator', 'Banking associate'],
    objectives: ['Decide between MBA and a job', 'Crack product company interviews', 'Restart my career after a break', 'Move from testing to development', 'Get a better-paying role'],
  },
};

export const FIRST_NAMES = [
  'Aditi', 'Rahul', 'Sneha', 'Vignesh', 'Divya', 'Karthik', 'Meera', 'Arjun', 'Pooja', 'Siddharth',
  'Nithya', 'Rohan', 'Kavya', 'Sanjay', 'Swathi', 'Ajay', 'Harini', 'Pranav', 'Janani', 'Manoj',
  'Ananya', 'Gokul', 'Lavanya', 'Suriya', 'Bhavya', 'Naveen', 'Keerthana', 'Ashwin', 'Ramya', 'Varun',
  'Yamini', 'Prakash', 'Shreya', 'Dinesh', 'Archana', 'Tarun', 'Monisha', 'Hemanth', 'Sangeetha', 'Vishal',
];
export const LAST_NAMES = [
  'Raman', 'Krishnan', 'Subramanian', 'Iyer', 'Natarajan', 'Pillai', 'Menon', 'Rao', 'Reddy', 'Sharma',
  'Balaji', 'Venkatesh', 'Shankar', 'Murugan', 'Joseph', 'Fernandes', 'Kumar', 'Nair', 'Srinivasan', 'Gopal',
  'Rajan', 'Chandran', 'Mohan', 'Prasad', 'Sundaram', 'Varghese', 'Thomas', 'Babu', 'Ramesh', 'Anand',
];
export const AREAS = ['Adyar', 'T. Nagar', 'Anna Nagar', 'Velachery', 'Mylapore', 'Tambaram', 'Porur', 'Thiruvanmiyur', 'Nungambakkam', 'Sholinganallur', 'Ashok Nagar', 'Perambur'];
export const COMPANIES = ['Zentrix Software Pvt Ltd', 'Coromandel Logistics', 'Marina Bay Hotels', 'Velan Textiles', 'Kaveri FinServ', 'Adyar Health Systems'];
export const SOURCES = ['Website', 'Walk-in', 'Referral', 'Instagram', 'Google Ads', 'WhatsApp', 'Education fair'];
