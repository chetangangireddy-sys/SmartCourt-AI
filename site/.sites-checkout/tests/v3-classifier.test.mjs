import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { classifyPose, unpackV3Weights } from '../lib/stroke-classifier.ts';

const root = process.cwd();
const meta = JSON.parse(fs.readFileSync(path.join(root, 'public/model-v3/v3_model.json'), 'utf8'));
const results = JSON.parse(fs.readFileSync(path.join(root, 'public/model-v3/results.json'), 'utf8'));
const samples = JSON.parse(fs.readFileSync(path.join(root, 'public/courtside/samples.json'), 'utf8'));
const buf = fs.readFileSync(path.join(root, 'public/model-v3/v3_weights.bin'));
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const weights = unpackV3Weights(meta, ab);

for (const sample of samples) {
  const expected = results.reference_checks[sample.stem];
  assert.ok(expected, `Missing reference check for ${sample.stem}`);
  const res = classifyPose(sample.pose, meta, weights);
  assert.equal(res.status, 'ok');
  assert.equal(res.prediction, expected.predicted, `${sample.stem} prediction mismatch`);
  const topExpected = expected.scores[meta.labels.indexOf(expected.predicted)];
  assert.ok(
    Math.abs(res.ranked[0].relativeScore - topExpected) < 1e-3,
    `${sample.stem} score mismatch: TS=${res.ranked[0].relativeScore} vs Py=${topExpected}`
  );
  console.log(`PASS ${sample.stem}: predicted=${res.prediction} (dataset=${sample.label}), margin=${res.margin}, band=${res.confidenceBand}, elbowRange=${res.kinematics.dominantElbowRange?.map((x) => x.toFixed(0)).join('-')}°`);
}

// Also verify insufficient_pose gate
const emptyPose = Array.from({ length: 24 }, () => Array.from({ length: 23 }, () => [0, 0, 0, 0, 0, 0, 0]));
const withheld = classifyPose(emptyPose, meta, weights);
assert.equal(withheld.status, 'insufficient_pose');
assert.equal(withheld.confidenceBand, 'withheld');
console.log('PASS: TypeScript v3 classifier matches Python weights & scores within <1e-3 and enforces coverage gate.');
