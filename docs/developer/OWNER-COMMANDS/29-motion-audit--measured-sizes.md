# MOTION-AUDIT — Measured sizes

To measure the script sizes, build the doctor example on `main` and on your branch, then compare the two build outputs with this command (the sizes in the manual were measured this way, after the review fixes):

`node scripts/compare-out.mjs --placeholders <main out> <out>`
