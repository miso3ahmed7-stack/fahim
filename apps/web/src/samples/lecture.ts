import type { Lecture, Subject } from './types.ts';

/** Written for the prototype. It is not taken from any real lecture. */
export const sampleLecture: Lecture = {
  id: 'sample',
  title: 'Stress urinary incontinence',
  subject: "Women's Health",
  slides: [
    { number: 3, title: 'Definition', lines: [
      { id: '3.1', text: 'SUI: involuntary leakage of urine on effort, coughing or sneezing' },
      { id: '3.2', text: 'No urge before the leakage' },
    ] },
    { number: 4, title: 'Mechanism', lines: [
      { id: '4.1', text: '↑ intra-abdominal pressure → bladder pressure exceeds urethral closure pressure' },
      { id: '4.2', text: 'Weak pelvic floor → poor urethral support' },
      { id: '4.3', text: 'Risk factors: vaginal delivery, obesity, chronic cough' },
    ] },
    { number: 7, title: 'Physiotherapy', lines: [
      { id: '7.1', text: 'First line: pelvic floor muscle training (PFMT) for at least 3 months' },
      { id: '7.2', text: 'The knack: contract the pelvic floor just before a cough' },
    ] },
  ],
  sections: [
    { id: 'what', title: 'يعني إيه SUI؟', slides: [3], points: [
      { id: 'p1', title: 'تسريب مع المجهود، من غير رغبة', kind: 'memorise', lines: ['3.1', '3.2'], body: [
        'الـ**SUI** يعني البول بينزل غصب عن المريضة لما ضغط البطن يعلى فجأة: كحة، عطس، أو شيل حاجة تقيلة.',
        'الكلمة اللي بتفرّق هنا هي ==No urge==. المريضة مبتحسش إنها عايزة تدخل الحمام قبلها. لو حست برغبة قوية ومفاجئة، ده نوع تاني اسمه urge incontinence.',
      ] },
    ] },
    { id: 'why', title: 'ليه بيحصل؟', slides: [4], points: [
      { id: 'p2', title: 'سباق بين ضغطين', kind: 'understand', lines: ['4.1'], body: [
        'فيه ضغط بيزق البول لبره، وهو ضغط المثانة. وفيه ضغط بيقفل الـurethra. طول ما القفل أقوى، مفيش تسريب.',
        'الكحة بترفع ضغط البطن فجأة، فضغط المثانة يعلى معاه. لو ==عدّى ضغط قفل الـurethra==، البول ينزل.',
      ] },
      { id: 'p3', title: 'دور الـpelvic floor', kind: 'understand', lines: ['4.2'], body: [
        'تخيّل خرطوم مياه على الأرض. لو دست عليه وتحته أرض ناشفة، بيتقفل. لو تحته إسفنجة، بيغطس ومبيتقفلش.',
        'الـpelvic floor هي الأرض دي. لما تضعف، الـurethra مبتلاقيش حاجة تتسند عليها وقت الكحة.',
      ], extra: { origin: 'outside', text: 'التشبيه بالخرطوم معروف باسم hammock theory. السلايد مذكرهوش.' } },
      { id: 'p4', title: 'مين معرّض أكتر؟', kind: 'memorise', lines: ['4.3'], body: [
        'تلات عوامل: ==الولادة الطبيعية== بتمط العضلات، ==السمنة== بتزوّد الضغط طول الوقت، و==الكحة المزمنة== بتكرر الضغط المفاجئ.',
      ] },
    ] },
    { id: 'treat', title: 'العلاج الطبيعي بيعمل إيه؟', slides: [7], points: [
      { id: 'p5', title: 'PFMT هو البداية', kind: 'memorise', lines: ['7.1'], body: [
        'تمرين عضلات الـpelvic floor هو أول خطوة في العلاج، ولمدة ==3 شهور على الأقل==.',
        'المدة دي مش رقم عشوائي: العضلة محتاجة أسابيع عشان تقوى وتكبر، مش أيام.',
      ], extra: { origin: 'inferred', text: 'سبب المدة استنتاج من طبيعة تقوية العضلات، والسلايد كاتب الرقم بس.' } },
      { id: 'p6', title: 'The knack', kind: 'understand', lines: ['7.2'], body: [
        'المريضة تقبض العضلة ==قبل الكحة على طول==. كده القفل يبقى جاهز قبل ما الضغط يوصل.',
      ] },
    ] },
  ],
  relations: [
    { from: 'Weak pelvic floor', verb: 'بيقلل', to: 'Urethral support', line: '4.2', origin: 'lecture', why: 'العضلة هي السطح اللي الـurethra بتتسند عليه.' },
    { from: '↑ Intra-abdominal pressure', verb: 'بيسبب', to: 'Leakage', line: '4.1', origin: 'lecture', why: 'لما ضغط المثانة يعدّي ضغط قفل الـurethra.' },
    { from: 'PFMT', verb: 'بيعالج', to: 'Weak pelvic floor', line: '7.1', origin: 'inferred', why: 'التمرين بيقوّي نفس العضلة اللي ضعفها سبب المشكلة.' },
    { from: 'SUI', verb: 'عكس', to: 'Urge incontinence', line: '3.2', origin: 'inferred', why: 'الأولى من غير رغبة، والتانية برغبة قوية قبلها.' },
  ],
  dialogue: [
    { speaker: 'explainer', seconds: 6, text: 'تعالى نبدأ بموقف: واحدة بتكح، وفجأة نزل منها نقط بول. تفتكر المشكلة فين؟' },
    { speaker: 'student', seconds: 4, text: 'أكيد في المثانة، صح؟ يعني مليانة زيادة؟' },
    { speaker: 'explainer', seconds: 8, text: 'ده أول حاجة بتيجي في بال أي حد. بس المثانة هنا سليمة. المشكلة في القفل نفسه، اللي هو الـurethra.' },
    { speaker: 'student', seconds: 5, text: 'طب والكحة دخلها إيه؟ ما هي بتكح من صدرها!' },
    { speaker: 'explainer', seconds: 9, text: 'سؤال حلو. الكحة بترفع ضغط البطن كله مرة واحدة، والضغط ده بينزل على المثانة. لو القفل ضعيف، البول يعدّي.' },
    { speaker: 'student', seconds: 6, text: 'آه، يعني لو قويت العضلة اللي تحت، القفل يستحمل؟' },
    { speaker: 'explainer', seconds: 8, text: 'بالظبط، وده الـPFMT. وفيه حيلة كمان اسمها the knack: تقبض العضلة قبل ما تكح على طول.' },
  ],
  questions: [
    { id: 'q1', skill: 'فهم', line: '4.1', text: 'During a cough, leakage in SUI occurs when:', answer: 2, options: ['Detrusor contraction exceeds bladder capacity', 'Urethral closure pressure exceeds bladder pressure', 'Bladder pressure exceeds urethral closure pressure', 'Intra-abdominal pressure falls below bladder pressure'], why: 'الكحة بترفع ضغط البطن، فضغط المثانة يعلى. لما يعدّي ضغط القفل يحصل التسريب. لو القفل هو الأقوى، مفيش تسريب، وده الاختيار اللي بيلخبط.' },
    { id: 'q2', skill: 'مقارنة', line: '3.2', text: 'Which finding best separates SUI from urge incontinence?', answer: 0, options: ['No urge before the leakage', 'Leakage of a small volume', 'Previous vaginal delivery', 'Weak pelvic floor muscles'], why: 'غياب الرغبة هو اللي بيفرّق. باقي الاختيارات ممكن تظهر مع SUI، بس مش هي الفرق اللي في التعريف.' },
    { id: 'q3', skill: 'تطبيق', line: '7.2', text: 'A patient leaks only when sneezing. Which instruction applies the knack?', answer: 1, options: ['Contract the pelvic floor just after the sneeze', 'Contract the pelvic floor just before the sneeze', 'Hold the breath during the sneeze', 'Empty the bladder every 30 minutes'], why: 'الفكرة إن القفل يبقى جاهز قبل ما الضغط يوصل. القبض بعد العطسة متأخر.' },
  ],
  summary: [
    'SUI: تسريب مع المجهود ==من غير urge==.',
    'السبب: ضغط المثانة بيعدّي ==ضغط قفل الـurethra==، غالبًا عشان الـpelvic floor ضعيفة.',
    'عوامل الخطر: vaginal delivery، obesity، chronic cough.',
    'العلاج الأول: ==PFMT لمدة 3 شهور على الأقل==، ومعاه the knack قبل الكحة.',
  ],
};

export const sampleSubjects: Subject[] = [
  { id: 'wh', name: "Women's Health", daysToExam: 12, lectures: 13, understood: 5 },
  { id: 'ph', name: 'Pharmacology', daysToExam: 16, lectures: 10, understood: 2 },
  { id: 'pa', name: 'Pathology', daysToExam: 18, lectures: 10, understood: 0 },
];
