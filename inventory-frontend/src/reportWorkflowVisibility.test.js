import test from 'node:test';
import assert from 'node:assert/strict';
import { reportWorkflowVisibility } from './reportWorkflowVisibility.js';

const report = status => ({ status, workflow: { total: 3, inspected: 2, unserviceable: 1, repairable: 1, serviceable: 0, disposed: 0 } });
const metricKeys = status => reportWorkflowVisibility(report(status)).metrics.map(metric => metric.key);

test('early review and correction stages omit unfinished assessment and disposal counters', () => {
  for (const status of ['draft', 'returned', 'submitted', 'closed']) assert.deepEqual(metricKeys(status), []);
  const submitted = reportWorkflowVisibility(report('submitted'));
  assert.equal(submitted.heading, 'Current stage');
  assert.equal(submitted.next.owner, 'Property Custodian');
  assert.equal(submitted.inspectorAction, false);
  assert.equal(submitted.disposalAction, false);
});

test('metrics follow assessment and actual disposal stages independently', () => {
  assert.deepEqual(metricKeys('inspection'), ['inspected', 'unserviceable', 'repairable', 'serviceable']);
  assert.deepEqual(metricKeys('inspected'), ['unserviceable', 'repairable', 'serviceable']);
  assert.deepEqual(metricKeys('finalized'), ['unserviceable', 'repairable', 'serviceable', 'disposed']);
  assert.deepEqual(metricKeys('completed'), ['disposed']);
  assert.equal(reportWorkflowVisibility(report('inspection')).inspectorAction, true);
  assert.equal(reportWorkflowVisibility(report('finalized')).disposalAction, true);
});

test('historical flags suppress every live count, next step and action while preserving saved stage', () => {
  for (const status of ['inspection', 'inspected', 'finalized', 'completed']) {
    for (const historicalReport of [report(status), { ...report(status), workflow: { ...report(status).workflow, is_historical: true } }]) {
      const historical = historicalReport.workflow.is_historical ? false : true;
      const view = reportWorkflowVisibility(historicalReport, historical);
      assert.equal(view.heading, 'Saved version stage');
      assert.equal(view.current, false);
      assert.equal(view.next, null);
      assert.deepEqual(view.metrics, []);
      assert.equal(view.inspectorAction, false);
      assert.equal(view.disposalAction, false);
      assert.equal(view.stage, reportWorkflowVisibility(report(status)).stage);
    }
  }
});

test('visibility does not fabricate missing metadata or mutate report snapshots', () => {
  const snapshot = report('inspected');
  const preserved = structuredClone(snapshot);
  reportWorkflowVisibility(snapshot);
  assert.deepEqual(snapshot, preserved);
  assert.deepEqual(reportWorkflowVisibility({ status: 'inspection' }).metrics, []);
});
