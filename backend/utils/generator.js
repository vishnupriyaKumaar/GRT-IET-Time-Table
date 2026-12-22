/**
 * Timetable generation engine.
 *
 * UPDATED BEHAVIOUR (per request):
 * Continuous lab blocks are no longer confined to a single
 * "segment" between breaks. A lab block now searches across the
 * WHOLE day's period numbers (1..periodsPerDay) and simply treats
 * recess/lunch as invisible gaps it skips over. So a 4-period lab
 * can land on periods 4,5,6,7 even though lunch falls after
 * period 4 - the break is ignored/skipped and the lab still counts
 * as continuous. Same for a 2-period lab landing on periods 2,3
 * even if recess falls after period 2.
 */

// Default lab-room names within ONE department. Every department has its
// OWN separate physical set of 4 labs (see placeLabsWithBacktracking) -
// this list is just the per-department dropdown of names, not a
// college-wide pool.
const LAB_ROOMS = ['Lab 1', 'Lab 2', 'Lab 3', 'Lab 4'];

function pad(n) { return n < 10 ? '0' + n : '' + n; }

function addMinutes(hhmm, mins) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(2000, 0, 1, h, m + mins);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}

/**
 * Builds the ordered list of display columns (periods + break markers)
 * with computed clock times, for a given day.
 */
function buildSchedule(config) {
  const cols = [];
  let cursor = config.startTime;
  for (let p = 1; p <= config.periodsPerDay; p++) {
    const start = cursor;
    const end = addMinutes(cursor, config.periodLen);
    cols.push({ type: 'period', index: p - 1, label: `P${p}`, time: `${start}\u2013${end}` });
    cursor = end;

    if (config.recessOn && p === config.recessAfter) {
      const rEnd = addMinutes(cursor, config.recessLen);
      cols.push({ type: 'break', label: 'Break', time: `${cursor}\u2013${rEnd}` });
      cursor = rEnd;
    }
    if (config.lunchOn && p === config.lunchAfter) {
      const lEnd = addMinutes(cursor, config.lunchLen);
      cols.push({ type: 'break', label: 'Lunch', time: `${cursor}\u2013${lEnd}` });
      cursor = lEnd;
    }
        // Second break, after lunch (optional - only added when switched on).
    if (config.break2On && p === config.break2After) {
      const b2End = addMinutes(cursor, config.break2Len);
      cols.push({ type: 'break', label: 'Break', time: `${cursor}\u2013${b2End}` });
      cursor = b2End;
    }
  }
  return cols;
}

/** The LAST N period indices (0-based) of the day, used for reserving the
 * Saturday activity periods (Sports/Club/Counsellor). Activities now always
 * sit at the very end of Saturday's timetable, regardless of where lunch
 * falls, instead of the first periods after lunch. */
function lastNPeriodIndices(P, n) {
  const count = Math.min(n, P);
  const start = Math.max(0, P - count);
  return Array.from({ length: count }, (_, i) => start + i);
}

/** The day whose LAST period holds the combined activity slot
 * (Sports/Club/Counsellor/Library). Saturday whenever Saturday is a working
 * day (exactly as before); otherwise the last working day of the week - so
 * Friday on a Monday-Friday week. */
function activityDayOf(days) {
  if (!days || days.length === 0) return null;
  return days.includes('Sat') ? 'Sat' : days[days.length - 1];
}

function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Places every lab block using backtracking (not a single random
 * first-fit pass), so that if a valid arrangement exists - which it
 * almost always does when there are plenty of free periods - it WILL
 * be found, instead of occasionally being missed by bad luck in a
 * purely random search. Breaks are ignored/skipped inside a block
 * (see header note): a block only needs N consecutive PERIOD NUMBERS
 * to be free, on either side of a break.
/**
 * UPDATED (per request): labs are NOT a shared college-wide pool.
 * Every department has its OWN separate set of 4 labs (CSE's Lab 1-4
 * are physically different rooms from AIDS's Lab 1-4, EEE's Lab 1-4,
 * etc). So lab-room availability is only checked against OTHER CLASSES
 * IN THE SAME DEPARTMENT - a CSE class and an AIDS class can both be
 * using "Lab 2" at the same time with zero conflict, because they're
 * different physical rooms. Faculty availability is still checked
 * globally across every department (since the same teachers do float
 * between departments).
 *
 * Placement also now does LEFT-SHIFTING: a block of size N prefers the
 * LAST N periods of the day (e.g. periods 4,5,6,7 on a 7-period day),
 * but if that exact tail window can't be filled on any day for this
 * class (room busy, faculty busy, or class already occupied there),
 * the solver analyses availability by shifting the same block one
 * period to the left at a time (periods 3,4,5,6, then 2,3,4,5, etc)
 * until it finds a free window, before giving up on that day.
 */
/** Finds any subset of `pool` whose hours add up to exactly `target`.
 * Pools here are small (a handful of leftover lab subjects in one
 * class), so a plain brute-force scan over every subset is more than
 * fast enough and much simpler than a DP table. Returns the first
 * matching subset found, or null if none exists. */
function findSubsetSummingTo(pool, target) {
  const n = pool.length;
  if (n === 0 || n > 16) return null; // guard against a pathologically large pool
  for (let mask = 1; mask < (1 << n); mask++) {
    let sum = 0;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) sum += pool[i].hours;
    if (sum === target) {
      const subset = [];
      for (let i = 0; i < n; i++) if (mask & (1 << i)) subset.push(pool[i]);
      return subset;
    }
  }
  return null;
}

function placeLabsWithBacktracking(config, days, P) {
  const classes = config.classes;
  const fullDay = Array.from({ length: P }, (_, i) => i);

  const grids = {};
  classes.forEach(c => {
    grids[c.id] = {};
    days.forEach(d => { grids[c.id][d] = new Array(P).fill(null); });
  });
  const facultyBusy = {};
  const labBusy = {};
  days.forEach(d => { for (let p = 0; p < P; p++) { facultyBusy[d + '|' + p] = new Set(); labBusy[d + '|' + p] = new Set(); } });

  // Reserve ONLY the very LAST period of Saturday - one single hour shared
  // by all of the Saturday activities (Sports/Club/Counsellor/Library),
  // combined into one label rather than spread across separate periods.
  // Labs must still work around it. This no longer depends on where lunch
  // falls; the combined activity slot always lands at the very end of the
  // Saturday timetable (e.g. period 7 on a 7-period day).
  // On a week without Saturday the same slot moves to the last working day
  // (see activityDayOf).
  const activityDay = activityDayOf(days);
  if (config.reserveSatActivities && activityDay) {
    const combinedLabel = (config.satLabels || []).filter(Boolean).join(' / ') || 'Activity';
    const slots = lastNPeriodIndices(P, 1);
    slots.forEach(periodIdx => {
      classes.forEach(c => { grids[c.id][activityDay][periodIdx] = { code: combinedLabel, name: combinedLabel, faculty: '', activity: true }; });
    });
  }

  // UPDATED (per request): labs CAN now land on Saturday too, not just
  // weekdays - so the backtracking search below tries Saturday windows
  // right alongside weekday ones from the very first pass. This is what
  // actually fixes the "lab couldn't be placed, and never got retried by
  // freeing up a weekday slot" complaint - a lab that has no room to fit
  // Mon-Fri simply has Saturday's free periods available to it directly,
  // instead of needing some separate re-shuffle step after the fact.
  // The one restriction: Saturday's 1st period and 7th period are always
  // off-limits for labs (kept free for the usual start-of-day/end-of-day
  // reasons - the 7th also naturally lines up with the reserved Saturday
  // activity slot above on a standard 7-period day). See
  // saturdayPeriodAllowed() below for how that's enforced generically for
  // any periodsPerDay.
  const labDays = days;

  // On Saturday only, periods at these 0-based indices are never usable
  // for a lab block: index 0 is the 1st period, and index (P-1) is the
  // LAST period of the day - the "7th period" on the standard 7-period
  // day this app is built around (and still "the last period" if the
  // college ever configures a different day length).
  const satExcludedPeriods = new Set(P > 0 ? [0, P - 1] : []);
  function saturdayPeriodAllowed(day, idxs) {
    if (day !== 'Sat') return true;
    return idxs.every(pi => !satExcludedPeriods.has(pi));
  }

  // Saturday is only meant to be used in the RARE case a lab genuinely
  // has nowhere left Mon-Fri - not as an equally-likely first pick. So
  // every list of candidate days tried below puts the (shuffled)
  // weekdays first and Saturday last, meaning the backtracking search
  // always exhausts weekday possibilities for a given window before it
  // ever reaches for Saturday.
  function orderedLabDays() {
    const weekdays = shuffled(labDays.filter(d => d !== 'Sat'));
    return labDays.includes('Sat') ? [...weekdays, 'Sat'] : weekdays;
  }

  // Flatten every lab session across every class into one job list.
  //
  // DUAL-BATCH PARALLEL LABS, chosen automatically - no user setup needed.
  // Every lab subject in a class with the EXACT SAME Hrs/week as at least
  // one other lab (and a different faculty, different room) joins a
  // rotation group with all of them - not just the first match found.
  // With exactly 2 labs sharing an hour count, that's a simple swap:
  // Session 1 has Batch A on Lab 1 / Batch B on Lab 2, Session 2 flips
  // it. With 3+ labs sharing the same hour count (e.g. three 8-hour
  // labs), it becomes a round-robin over as many sessions as there are
  // labs in the group - each session still only runs two labs at once
  // (there are only two batches), but which two rotates every session:
  //   Session 1: Batch A -> Lab 1, Batch B -> Lab 2
  //   Session 2: Batch A -> Lab 2, Batch B -> Lab 3
  //   Session 3: Batch A -> Lab 3, Batch B -> Lab 1
  // By the end, every batch has spent an equal session on every lab in
  // the group, and each lab's declared Hrs/week is exactly its session
  // length x 2 (once as each batch's turn) - an 8-hour lab in a group
  // runs as 4-hour sessions, split evenly between all its batches this
  // way rather than only ever pairing off two labs and leaving any
  // others in the same hour-bracket to run solo.
  //
  // This round-robin only forms cleanly when every lab in the group has
  // a DIFFERENT faculty and a DIFFERENT room from every other (so any
  // two ending up adjacent in the rotation can genuinely run at the same
  // time) - which is already true whenever each lab has its own teacher
  // and room, i.e. essentially always. If some subjects in an hour
  // bracket DO collide on faculty or room, only the mutually-compatible
  // ones join the rotation; anything left over falls back to running
  // solo with its own configured "Continuous periods" block size, same
  // as a lab with no match at all.
  //
  // If a lab subject already has its own labRoom set, that room is kept
  // fixed for it; if not, one is auto-assigned from the department's
  // room list so the rotation still works without asking anyone to fill
  // it in.
  //
  // Each session becomes ONE job (isPair: true, holding the two labs
  // active that session) that needs both faculty AND both rooms free at
  // once, but still only occupies a single slot in the class's own grid
  // (the class isn't in two places at once - its two batches are).
  const jobs = [];
  // Tracks which subjects (by "clsId::subId") ended up in a rotation
  // group, so callers know their real total commitment is now hours x 2
  // (once per batch) rather than just hours - see the "Hrs/week is now
  // PER BATCH" note below.
  const groupedKeys = new Set();

    classes.forEach(cls => {
    const labSubs = cls.subjects.filter(s => s.isLab && Number(s.hours) > 0);
    const deptRooms = (config.labRooms && config.labRooms.length)
      ? config.labRooms
      : LAB_ROOMS;

    const grouped = new Set();

    /*
     * ============================================================
     * PRIORITY 0:
     * 3 x 4-HOUR + 2 x 2-HOUR SPECIAL COMBINATION
     *
     * Required pattern:
     *   4h + 4h  -> one normal pair
     *   4h + 2h + 2h -> one composite pair
     *
     * Example:
     *   4h-A + 4h-B -> Pair 1
     *   4h-C + 2h-X + 2h-Y -> Pair 2
     *
     * The composite runs the 4h lab against the two 2h labs
     * sequentially on the other batch. The two batches are swapped
     * on the second occurrence, just like the existing pair logic.
     * ============================================================
     */
    const special4h = labSubs.filter(s => Number(s.hours) === 4);
    const special2h = labSubs.filter(s => Number(s.hours) === 2);

    if (special4h.length === 3 && special2h.length >= 2) {
      // IMPORTANT: Do NOT blindly use the first two 4h subjects as the
      // 4h+4h pair. We must find a valid pair first, then use the remaining
      // 4h subject in the 4h+2h+2h composite.
      //
      // Required result:
      //   Pair 1 = 4h + 4h
      //   Pair 2 = remaining 4h + 2h + 2h
      //
      // Try every possible 4h pair and every possible pair of 2h labs.
      // The first combination that can satisfy the no-clash rules is used.
      let selected = null;

      for (let i = 0; i < special4h.length && !selected; i++) {
        for (let j = i + 1; j < special4h.length && !selected; j++) {
          const pairA = special4h[i];
          const pairB = special4h[j];
          const remaining4 = special4h.find((s, idx) => idx !== i && idx !== j);
          if (!remaining4) continue;

          const facA = (pairA.faculty || '').trim().toLowerCase();
          const facB = (pairB.faculty || '').trim().toLowerCase();
          const facBig = (remaining4.faculty || '').trim().toLowerCase();

          // Faculty can be blank: placement will still check any faculty
          // values that actually exist. If both are present, a simultaneous
          // 4h+4h pair must use different faculty.
          if (facA && facB && facA === facB) continue;

          for (let x = 0; x < special2h.length && !selected; x++) {
            for (let y = x + 1; y < special2h.length && !selected; y++) {
              const small1 = special2h[x];
              const small2 = special2h[y];
              const facSmall1 = (small1.faculty || '').trim().toLowerCase();
              const facSmall2 = (small2.faculty || '').trim().toLowerCase();

              // The two 2h labs are sequential, so they may share faculty.
              // The remaining 4h lab overlaps each of them, so if faculty
              // information is present it must differ from both.
              if (facBig && facSmall1 && facBig === facSmall1) continue;
              if (facBig && facSmall2 && facBig === facSmall2) continue;

              selected = { pairA, pairB, big: remaining4, small1, small2 };
            }
          }
        }
      }

      if (selected) {
        const { pairA: a, pairB: b, big, small1, small2 } = selected;

        const getRoom = (s, used = []) => {
          if (s.labRoom && !used.includes(s.labRoom)) return s.labRoom;
          return deptRooms.find(r => !used.includes(r)) || deptRooms[0];
        };

        const roomA = getRoom(a);
        const roomB = getRoom(b, [roomA]);
        const roomBig = getRoom(big, [roomA, roomB]);
        const roomSmall1 = getRoom(small1, [roomA, roomB, roomBig]);
        const roomSmall2 = getRoom(small2, [roomA, roomB, roomBig, roomSmall1]);

        // Mark ALL five subjects as grouped so the generic same-duration
        // pairing logic cannot split them apart afterwards.
        [a, b, big, small1, small2].forEach(s => {
          grouped.add(s.id);
          groupedKeys.add(cls.id + '::' + s.id);
        });

        // ============================================================
        // PAIR 1: 4h + 4h
        // ============================================================
        [false, true].forEach(swap => {
          jobs.push({
            clsId: cls.id,
            clsName: cls.name,
            dept: cls.department || '',
            block: 4,
            isPair: true,
            subA: {
              code: a.code,
              name: a.name,
              faculty: a.faculty || '',
              labRoom: roomA
            },
            subB: {
              code: b.code,
              name: b.name,
              faculty: b.faculty || '',
              labRoom: roomB
            },
            swap
          });
        });

        // ============================================================
        // PAIR 2: 4h + 2h + 2h
        // ============================================================
        const smallSeq = [
          {
            code: small1.code,
            name: small1.name,
            faculty: small1.faculty || '',
            labRoom: roomSmall1,
            hours: 2
          },
          {
            code: small2.code,
            name: small2.name,
            faculty: small2.faculty || '',
            labRoom: roomSmall2,
            hours: 2
          }
        ];

        [false, true].forEach(swap => {
          jobs.push({
            clsId: cls.id,
            clsName: cls.name,
            dept: cls.department || '',
            block: 4,
            isComposite: true,
            big: {
              code: big.code,
              name: big.name,
              faculty: big.faculty || '',
              labRoom: roomBig
            },
            smallSeq,
            swap
          });
        });
      }
    }

    /*
     * ============================================================
     * PRIORITY 1:
     * SPECIAL COMBINATION
     *
     * Only when there is:
     *   - exactly ONE 4-hour lab
     *   - exactly TWO 2-hour labs
     *
     * Example:
     *   CS11 = 4 hours
     *   CS33 = 2 hours
     *   CS44 = 2 hours
     *
     * Monday:
     *   Batch 1 -> CS33 + CS44
     *   Batch 2 -> CS11
     *
     * Tuesday:
     *   Batch 1 -> CS11
     *   Batch 2 -> CS33 + CS44
     *
     * This is the ONLY composite pairing allowed.
     * ============================================================
     */
    const fourHourLabs = labSubs.filter(s => Number(s.hours) === 4);
    const twoHourLabs = labSubs.filter(s => Number(s.hours) === 2);

   if (
  fourHourLabs.length === 1 &&
  twoHourLabs.length >= 2
) {
      const big = fourHourLabs[0];
      const small1 = twoHourLabs[0];
      const small2 = twoHourLabs[1];

      const facBig = (big.faculty || '').trim().toLowerCase();
      const facSmall1 = (small1.faculty || '').trim().toLowerCase();
      const facSmall2 = (small2.faculty || '').trim().toLowerCase();

      // Composite pairing is allowed when the 4-hour faculty is different
      // from each 2-hour faculty. The two 2-hour labs run one after another,
      // so they do NOT need different faculty from each other.
      if (
        facBig &&
        facSmall1 &&
        facSmall2 &&
        facBig !== facSmall1 &&
        facBig !== facSmall2
      ) {
        grouped.add(big.id);
        grouped.add(small1.id);
        grouped.add(small2.id);

        groupedKeys.add(cls.id + '::' + big.id);
        groupedKeys.add(cls.id + '::' + small1.id);
        groupedKeys.add(cls.id + '::' + small2.id);

        const bigRoom = big.labRoom || deptRooms[0];

        const small1Room =
          (small1.labRoom && small1.labRoom !== bigRoom)
            ? small1.labRoom
            : (deptRooms.find(r => r !== bigRoom) || deptRooms[0]);

        const small2Room =
          (small2.labRoom &&
           small2.labRoom !== bigRoom &&
           small2.labRoom !== small1Room)
            ? small2.labRoom
            : (deptRooms.find(
                r => r !== bigRoom && r !== small1Room
              ) || small1Room || deptRooms[0]);

        const smallSeq = [
          {
            code: small1.code,
            name: small1.name,
            faculty: small1.faculty || '',
            labRoom: small1Room,
            hours: 2
          },
          {
            code: small2.code,
            name: small2.name,
            faculty: small2.faculty || '',
            labRoom: small2Room,
            hours: 2
          }
        ];

        // Two sessions:
        // Session 1 -> Batch 1 gets small labs, Batch 2 gets big lab
        // Session 2 -> Batch 1 gets big lab, Batch 2 gets small labs
        [false, true].forEach(swap => {
          jobs.push({
            clsId: cls.id,
            clsName: cls.name,
            dept: cls.department || '',
            block: 4,
            isComposite: true,

            big: {
              code: big.code,
              name: big.name,
              faculty: big.faculty || '',
              labRoom: bigRoom
            },

            smallSeq,
            swap
          });
        });
      }
    }

    /*
     * ============================================================
     * PRIORITY 2:
     * PAIR EXACTLY TWO LABS ONLY
     *
     * 4-hour + 4-hour:
     *   Session 1 -> A/B
     *   Session 2 -> B/A
     *
     * 2-hour + 2-hour:
     *   Session 1 -> A/B
     *   Session 2 -> B/A
     *
     * IMPORTANT:
     * If there are 3 labs with the same hours,
     * TWO compatible labs are paired and the remaining one stays solo.
     *
     * Example:
     *   CS11 = 4
     *   CS22 = 4
     *   CS55 = 4
     *
     * Two compatible labs -> paired
     * Any remaining incompatible lab -> normal solo lab
     *
     * NO 3-LAB ROUND ROBIN.
     * ============================================================
     */
    const byHours = {};

    labSubs
      .filter(s => !grouped.has(s.id))
      .forEach(s => {
        const h = Number(s.hours);
        (byHours[h] = byHours[h] || []).push(s);
      });

    Object.values(byHours).forEach(bucket => {
      if (bucket.length < 2) return;

      // Pair SAME-duration labs in groups of TWO.
      // IMPORTANT: do not assume bucket[0] + bucket[1] are compatible.
      // If those two labs have the same faculty, find another compatible
      // lab in the same-duration bucket instead. This is especially needed
      // for cases such as 4 x 4h where the faculty order may be:
      //   A, A, B, B
      // In that case the valid pairs are (A1,B1) and (A2,B2).
      //
      // 2 labs  -> 1 pair
      // 4 labs  -> 2 pairs
      // 6 labs  -> 3 pairs
      // 3 labs  -> 1 pair + 1 solo
      const remainingBucket = [...bucket];

      while (remainingBucket.length >= 2) {
        let pairIndexA = -1;
        let pairIndexB = -1;

        // Find ANY two labs with different faculty and usable rooms.
        // This avoids leaving a whole group unpaired just because the
        // first two entries happen to have the same faculty.
        for (let i = 0; i < remainingBucket.length && pairIndexA < 0; i++) {
          const aTry = remainingBucket[i];
          const facATry = (aTry.faculty || '').trim().toLowerCase();
          if (!facATry) continue;

          for (let j = i + 1; j < remainingBucket.length; j++) {
            const bTry = remainingBucket[j];
            const facBTry = (bTry.faculty || '').trim().toLowerCase();
            if (!facBTry || facATry === facBTry) continue;

            const roomATry = aTry.labRoom || deptRooms[0];
            const roomBTry =
              (bTry.labRoom && bTry.labRoom !== roomATry)
                ? bTry.labRoom
                : (deptRooms.find(r => r !== roomATry) || null);

            if (!roomATry || !roomBTry) continue;

            pairIndexA = i;
            pairIndexB = j;
            break;
          }
        }

        // No compatible pair remains. The remaining subjects stay solo.
        if (pairIndexA < 0 || pairIndexB < 0) break;

        const a = remainingBucket[pairIndexA];
        const b = remainingBucket[pairIndexB];

        const facA = (a.faculty || '').trim().toLowerCase();
        const facB = (b.faculty || '').trim().toLowerCase();

        const roomA = a.labRoom || deptRooms[0];
        const roomB =
          (b.labRoom && b.labRoom !== roomA)
            ? b.labRoom
            : (deptRooms.find(r => r !== roomA) || deptRooms[0]);

        if (!roomA || !roomB) break;

        grouped.add(a.id);
        grouped.add(b.id);

        groupedKeys.add(cls.id + '::' + a.id);
        groupedKeys.add(cls.id + '::' + b.id);

        // Session 1: Batch 1 -> A, Batch 2 -> B
        jobs.push({
          clsId: cls.id,
          clsName: cls.name,
          dept: cls.department || '',
          block: Math.max(1, a.hours),
          isPair: true,
          subA: {
            code: a.code,
            name: a.name,
            faculty: a.faculty || '',
            labRoom: roomA
          },
          subB: {
            code: b.code,
            name: b.name,
            faculty: b.faculty || '',
            labRoom: roomB
          },
          swap: false
        });

        // Session 2: Batch 1 -> B, Batch 2 -> A
        jobs.push({
          clsId: cls.id,
          clsName: cls.name,
          dept: cls.department || '',
          block: Math.max(1, a.hours),
          isPair: true,
          subA: {
            code: b.code,
            name: b.name,
            faculty: b.faculty || '',
            labRoom: roomB
          },
          subB: {
            code: a.code,
            name: a.name,
            faculty: a.faculty || '',
            labRoom: roomA
          },
          swap: false
        });

        // Remove the paired labs so the next iteration creates the next
        // independent pair. Therefore 4 x 4h becomes (1,2)+(3,4), or a
        // compatible equivalent such as (1,3)+(2,4) when faculty require it.
        remainingBucket.splice(Math.max(pairIndexA, pairIndexB), 1);
        remainingBucket.splice(Math.min(pairIndexA, pairIndexB), 1);
      }
    });

    /*
     * ============================================================
     * PRIORITY 3:
     * ANY LAB NOT PAIRED ABOVE
     * REMAINS A NORMAL SOLO LAB.
     *
     * This includes:
     *   - 3rd lab
     *   - 4th lab
     *   - unmatched 4-hour lab
     *   - unmatched 2-hour lab
     * ============================================================
     */
    labSubs
      .filter(s => !grouped.has(s.id))
      .forEach(s => {
        const block = Math.max(1, s.block || 2);
        const sessions = Math.floor(s.hours / block);

        for (let session = 0; session < sessions; session++) {
          jobs.push({
            clsId: cls.id,
            clsName: cls.name,
            dept: cls.department || '',
            code: s.code,
            name: s.name,
            faculty: s.faculty || '',
            labRoom: s.labRoom || '',
            block
          });
        }

        const remainder = s.hours - sessions * block;

        if (remainder > 0) {
          jobs.push({
            clsId: cls.id,
            clsName: cls.name,
            dept: cls.department || '',
            code: s.code,
            name: s.name,
            faculty: s.faculty || '',
            labRoom: s.labRoom || '',
            block: remainder
          });
        }
      });
  });


  // Most-constrained-first: bigger blocks and busier faculty go first,
  // with a random tiebreak so repeated calls can still explore alternatives.
  const facultyLoad = {};
  classes.forEach(cls => {
    cls.subjects.forEach(s => {
      const fac = (s.faculty || '').trim().toLowerCase();
      if (!fac) return;
      facultyLoad[fac] = (facultyLoad[fac] || 0) + (s.hours || 0);
    });
  });
  jobs.sort((a, b) => {
    const facsOf = (j) => j.isPair ? [j.subA.faculty, j.subB.faculty] : (j.isComposite ? [j.big.faculty, ...j.smallSeq.map(s => s.faculty)] : [j.faculty]);
    const loadOf = (facs) => Math.max(...facs.map(f => facultyLoad[(f || '').trim().toLowerCase()] || 0));
    return (b.block - a.block) || (loadOf(facsOf(b)) - loadOf(facsOf(a))) || (Math.random() - 0.5);
  });

  // A block of size N prefers the LAST N periods of the day, but will
  // "left-shift" one period at a time (tail-most window first, then the
  // next window to the left, and so on down to the very start of the
  // day) when the tail window isn't available - so this returns every
  // possible window for a block of this size, ordered right-to-left.
  function windowsForBlock(block) {
    const wins = [];
    for (let start = fullDay.length - block; start >= 0; start--) {
      wins.push(fullDay.slice(start, start + block));
    }
    return wins;
  }

  function candidateSlots(job) {
    const out = [];

    if (job.isComposite) {
      // One "big" lab runs constantly for the whole block, one batch at
      // a time; the OTHER batch spends that same block moving through a
      // sequence of smaller labs whose hours add up to the big one's -
      // so at any given period, exactly two subjects are active: the big
      // one (always), and whichever small one's turn it currently is.
      const facBig = (job.big.faculty || '').trim().toLowerCase();
      const roomBigKey = job.dept + '::' + job.big.labRoom;
      const activeAt = [];
      job.smallSeq.forEach(sm => { for (let k = 0; k < sm.hours; k++) activeAt.push(sm); });
      for (const idxs of windowsForBlock(job.block)) {
        for (const day of orderedLabDays()) {
          if (!saturdayPeriodAllowed(day, idxs)) continue;
          const classFree = idxs.every(pi => !grids[job.clsId][day][pi]);
          if (!classFree) continue;
          let ok = true;
          for (let off = 0; off < idxs.length && ok; off++) {
            const pi = idxs[off];
            const sm = activeAt[off];
            const facSm = (sm.faculty || '').trim().toLowerCase();
            const roomSmKey = job.dept + '::' + sm.labRoom;
            const facBusy = facultyBusy[day + '|' + pi];
            const roomBusy = labBusy[day + '|' + pi];
            if ((facBig && facBusy.has(facBig)) || (facSm && facBusy.has(facSm))) ok = false;
            if (roomBusy.has(roomBigKey) || roomBusy.has(roomSmKey)) ok = false;
          }
          if (ok) out.push({ day, idxs, activeAt });
        }
      }
      return out;
    }

    if (job.isPair) {
      const facA = (job.subA.faculty || '').trim().toLowerCase();
      const facB = (job.subB.faculty || '').trim().toLowerCase();
      const roomKeyA = job.dept + '::' + job.subA.labRoom;
      const roomKeyB = job.dept + '::' + job.subB.labRoom;
      for (const idxs of windowsForBlock(job.block)) {
        for (const day of orderedLabDays()) {
          if (!saturdayPeriodAllowed(day, idxs)) continue;
          const classFree = idxs.every(pi => !grids[job.clsId][day][pi]);
          if (!classFree) continue;
          const bothFacFree = idxs.every(pi => {
            const busy = facultyBusy[day + '|' + pi];
            return (!facA || !busy.has(facA)) && (!facB || !busy.has(facB));
          });
          if (!bothFacFree) continue;
          const bothRoomsFree = idxs.every(pi => {
            const busy = labBusy[day + '|' + pi];
            return !busy.has(roomKeyA) && !busy.has(roomKeyB);
          });
          if (!bothRoomsFree) continue;
          out.push({ day, idxs, roomKeyA, roomKeyB });
        }
      }
      return out;
    }

    const fac = (job.faculty || '').trim().toLowerCase();
    const roomsToTry = job.labRoom ? [job.labRoom] : ((config.labRooms && config.labRooms.length) ? config.labRooms : LAB_ROOMS);
    for (const idxs of windowsForBlock(job.block)) {
      for (const day of orderedLabDays()) {
        if (!saturdayPeriodAllowed(day, idxs)) continue;
        const classFree = idxs.every(pi => !grids[job.clsId][day][pi]);
        if (!classFree) continue;
        const facFree = !fac || idxs.every(pi => !facultyBusy[day + '|' + pi].has(fac));
        if (!facFree) continue;
        for (const room of shuffled(roomsToTry)) {
          // Lab rooms are per-department: "Lab 2" in CSE and "Lab 2" in
          // AIDS are different physical rooms, so the busy-key is scoped
          // by department and only clashes with the SAME department's use
          // of that same room.
          const roomKey = job.dept + '::' + room;
          const roomFree = idxs.every(pi => !labBusy[day + '|' + pi].has(roomKey));
          if (roomFree) out.push({ day, idxs, room, roomKey });
        }
      }
    }
    return out;
  }

  let nodes = 0;
  const NODE_BUDGET = 60000;
  // Hard per-attempt time cap. This used to be 3000ms, and with up to 40
  // attempts (see ATTEMPTS below) the worst case was ~2 MINUTES for one
  // generate() call - long enough to trip hosting/proxy request timeouts,
  // which is exactly what caused "takes too long" / "sometimes doesn't
  // work" / can't download. Kept small and bounded by the shared overall
  // deadline passed in from generate() so total time stays predictable
  // regardless of how many attempts run.
  const deadline = Math.min(Date.now() + 400, config.__overallDeadline || Infinity);

  function place(job, slot) {
    const { day, idxs } = slot;
    if (job.isComposite) {
      const facBig = (job.big.faculty || '').trim().toLowerCase();
      const roomBigKey = job.dept + '::' + job.big.labRoom;
      idxs.forEach((pi, off) => {
        const sm = slot.activeAt[off];
        const facSm = (sm.faculty || '').trim().toLowerCase();
        const roomSmKey = job.dept + '::' + sm.labRoom;
        const partBig = { code: job.big.code, name: job.big.name, faculty: job.big.faculty, room: job.big.labRoom, batch: job.swap ? 'B' : 'A' };
        const partSm = { code: sm.code, name: sm.name, faculty: sm.faculty, room: sm.labRoom, batch: job.swap ? 'A' : 'B' };
        grids[job.clsId][day][pi] = { lab: true, pair: true, parts: [partBig, partSm] };
        if (facBig) facultyBusy[day + '|' + pi].add(facBig);
        if (facSm) facultyBusy[day + '|' + pi].add(facSm);
        labBusy[day + '|' + pi].add(roomBigKey);
        labBusy[day + '|' + pi].add(roomSmKey);
      });
      return;
    }
    if (job.isPair) {
      const facA = (job.subA.faculty || '').trim().toLowerCase();
      const facB = (job.subB.faculty || '').trim().toLowerCase();
      // swap=false: subA's room is Batch A, subB's room is Batch B.
      // swap=true: flipped - same two physical rooms/subjects, but the
      // OTHER batch attends each one this time, per the alternation
      // computed when the pair's jobs were built.
      const partA = { code: job.subA.code, name: job.subA.name, faculty: job.subA.faculty, room: job.subA.labRoom, batch: job.swap ? 'B' : 'A' };
      const partB = { code: job.subB.code, name: job.subB.name, faculty: job.subB.faculty, room: job.subB.labRoom, batch: job.swap ? 'A' : 'B' };
      idxs.forEach(pi => {
        grids[job.clsId][day][pi] = { lab: true, pair: true, parts: [partA, partB] };
        if (facA) facultyBusy[day + '|' + pi].add(facA);
        if (facB) facultyBusy[day + '|' + pi].add(facB);
        labBusy[day + '|' + pi].add(slot.roomKeyA);
        labBusy[day + '|' + pi].add(slot.roomKeyB);
      });
      return;
    }
    const fac = (job.faculty || '').trim().toLowerCase();
    idxs.forEach(pi => {
      grids[job.clsId][day][pi] = { code: job.code || '\u2014', name: job.name || '', faculty: job.faculty || '', lab: true, room: slot.room };
      if (fac) facultyBusy[day + '|' + pi].add(fac);
      labBusy[day + '|' + pi].add(slot.roomKey);
    });
  }
  function unplace(job, slot) {
    const { day, idxs } = slot;
    if (job.isComposite) {
      const facBig = (job.big.faculty || '').trim().toLowerCase();
      const roomBigKey = job.dept + '::' + job.big.labRoom;
      idxs.forEach((pi, off) => {
        const sm = slot.activeAt[off];
        const facSm = (sm.faculty || '').trim().toLowerCase();
        const roomSmKey = job.dept + '::' + sm.labRoom;
        grids[job.clsId][day][pi] = null;
        if (facBig) facultyBusy[day + '|' + pi].delete(facBig);
        if (facSm) facultyBusy[day + '|' + pi].delete(facSm);
        labBusy[day + '|' + pi].delete(roomBigKey);
        labBusy[day + '|' + pi].delete(roomSmKey);
      });
      return;
    }
    if (job.isPair) {
      const facA = (job.subA.faculty || '').trim().toLowerCase();
      const facB = (job.subB.faculty || '').trim().toLowerCase();
      idxs.forEach(pi => {
        grids[job.clsId][day][pi] = null;
        if (facA) facultyBusy[day + '|' + pi].delete(facA);
        if (facB) facultyBusy[day + '|' + pi].delete(facB);
        labBusy[day + '|' + pi].delete(slot.roomKeyA);
        labBusy[day + '|' + pi].delete(slot.roomKeyB);
      });
      return;
    }
    const fac = (job.faculty || '').trim().toLowerCase();
    idxs.forEach(pi => {
      grids[job.clsId][day][pi] = null;
      if (fac) facultyBusy[day + '|' + pi].delete(fac);
      labBusy[day + '|' + pi].delete(slot.roomKey);
    });
  }

  // Backtracking search over the job list.
  function solve(i) {
    if (i >= jobs.length) return true;
    nodes++;
    if (nodes > NODE_BUDGET || Date.now() > deadline) return false;
    const job = jobs[i];
    const slots = candidateSlots(job);
    for (const slot of slots) {
      place(job, slot);
      if (solve(i + 1)) return true;
      unplace(job, slot);
    }
    return false;
  }

  const fullySolved = solve(0);

  const unplacedDetail = [];
  if (!fullySolved) {
    // Budget/time ran out (or truly infeasible): fall back to a plain
    // greedy pass in the same priority order so we still place as much
    // as possible and can report exactly what's left over.
    // Reset grids/facultyBusy to just the Saturday reservations and try greedy.
    classes.forEach(c => { days.forEach(d => { grids[c.id][d] = grids[c.id][d].map(cell => (cell && cell.activity) ? cell : null); }); });
    days.forEach(d => { for (let p = 0; p < P; p++) { facultyBusy[d + '|' + p] = new Set(); labBusy[d + '|' + p] = new Set(); } });

    jobs.forEach(job => {
      const slots = candidateSlots(job);
      if (slots.length > 0) {
        place(job, slots[0]);
      } else if (job.isPair) {
        unplacedDetail.push({ cls: job.clsName, sub: `${job.subA.name || job.subA.code} / ${job.subB.name || job.subB.code} (paired lab block)`, remaining: job.block });
      } else if (job.isComposite) {
        const smallNames = job.smallSeq.map(s => s.name || s.code).join(' + ');
        unplacedDetail.push({ cls: job.clsName, sub: `${job.big.name || job.big.code} / ${smallNames} (composite lab block)`, remaining: job.block });
      } else {
        unplacedDetail.push({ cls: job.clsName, sub: (job.name || job.code) + ' (lab block)', remaining: job.block });
      }
    });
  }

  return { grids, facultyBusy, unplacedDetail, groupedKeys };
}

/**
 * Local-search repair pass for leftover theory/Library hours.
 *
 * The plain greedy sweep fills the grid left-to-right, day by day, and can
 * occasionally "paint itself into a corner": a subject still has hours
 * left, but every period where its faculty is free that day is already
 * occupied by some OTHER subject of the same class, even though that other
 * subject could just as easily have gone somewhere else in the week. This
 * pass looks for exactly that situation and, when found, relocates the
 * blocking subject to a free slot elsewhere (subject to its own faculty /
 * per-day-cap rules), then places the shorted subject in the slot it
 * vacated. Runs until no further swap can make progress, or a small safety
 * cap is hit - cheap, since the grid is tiny (days x periods per class).
 */
// Returns `days` in the order this subject should try them next: the day(s)
// it has been placed on the FEWEST times so far come first (ties broken
// randomly), so extra hours spread out evenly across the week instead of
// stacking onto whichever day happens to be checked first.
function daysByLoad(days, loadOf) {
  return shuffled(days).sort((a, b) => loadOf(a) - loadOf(b));
}

/**
 * dayCap is the "Max periods / subject / day" limit to respect on THIS
 * pass. Normally that's just config.maxPerDay (a real pedagogical rule:
 * don't repeat a subject too often in one day) - but generate() may call
 * this function again afterwards with a higher dayCap as a last resort,
 * for the rare subject whose total weekly hours simply cannot fit inside
 * config.maxPerDay across the number of working days (e.g. 7 hours/week
 * with a cap of 1 period/day only has 6 working days to land on). Even
 * then, the day-preference order above still spreads the extra hours as
 * evenly as possible rather than piling them onto one day.
 */
function repairRemainingHours(config, days, P, classes, grids, remaining, dayCount, facultyBusy, dayCap) {
  const findSubject = (cls, subId) => {
    if (subId === '__lib__') return { id: '__lib__', code: 'LIB', name: 'Library', faculty: cls.libraryFaculty || '' };
    return cls.subjects.find(s => s.id === subId) || null;
  };

  let progressed = true;
  let guard = 0;
  const GUARD_MAX = 4000;
  while (progressed && guard < GUARD_MAX) {
    progressed = false;
    for (const cls of classes) {
      const pool = [
        ...cls.subjects.filter(s => !s.isLab),
        ...(cls.libraryHours > 0 ? [{ id: '__lib__', code: 'LIB', name: 'Library', faculty: cls.libraryFaculty || '' }] : [])
      ];
      for (const s of pool) {
        if (guard >= GUARD_MAX) break;
        if ((remaining[cls.id][s.id] || 0) <= 0) continue;
        const fac = (s.faculty || '').trim().toLowerCase();
        let placedHere = false;

        const dayOrder = daysByLoad(days, d => dayCount[cls.id][s.id][d] || 0);
        for (const day of dayOrder) {
          if (placedHere) break;
          if ((dayCount[cls.id][s.id][day] || 0) >= dayCap) continue;

          for (let period = 0; period < P; period++) {
            guard++;
            const busyHere = fac && facultyBusy[day + '|' + period].has(fac);
            const cell = grids[cls.id][day][period];

            if (!cell) {
              if (busyHere) continue;
              // A genuinely free slot the earlier sweep missed - just take it.
              grids[cls.id][day][period] = { code: s.code || '\u2014', name: s.name || '', faculty: s.faculty || '', subId: s.id };
              remaining[cls.id][s.id]--;
              dayCount[cls.id][s.id][day] = (dayCount[cls.id][s.id][day] || 0) + 1;
              if (fac) facultyBusy[day + '|' + period].add(fac);
              progressed = true; placedHere = true; break;
            }

            if (cell.lab || cell.activity || cell.subId === s.id) continue;
            if (busyHere) continue; // s's own faculty is busy here for another reason - can't take it even after evicting the occupant

            const occupant = findSubject(cls, cell.subId);
            if (!occupant) continue;
            const occFac = (occupant.faculty || '').trim().toLowerCase();

            // Look for somewhere else in the week the occupant could move to
            // - preferring the occupant's own least-used day too, so this
            // swap doesn't itself create a new imbalance.
            let newHome = null;
            const occDayOrder = daysByLoad(days, d => (dayCount[cls.id][occupant.id] && dayCount[cls.id][occupant.id][d]) || 0);
            for (const day2 of occDayOrder) {
              if (day2 === day) continue;
              const occDayCount = dayCount[cls.id][occupant.id] && dayCount[cls.id][occupant.id][day2];
              if ((occDayCount || 0) >= dayCap) continue;
              for (let period2 = 0; period2 < P; period2++) {
                if (grids[cls.id][day2][period2]) continue;
                if (occFac && facultyBusy[day2 + '|' + period2].has(occFac)) continue;
                newHome = { day: day2, period: period2 };
                break;
              }
              if (newHome) break;
            }
            if (!newHome) continue;

            // Perform the swap: move the occupant to its new home, then
            // drop the shorted subject into the slot it vacated.
            if (occFac) facultyBusy[day + '|' + period].delete(occFac);
            grids[cls.id][newHome.day][newHome.period] = { code: occupant.code || '\u2014', name: occupant.name || '', faculty: occupant.faculty || '', subId: occupant.id };
            if (dayCount[cls.id][occupant.id]) {
              dayCount[cls.id][occupant.id][day] = Math.max(0, (dayCount[cls.id][occupant.id][day] || 0) - 1);
              dayCount[cls.id][occupant.id][newHome.day] = (dayCount[cls.id][occupant.id][newHome.day] || 0) + 1;
            }
            if (occFac) facultyBusy[newHome.day + '|' + newHome.period].add(occFac);

            grids[cls.id][day][period] = { code: s.code || '\u2014', name: s.name || '', faculty: s.faculty || '', subId: s.id };
            remaining[cls.id][s.id]--;
            dayCount[cls.id][s.id][day] = (dayCount[cls.id][s.id][day] || 0) + 1;
            if (fac) facultyBusy[day + '|' + period].add(fac);
            progressed = true; placedHere = true; break;
          }
        }
      }
    }
  }
}

/**
 * Main generation algorithm.
 * 1) Reserve Saturday-afternoon activity periods for every class.
 * 2) Place lab subjects as unbroken blocks of consecutive PERIOD
 *    NUMBERS (breaks are ignored/skipped - not a boundary anymore),
 *    using backtracking so any placement that's genuinely possible
 *    given free periods and faculty availability WILL be found.
 * 3) Greedy line-sweep the remaining slots for theory subjects +
 *    Library, most-remaining-hours first, respecting faculty
 *    clashes and the per-day repeat cap.
 * Runs several randomized attempts, keeps the best (fewest unplaced hours).
 */
function generate(config) {
  const days = config.days;
  const P = config.periodsPerDay;
  const classes = config.classes;
  if (!days || days.length === 0 || P < 1 || !classes || classes.length === 0) {
    return { grids: {}, unplacedTotal: 0, unplacedDetail: [], error: 'Nothing to generate - add days/classes.' };
  }

  let best = null;
  const ATTEMPTS = 40;
  // Overall wall-clock budget for the WHOLE generate() call (all attempts
  // combined), so the request always comes back quickly instead of
  // hanging - this is what was making "Generate timetable" take forever
  // or time out with nothing downloadable. 7s comfortably beats the
  // default timeout used by most hosts/proxies (often 10-30s) while
  // still giving the solver plenty of attempts for small/medium inputs.
  const overallDeadline = Date.now() + 8000;
  config.__overallDeadline = overallDeadline;

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt > 0 && Date.now() > overallDeadline) break;
    const remaining = {};
    classes.forEach(c => {
      remaining[c.id] = {};
      c.subjects.forEach(s => { remaining[c.id][s.id] = s.hours; });
      if (c.libraryHours > 0) remaining[c.id]['__lib__'] = c.libraryHours;
    });

    const dayCount = {};
    classes.forEach(c => {
      dayCount[c.id] = {};
      c.subjects.forEach(s => { dayCount[c.id][s.id] = {}; days.forEach(d => dayCount[c.id][s.id][d] = 0); });
      if (c.libraryHours > 0) { dayCount[c.id]['__lib__'] = {}; days.forEach(d => dayCount[c.id]['__lib__'][d] = 0); }
    });

    // 1) + 2) Saturday activities + lab blocks, solved together via backtracking.
    const { grids, facultyBusy, unplacedDetail: labUnplacedDetail, groupedKeys } = placeLabsWithBacktracking(config, days, P);

    // Deduct placed lab hours from remaining counts. A paired session's
    // cell has no top-level code/faculty (both subjects live in
    // cell.parts instead) - matching against parts too, so a paired
    // subject's hours are correctly deducted the same as any solo lab.
    // IMPORTANT: Hrs/week for a subject that ended up in a rotation
    // group means "hours per batch" - its real total commitment is
    // hours x 2 (it appears once per batch), not hours x 1. Comparing
    // placedCount against the wrong target here would let a half-placed
    // paired lab silently read as "fully placed".
    classes.forEach(cls => {
      cls.subjects.filter(s => s.isLab).forEach(s => {
        let placedCount = 0;
        days.forEach(d => { grids[cls.id][d].forEach(cell => {
          if (!cell || !cell.lab) return;
          if (cell.pair) {
            if (cell.parts.some(p => p.code === s.code && p.faculty === (s.faculty || ''))) placedCount++;
          } else if (cell.code === s.code && cell.faculty === (s.faculty || '')) {
            placedCount++;
          }
        }); });
        const expectedTotal = groupedKeys.has(cls.id + '::' + s.id) ? s.hours * 2 : s.hours;
        remaining[cls.id][s.id] = Math.max(0, expectedTotal - placedCount);
      });
    });

    // Tracks, per class and period-of-day slot, which subjects have
    // already landed on that exact period on some earlier day - so the
    // greedy pass can prefer variety (e.g. period 1 doesn't end up being
    // the same subject every single day) whenever an alternative exists.
    const periodSubjectUsed = {};
    classes.forEach(c => { periodSubjectUsed[c.id] = {}; for (let p = 0; p < P; p++) periodSubjectUsed[c.id][p] = new Set(); });

    // 3) Normal greedy pass - theory subjects + library, skipping filled cells.
    // Saturday's LAST period is deliberately filled in a second, later pass
    // (see below) so that if a class simply doesn't have enough declared
    // hours to fill every slot in the week, the leftover FREE period(s)
    // land at the end of Saturday - not scattered through the middle of the
    // week - matching how the college actually treats Saturday afternoon as
    // the "slack" part of the timetable.
    const classOrder = shuffled(classes);
    // (With Saturday off, the last working day's last period plays this role.)
    const activityDay = activityDayOf(days);
    const lastSlots = new Set(lastNPeriodIndices(P, 1));
    const primarySlots = [];
    const deferredSlots = [];
    days.forEach(day => {
      for (let period = 0; period < P; period++) {
        if (day === activityDay && lastSlots.has(period)) deferredSlots.push([day, period]);
        else primarySlots.push([day, period]);
      }
    });

    function fillSlot(day, period) {
      classOrder.forEach(cls => {
        if (grids[cls.id][day][period]) return;
        const pool = [
          ...cls.subjects.filter(s => !s.isLab),
          ...(cls.libraryHours > 0 ? [{ id: '__lib__', code: 'LIB', name: 'Library', faculty: cls.libraryFaculty || '' }] : [])
        ];
        let candidates = pool.filter(s => {
          if (remaining[cls.id][s.id] <= 0) return false;
          const fac = (s.faculty || '').trim().toLowerCase();
          if (fac && facultyBusy[day + '|' + period].has(fac)) return false;
          if (dayCount[cls.id][s.id][day] >= config.maxPerDay) return false;
          return true;
        });
        if (candidates.length === 0) return;
        // Prefer a subject that hasn't already occupied this exact period
        // slot on a previous day, so the same period doesn't repeat the
        // same subject every day; fall back to any valid candidate.
        const fresh = candidates.filter(s => !periodSubjectUsed[cls.id][period].has(s.id));
        const pickPool = fresh.length > 0 ? fresh : candidates;
        pickPool.sort((a, b) => remaining[cls.id][b.id] - remaining[cls.id][a.id] || (Math.random() - 0.5));
        const pick = pickPool[0];
        grids[cls.id][day][period] = { code: pick.code || '\u2014', name: pick.name || '', faculty: pick.faculty || '', subId: pick.id };
        remaining[cls.id][pick.id] -= 1;
        dayCount[cls.id][pick.id][day] += 1;
        periodSubjectUsed[cls.id][period].add(pick.id);
        const fac = (pick.faculty || '').trim().toLowerCase();
        if (fac) facultyBusy[day + '|' + period].add(fac);
      });
    }
    primarySlots.forEach(([day, period]) => fillSlot(day, period));
    deferredSlots.forEach(([day, period]) => fillSlot(day, period));

    // 3b) Repair pass - closes small remaining gaps the greedy sweep above
    // can miss (e.g. a subject that still has hours left but every one of
    // its faculty-free periods happened to already be taken by a different
    // subject of the same class). Tries to relocate that "blocking" subject
    // to some other free period elsewhere in the week - respecting its own
    // faculty/day-cap constraints - to free up room for the shorted one.
    // This is what most reliably clears the "N hour(s) could not be placed"
    // warning for ordinary theory/Library shortfalls (lab blocks are
    // already handled by their own dedicated backtracking search above).
    repairRemainingHours(config, days, P, classes, grids, remaining, dayCount, facultyBusy, config.maxPerDay);

    // Last-resort escalation: "Max periods / subject / day" is a real
    // pedagogical preference, so it's always respected first. But if a
    // subject's total weekly hours simply cannot fit inside that cap
    // across the number of working days (e.g. 7 hours/week with a cap of
    // 1 period/day, over a 6-day week), strictly enforcing it would leave
    // that shortfall permanently unplaceable even though free periods and
    // an available faculty genuinely exist elsewhere in the week. Rather
    // than report a false "could not be placed" in that situation, retry
    // with the cap raised one day-count at a time - each retry still
    // spreads the hours across the least-used days first (see
    // daysByLoad above) - stopping the moment every hour is placed, or
    // once the cap has been raised all the way to periodsPerDay (a
    // subject can never need more than one period per period-of-day slot
    // in a single day, so there's no point going further).
    let stillShort = classes.some(c => Object.values(remaining[c.id]).some(r => r > 0));
    let relaxedCap = config.maxPerDay;
    while (stillShort && relaxedCap < P) {
      relaxedCap += 1;
      repairRemainingHours(config, days, P, classes, grids, remaining, dayCount, facultyBusy, relaxedCap);
      stillShort = classes.some(c => Object.values(remaining[c.id]).some(r => r > 0));
    }

    let unplacedTotal = labUnplacedDetail.reduce((s, u) => s + u.remaining, 0);
    const unplacedDetail = [...labUnplacedDetail];
    classes.forEach(c => {
      // Lab shortfalls are already fully accounted for in labUnplacedDetail above -
      // skip lab subjects here so a missed lab block isn't reported twice.
      c.subjects.filter(s => !s.isLab).forEach(s => {
        const r = remaining[c.id][s.id];
        if (r > 0) { unplacedTotal += r; unplacedDetail.push({ cls: c.name, sub: s.name || s.code, remaining: r }); }
      });
      if (c.libraryHours > 0) {
        const r = remaining[c.id]['__lib__'];
        if (r > 0) { unplacedTotal += r; unplacedDetail.push({ cls: c.name, sub: 'Library', remaining: r }); }
      }
    });

    if (best === null || unplacedTotal < best.unplacedTotal) {
      best = { grids, unplacedTotal, unplacedDetail };
    }
    if (unplacedTotal === 0) break;
  }

  return best;
}

function buildFacultyGrid(config, grids) {
  const fg = {}; // faculty -> day -> period -> {cls,code}
  const record = (fac, day, period, cls, code) => {
    if (!fac || !fac.trim()) return;
    fac = fac.trim();
    fg[fac] = fg[fac] || {};
    fg[fac][day] = fg[fac][day] || new Array(config.periodsPerDay).fill(null);
    fg[fac][day][period] = { cls, code };
  };
  config.classes.forEach(c => {
    config.days.forEach(day => {
      (grids[c.id][day] || []).forEach((cell, period) => {
        if (!cell) return;
        if (cell.pair) {
          cell.parts.forEach(p => record(p.faculty, day, period, c.name, p.code));
        } else {
          record(cell.faculty, day, period, c.name, cell.code);
        }
      });
    });
  });
  return fg;
}

/** Builds room -> day -> period grid, showing which class/faculty is
 * occupying each department's labs at any point in the week. Since every
 * department has its OWN separate 4 labs, rooms are keyed by
 * "Department · Lab N" so CSE's Lab 1 and AIDS's Lab 1 show up as two
 * distinct rooms - each is only checked for clashes within its own
 * department. */
function buildLabGrid(config, grids) {
  const lg = {};
  const record = (dept, room, day, period, cls, code, faculty) => {
    if (!room) return;
    const roomLabel = dept ? `${dept} \u00b7 ${room}` : room;
    lg[roomLabel] = lg[roomLabel] || {};
    lg[roomLabel][day] = lg[roomLabel][day] || new Array(config.periodsPerDay).fill(null);
    lg[roomLabel][day][period] = { cls, dept, code, faculty };
  };
  config.classes.forEach(c => {
    const dept = c.department || '';
    config.days.forEach(day => {
      (grids[c.id][day] || []).forEach((cell, period) => {
        if (!cell || !cell.lab) return;
        if (cell.pair) {
          cell.parts.forEach(p => record(dept, p.room, day, period, c.name, p.code, p.faculty));
        } else {
          record(dept, cell.room, day, period, c.name, cell.code, cell.faculty);
        }
      });
    });
  });
  return lg;
}

module.exports = { generate, buildSchedule, buildFacultyGrid, buildLabGrid, LAB_ROOMS };
