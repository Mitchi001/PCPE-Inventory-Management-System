import { custodianReviewIssues } from './reportReview.js';

export function preparationIssues(report, funds, confirmed, today) {
  const issues = {};
  if (!report?.batch?.name?.trim()) issues.batch = 'Enter a disposal batch name.';
  if (!report?.as_at || report.as_at > today) issues.date = 'Choose a report date on or before today.';
  if (!report?.fields?.accountable_officer?.trim()) issues.officer = 'Enter the officer responsible for these assets.';
  if (!funds.some(fund => fund.fund_code === report?.fields?.fund_cluster)) issues.fund = 'Select a registered batch fund.';
  if (!report?.rows?.length) issues.assets = 'Add at least one asset.';
  if (report?.rows?.length > 200) issues.assets = 'Use no more than 200 assets per report.';
  if (report?.rows?.some(row => row.date_acquired && row.date_acquired.slice(0, 10) > report.as_at)) issues.date = 'The report date must include every selected asset’s acquisition date.';
  const amountIssue = custodianReviewIssues(report).amounts;
  if (amountIssue) issues.amounts = amountIssue;
  if (!confirmed) issues.confirmation = 'Review the selected assets and confirm this batch.';
  return issues;
}
