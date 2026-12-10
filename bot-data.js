/* AAI-E-MC2-S02-BOT01 · Practice Bot - Deep Practice in Your Arena
   Content bank. English only. Every text is a pair {en, gu} where gu repeats en, so one engine draws every message.
   All names, notices, jobs, rates, dates and figures are made up. Mapped criteria: PC 3.1 to 3.5.
   Node ID pattern: SCENE_INTENT_OUTCOME (for example R2W_MATCH_ASK). */
(function () {
  'use strict';
  function P(en) { return { en: en, gu: en }; }

  var D = {};
  D.schema = 'AAI-E-MC2-S02-BOT01';
  D.pc = 'PC 3.1 to 3.5';

  /* ---------- arenas ---------- */
  D.arenas = [
    { k: 'work',  c: 'W', icon: 'assets/icons/arena-work.svg',  n: P('Work or trade') },
    { k: 'study', c: 'S', icon: 'assets/icons/arena-study.svg', n: P('Study') },
    { k: 'life',  c: 'L', icon: 'assets/icons/arena-life.svg',  n: P('Life admin') }
  ];

  /* ---------- round names and intros ---------- */
  D.rounds = [
    { n: P('Pick the source'),
      intro: P('Every AI draft needs a named source to check it against. Pick the right one. Watch for old, informal or self-checked sources.') },
    { n: P('Spot what does not match'),
      intro: P('Compare an AI draft with its source, line by line. Tap the lines that do not match. Sometimes every line matches.') },
    { n: P('Do the sum yourself'),
      intro: P('Work out the number on paper. Type it in the box. Then decide what to do with the AI number.') },
    { n: P('Make the call'),
      intro: P('Read a verification record. Decide if the output is fit for use, fit after changes, or not fit.') }
  ];

  /* ---------- fixed option sets ---------- */
  D.decisions = [P('Fit for use'), P('Fit after my changes'), P('Not fit for use')];
  D.actWrong = [P('Use the AI number as it is.'), P('Replace it with my own number. Note the difference.'), P('Ask the AI to check its own number.')];
  D.actRight = [P('Keep it. My own sum matches.'), P('Change it to a different number.'), P('Ask the AI to check it again.')];

  /* ---------- questions ---------- */
  D.q = {
    source: P('Which source do you check this against?'),
    tap:    P('Tap every line that does not match the source. Then tap Check my picks. If every line matches, tap All lines match.'),
    num:    P('Work it out on paper. Type the true number.'),
    act:    P('What do you do with the AI number?'),
    decide: P('From this record, what is your decision?')
  };

  /* ---------- clues (shown after a first miss or on Hint; they never give the answer) ---------- */
  D.clue = {
    source: P('Ask: which source is current, named, and has authority over this task? A memory, a forward or another AI does not.'),
    tap:    P('Read the source line by line. Check numbers, units, dates and any extra detail the source does not mention.'),
    num:    P('Do the working again. Write each step on paper. Do not copy the AI number.'),
    act:    P('Your own checked number beats an unchecked one. If the two match, keep it.'),
    decide: P('Look for three things: a named source, a real comparison, and numbers worked out by hand. Then ask if anything needed a fix.')
  };

  /* ---------- feedback when right (explains the next move) ---------- */
  D.ok = {
    source: P('Right. That source is named, current and has authority. Check the draft against it.'),
    tapBad: P('Right. You found the lines that do not match. Fix them using the source, not the AI.'),
    tapNone: P('Right. Every line matches the source, so nothing needs fixing. Do not flag lines just to be safe.'),
    numDiff: P('Right. That is the true number. Your own working beat the AI number.'),
    numSame: P('Right. The AI number is the same. Now you know it is correct, because you checked it.'),
    actReplace: P('Right. Your checked number goes in. Note the difference so the approver can see it.'),
    actKeep: P('Right. Your sum matches, so keep the number. You still checked it yourself.'),
    decide: [
      P('Right. A named source, a real comparison and nothing to fix. It is fit for use.'),
      P('Right. The check found a problem and you fixed it. It is fit after your changes.'),
      P('Right. It is not verified, so it is not fit for use. Go back to the source first.')
    ]
  };

  /* ---------- Round 1 · pick the source. ans = index of the right source ---------- */
  var C1 = {
    A: [
      { a: 'work',
        sc: P('An AI job card says: tighten the 4 bolts to 40 Nm. (Made-up pump job.)'),
        opts: [P('The approved manual for this pump, current edition.'), P('A copy of the manual from an older batch.'), P('A video from someone online.')], ans: 0,
        why: P('The current approved manual is the named authority. An old copy may be out of date. A video has no authority over your job.') },
      { a: 'study',
        sc: P('An AI question set says the practical exam has 5 questions. (Made-up exam.)'),
        opts: [P('A friend’s notes from last year.'), P('The current syllabus and your teacher’s instruction.'), P('Another AI answer.')], ans: 1,
        why: P('Your teacher and the current syllabus set the exam. Last year’s notes may be old. Another AI answer is not a source.') },
      { a: 'life',
        sc: P('An AI checklist gives the last date for a made-up scholarship form.'),
        opts: [P('A message forwarded in a group.'), P('The AI’s own earlier answer.'), P('The current official portal or notification.')], ans: 2,
        why: P('The official notice gives the date that counts. A forward can be wrong or old. The AI cannot confirm itself.') }
    ],
    B: [
      { a: 'work',
        sc: P('An AI estimate uses ₹30 per metre for cable. (Made-up job.)'),
        opts: [P('The rate list your supervisor gave for this job.'), P('A price you remember from last month.'), P('A price on a shop website.')], ans: 0,
        why: P('The rate list for this job is the named source. Memory and other prices may not match your job.') },
      { a: 'study',
        sc: P('An AI revision plan lists the chapters for your test. (Made-up test.)'),
        opts: [P('The contents page of an older textbook edition.'), P('A topic list the AI wrote earlier.'), P('This year’s syllabus from your teacher.')], ans: 2,
        why: P('This year’s syllabus decides what is in the test. An older edition or an earlier AI list may not match.') },
      { a: 'life',
        sc: P('An AI summary says a made-up scheme needs two documents.'),
        opts: [P('A friend who applied last year.'), P('The scheme’s official notification.'), P('A video summary by someone online.')], ans: 1,
        why: P('The official notification lists the documents now. A friend’s memory or a video may be old or wrong.') }
    ]
  };

  /* ---------- Round 2 · spot what does not match. bad = indexes of lines that do not match (empty = all match) ---------- */
  var C2 = {
    A: [
      { a: 'work', title: 'Job card draft', srcName: 'Approved manual',
        src: ['Fit pump P-12.', 'Tighten the 4 bolts to 40 Nm.', 'Wear gloves and goggles.', 'Instructor signs off.'],
        lines: ['Fit pump P-12.', 'Tighten the 4 bolts to 40 Nm.', 'Wear gloves, goggles and ear defenders.', 'Instructor signs off.'], bad: [2],
        why: P('Line 3 adds ear defenders. The manual does not say that. It sounds sensible, but it is not in the source.') },
      { a: 'study', title: 'Question set', srcName: 'Teacher’s paper pattern',
        src: ['Section A: 4 questions, 2 marks each.', 'Section B: 2 questions, 6 marks each.', 'Total: 20 marks.'],
        lines: ['Section A: 4 questions, 2 marks each.', 'Section B: 2 questions, 8 marks each.', 'Total: 20 marks.'], bad: [1],
        why: P('Line 2 says 8 marks. The pattern says 6. With 8 marks the total would be 24, not 20.') },
      { a: 'life', title: 'Application checklist', srcName: 'Official notice',
        src: ['Fee: ₹150.', 'Last date: 20 April.', 'Documents: photo and school ID copy.'],
        lines: ['Fee: ₹150.', 'Last date: 20 April.', 'Documents: photo and school ID copy.'], bad: [],
        why: P('Every line matches the notice, so nothing needs fixing. Over-flagging wastes time.') }
    ],
    B: [
      { a: 'work', title: 'Estimate structure', srcName: 'Rate list',
        src: ['Cable: ₹30 per metre.', 'Conduit: ₹12 per metre.', 'Labour: ₹200 per hour.'],
        lines: ['Cable: ₹30 per metre.', 'Conduit: ₹21 per metre.', 'Labour: ₹200 per hour.'], bad: [1],
        why: P('Line 2 says ₹21. The rate list says ₹12. The two digits were swapped.') },
      { a: 'study', title: 'Study notes', srcName: 'Current syllabus',
        src: ['Unit 3: Light.', 'Reflection, refraction, lenses.', 'Unit 4: Sound.'],
        lines: ['Unit 3: Light.', 'Reflection and refraction.', 'Lenses.', 'Unit 4: Sound.'], bad: [],
        why: P('Every line matches the syllabus. The notes only split one line into two.') },
      { a: 'life', title: 'Scheme summary', srcName: 'Official notification',
        src: ['Apply by 30 June.', 'Age 18 to 25.', 'Documents: ID proof.'],
        lines: ['Apply by 30 July.', 'Age 18 to 30.', 'Documents: ID proof.'], bad: [0, 1],
        why: P('Line 1 has the wrong month and line 2 has the wrong age limit. Only line 3 matches the notification.') }
    ]
  };

  /* ---------- Round 3 · do the sum yourself. ans = true number, ai = the AI number (same when the AI is right) ---------- */
  var C3 = {
    A: [
      { a: 'work', ans: 10, ai: 12,
        sc: P('An AI materials list says: 4 joints, 2 clamps for each joint, plus 2 spare clamps. It writes: 12 clamps in total.'),
        why: P('4 × 2 = 8. Then 8 + 2 = 10 clamps. The AI number was 2 too high.') },
      { a: 'study', ans: 20, ai: 25,
        sc: P('An AI question set has 5 questions of 4 marks each. It says the set is 25 marks.'),
        why: P('5 × 4 = 20 marks, not 25. The set is 5 marks short.') },
      { a: 'life', ans: 14, ai: 14,
        sc: P('A made-up notice came on 6 April. The last date is 20 April. An AI summary says you have 14 days.'),
        why: P('20 − 6 = 14 days. The AI number is right. You still had to check it yourself.') }
    ],
    B: [
      { a: 'work', ans: 2500, ai: 250,
        sc: P('An AI estimate says a pipe is 2.5 m long. It writes the length as 250 mm. How many millimetres is 2.5 m?'),
        why: P('1 m is 1000 mm. 2.5 × 1000 = 2500 mm. The AI number was 10 times too small.') },
      { a: 'study', ans: 14, ai: 14,
        sc: P('An AI plan has 3 days of 4 hours each, plus one 2-hour mock test. It says the total is 14 hours.'),
        why: P('3 × 4 = 12. Then 12 + 2 = 14 hours. The AI number is right.') },
      { a: 'life', ans: 950, ai: 1050,
        sc: P('Made-up monthly bills are 450, 320 and 180 rupees. An AI budget says the total is 1050 rupees.'),
        why: P('450 + 320 = 770. Then 770 + 180 = 950 rupees. The AI total was 100 too high.') }
    ]
  };

  /* ---------- Round 4 · make the call. ans = index in D.decisions ---------- */
  var C4 = {
    A: [
      { a: 'work', ans: 0,
        rec: [['Source', 'Approved manual, current edition'], ['Compared', 'Every step and the torque value'], ['Numbers', 'None in this output'], ['Correction', 'None needed']],
        why: P('A named source, a real comparison and nothing to fix. It is fit for use. The instructor still signs off the job card.') },
      { a: 'study', ans: 1,
        rec: [['Source', 'Current syllabus and the teacher’s paper pattern'], ['Compared', 'Topics and marks'], ['Numbers', '5 × 4 = 20 marks. The paper needs 25.'], ['Correction', 'Add one 5-mark question']],
        why: P('The source and comparison are good. The numbers showed a gap. Once the 5-mark question is added, the set is fit.') },
      { a: 'life', ans: 2,
        rec: [['Source', 'A message forwarded in a group'], ['Compared', 'Nothing'], ['Numbers', 'Not checked'], ['Correction', 'None']],
        why: P('A forward is not an official source, and nothing was compared. It is not verified, so it is not fit for use.') }
    ],
    B: [
      { a: 'work', ans: 1,
        rec: [['Source', 'Rate list for this job'], ['Compared', 'Each line price'], ['Numbers', 'My total 1240. The AI total was 1420.'], ['Correction', 'Replaced the AI total with mine']],
        why: P('The check found a wrong total and you fixed it. The estimate is fit after your changes. The supervisor still approves the price.') },
      { a: 'study', ans: 2,
        rec: [['Source', 'Not named. The AI said it checked itself.'], ['Compared', 'Nothing'], ['Numbers', 'Not worked out'], ['Correction', 'None']],
        why: P('No named source and no real comparison. An AI cannot check itself. It is not fit for use.') },
      { a: 'life', ans: 0,
        rec: [['Source', 'Official notification'], ['Compared', 'All dates'], ['Numbers', '20 − 6 = 14 days. It matches.'], ['Correction', 'None needed']],
        why: P('Named source, real comparison, sum checked by hand, nothing to fix. It is fit for use. You still submit the form yourself. A draft is not proof of eligibility.') }
    ]
  };

  D.bank = [C1, C2, C3, C4];

  /* ---------- UI copy ---------- */
  D.ui = {
    title:   P('Practice Bot · Deep Practice in Your Arena'),
    hello:   P('Hello. I am the practice bot for Deep Practice in Your Arena.'),
    c1:      P('This drill takes about 30 minutes. You will practise checking AI work against a named source, and checking the numbers yourself.'),
    c2:      P('There are 4 rounds. Each round has 3 tasks: work or trade, study, and life admin. In some tasks you tap lines. In some you type a number. If a round goes badly, you get a retry with new examples.'),
    c3:      P('Every example is made up. Never type passwords, Aadhaar or phone numbers, addresses, bank or health details, marks, or work secrets.'),
    c4:      P('I do not ask your name. Nothing is sent anywhere. Your progress stays in this tab.'),
    start:   P('Start'),
    how:     P('How it works'),
    helpT:   P('How it works. Tap an option, or type its letter: A, B or C. In a line-check task, tap the lines that do not match, then tap Check my picks. In a sum task, type your number. Type hint for a clue. Type skip to skip a task. Type repeat to see the question again. Type restart to begin again.'),
    helpL:   P('Decisions: fit for use, fit after my changes, or not fit for use. A named source, a real comparison and numbers checked by hand come first.'),
    ph:      P('Type A, B, C or help'),
    phNum:   P('Type your number'),
    phTap:   P('Tap lines, then Check my picks'),
    send:    P('Send'),
    hint:    P('Hint'),
    skip:    P('Skip'),
    helpB:   P('Help'),
    next:    P('Next'),
    cont:    P('Continue'),
    tryNew:  P('Try new examples'),
    moveOn:  P('Move on'),
    seeRecap:P('See my recap'),
    nextRound:P('Next round'),
    retryNow:P('Try again'),
    restartB:P('Start over'),
    download:P('Download summary'),
    copy:    P('Copy summary'),
    copied:  P('Copied.'),
    back:    P('Welcome back. Your progress from this tab is still here.'),
    taskOf:  P('Task {i} of 3'),
    roundOf: P('Round {n} of 4'),
    here:    P('Here is the question again.'),
    notYet:  P('Not yet.'),
    tryOnce: P('Try once more.'),
    lookAgain:P('Look at the clue again, then try once more.'),
    clueNote:P('You needed the clue here. Next time, try it first.'),
    hintOnce:P('You have the clue already. Give it a try.'),
    miss:    P('Not this time. The answer is: '),
    checkPicks: P('Check my picks'),
    allMatch:   P('All lines match'),
    noPick:     P('Tap at least one line first. Or tap All lines match.'),
    notNum:     P('Type a number, such as 120. Digits only.'),
    sameAsAi:   P('That is the AI number. Work it out yourself first.'),
    pickedNone: P('You said every line matches.'),
    pickedSome: P('You picked: '),
    lineWord:   P('line '),
    revTapNone: P('Every line matches the source. '),
    revTapSome: P('The lines that do not match: '),
    revNum:     P('The true number is '),
    srcWord:    P('Source'),
    draftWord:  P('AI draft'),
    tapNote:    P('Tap a line to select it.'),
    st: { secure: P('Secure'), partly: P('Partly secure'), not: P('Not yet'), skip: P('Skipped') },
    itemEnd: {
      secure: P('Task result: secure. You made this decision well.'),
      partly: P('Task result: partly secure. You will see this idea again with a new example.'),
      not:    P('Task result: not yet. Read the answer above once more. A new example will come later.')
    },
    skipAsk: P('Skip this task? Tell me why. It will not count as secure.'),
    skipWhy: [P('It is too hard'), P('I do not understand it'), P('I have no time now'), P('Not now')],
    skipNo:  P('Go back to the task'),
    skipDone:P('Skipped. You can try new examples for this round later.'),
    off:     P('I can only help with this practice. Use the buttons, or type help.'),
    priv:    P('Please do not type private details here. Use the options, or made-up details only.'),
    hidden:  P('(hidden)'),
    idle1:   P('Are you still there? Tap Continue to go on, or type help.'),
    idle2:   P('Paused. Tap Continue when you are ready.'),
    err:     P('Something went wrong on my side. Your progress is safe in this tab. Tap Try again.'),
    roundDone: P('Round {n} result: {k} of 3 secure.'),
    roundPass: P('Round passed.'),
    roundMiss: P('Not yet. A retry gives you new examples of the same idea.'),
    recapT:  P('Your recap'),
    byArena: P('By arena: secure decisions out of 4'),
    met:     P('Mastery met. You made secure decisions in all four rounds and in every arena.'),
    unmet:   P('Not yet. Mastery needs all four rounds passed and at least 2 secure decisions in each arena.'),
    nextMoves: P('Next move: practise the rounds marked "Not yet". The examples change each time.'),
    practise: P('Practise Round {n} again'),
    meta:    P('Mapped criteria: '),
    passed:  P('Passed'),
    notPassed: P('Not yet'),
    fileHead:P('Practice Bot summary'),
    fileNote:P('This summary has no name and no private details. It stays on this device until you share it.')
  };

  window.BOT_DATA = D;
})();
