// The series kit's per-pack budgets: the one place the kit's limits live (docs/series-kit/KIT-DESIGN.md section 3,
// check 13). Set by lane K0 on 2026-12-01 from the four Series 1 courses, measured on the trunk (a7bfc70) with
// `npm run check-series -- --perf` (the numbers per course are in docs/series-kit/budgets-measured.json):
//   world bytes   31.4, 31.6, 38.6 and 48.6 MB: exact, the same on any machine (the packed layers a baked world holds)
//   bake          2.4 to 3.4 s a course in Node (median of 3). The slowest course of the first series sets the pace:
//                 a machine's load moves every bake alike, so a course is held to a multiple of that course's bake
//                 in the same run, never to a fixed time
//   composite     1.5 to 1.7 ms (the same courses read 1.1 to 1.7 ms in a quieter run): the per-pixel world draw for
//                 one 640x360 view, median over 90 camera spots along the lap; the costliest course of the first
//                 series is the reference, the same way
// The headroom (60 MB, 1.25x, 1.2x) is the design's (KIT-DESIGN.md check 13): about 24% over the biggest world, and
// over the run-to-run spread of the timings measured here.
// A pack may tighten any of these in its manifest (`budgets: { worldMB: 40 }`) but never loosen one.
// Time limits are checked by the command-line tool only (tools/check-series.mjs --perf), never by the unit suite:
// a test never depends on how busy the machine is.
export const BUDGETS = {
  worldMB: 60,        // packed world per course, MB (1e6 bytes). Series 1's biggest: 48.6
  bakeVsRef: 1.25,    // a course's bake median at most 1.25x the reference course's, same run
  compositeVsRef: 1.2, // a course's composite median at most 1.2x the reference course's, same run
};
