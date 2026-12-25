import { Platform, Share } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Loan, LoanSummary, Person } from '../types';
import {
  formatDayCountLabel,
  formatDisplayDate,
  formatDuration,
  formatINR,
  formatInterestTypeLabel,
  formatRateLabel,
} from '../utils/format';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a clean, WhatsApp-friendly text summary for a single loan ledger.
 */
export function buildTextStatement(
  loan: Loan,
  person: Person | undefined,
  summary: LoanSummary
): string {
  const dirLabel = loan.direction === 'GIVEN' ? 'Money Given (Diya)' : 'Money Borrowed (Liya)';
  const lines = [
    `📒 *ByajBook — Ledger Summary*`,
    `Name: ${person?.name ?? 'Unknown'}`,
    `Type: ${dirLabel}`,
    `Status: ${loan.status === 'SETTLED' ? 'Settled' : 'Active'}`,
    `Start Date: ${formatDisplayDate(loan.startDate)}`,
    `As of Date: ${formatDisplayDate(summary.asOfDate)} (${formatDuration(summary.elapsedMonths, summary.elapsedDaysRemainder)})`,
    `Rate: ${formatRateLabel(loan.interestRate, loan.rateUnit)} · ${formatInterestTypeLabel(loan.interestType)} (${formatDayCountLabel(loan.dayCountRule)})`,
    ``,
    `Original Principal: ${formatINR(summary.originalPrincipalPaise)}`,
  ];

  if (summary.totalTopUpsPaise > 0) {
    lines.push(`Added (Top-Ups): +${formatINR(summary.totalTopUpsPaise)}`);
  }
  if (summary.totalPrincipalRepaidPaise > 0) {
    lines.push(`Principal Repaid: -${formatINR(summary.totalPrincipalRepaidPaise)}`);
  }
  lines.push(`Total Byaj Accrued: ${formatINR(summary.totalInterestAccruedPaise)}`);
  if (summary.totalInterestPaidPaise > 0) {
    lines.push(`Byaj Paid: -${formatINR(summary.totalInterestPaidPaise)}`);
  }

  lines.push(`──────────────────`);
  if (loan.status === 'SETTLED') {
    lines.push(`Settled On: ${formatDisplayDate(loan.settledDate)}`);
    lines.push(`Balance Due: ₹0`);
  } else {
    lines.push(`Principal Remaining: ${formatINR(summary.currentPrincipalPaise)}`);
    lines.push(`Byaj Remaining: ${formatINR(summary.interestDuePaise)}`);
    lines.push(`*Total Balance Due: ${formatINR(summary.totalPayablePaise)}*`);
  }

  if (summary.timeline.length > 1) {
    lines.push(``);
    lines.push(`*Entries:*`);
    for (const item of summary.timeline) {
      const noteText = item.note ? ` (${item.note})` : '';
      lines.push(`• ${formatDisplayDate(item.date)} — ${item.label}: ${formatINR(item.amountPaise)}${noteText}`);
    }
  }

  lines.push(``);
  lines.push(`Generated with ByajBook (Personal Record-Keeping Tool)`);
  return lines.join('\n');
}

export async function shareTextSummary(
  loan: Loan,
  person: Person | undefined,
  summary: LoanSummary
): Promise<void> {
  const message = buildTextStatement(loan, person, summary);
  await Share.share({
    message,
    title: `ByajBook Statement - ${person?.name ?? 'Ledger'}`,
  });
}

/**
 * Generates an audit-clean printable HTML PDF statement and opens the native share sheet.
 */
export async function exportPdfStatement(
  loan: Loan,
  person: Person | undefined,
  summary: LoanSummary
): Promise<{ supported: boolean; message?: string }> {
  const dirLabel = loan.direction === 'GIVEN' ? 'Money Given (Diya)' : 'Money Borrowed (Liya)';
  const rowsHtml = summary.timeline
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(formatDisplayDate(item.date))}</td>
        <td>${escapeHtml(item.label)}${item.note ? `<div class="note">${escapeHtml(item.note)}</div>` : ''}</td>
        <td class="num">${escapeHtml(formatINR(item.amountPaise))}</td>
        <td class="num">${escapeHtml(formatINR(item.principalAfterPaise))}</td>
      </tr>`
    )
    .join('');

  const html = `
  <!DOCTYPE html>
  <html>
    <head>
      <meta charset="utf-8" />
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1A1F1C; padding: 28px; }
        .header { border-bottom: 2px solid #1B5E43; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
        h1 { margin: 0; font-size: 22px; color: #1B5E43; }
        .sub { color: #555E58; font-size: 12px; margin-top: 4px; }
        .badge { display: inline-block; padding: 4px 10px; border-radius: 99px; font-size: 12px; font-weight: 600; background: #E6F2EC; color: #1B5E43; }
        .grid { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }
        .card { flex: 1 1 28%; background: #F7F5F0; border: 1px solid #E2DDD2; border-radius: 10px; padding: 12px; }
        .card .k { font-size: 11px; text-transform: uppercase; letter-spacing: 0.4px; color: #555E58; }
        .card .v { font-size: 18px; font-weight: 700; margin-top: 4px; }
        .meta { font-size: 13px; color: #333; line-height: 1.6; margin-bottom: 18px; }
        table { width: 100%; border-collapse: collapse; font-size: 13px; }
        th { text-align: left; border-bottom: 2px solid #CBC4B5; padding: 8px 6px; color: #555E58; font-size: 11px; text-transform: uppercase; }
        td { border-bottom: 1px solid #E2DDD2; padding: 10px 6px; vertical-align: top; }
        .num { text-align: right; white-space: nowrap; }
        .note { color: #555E58; font-size: 11px; margin-top: 2px; }
        .footer { margin-top: 28px; font-size: 11px; color: #7E8680; text-align: center; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>ByajBook Statement</h1>
          <div class="sub">Personal Ledger &amp; Byaj Record · As of ${escapeHtml(formatDisplayDate(summary.asOfDate))}</div>
        </div>
        <div class="badge">${escapeHtml(dirLabel)}</div>
      </div>

      <div class="meta">
        <strong>Person:</strong> ${escapeHtml(person?.name ?? 'Unknown')}${person?.phone ? ` (${escapeHtml(person.phone)})` : ''}<br/>
        <strong>Start Date:</strong> ${escapeHtml(formatDisplayDate(loan.startDate))} · <strong>Elapsed:</strong> ${escapeHtml(formatDuration(summary.elapsedMonths, summary.elapsedDaysRemainder))}<br/>
        <strong>Interest Rule:</strong> ${escapeHtml(formatRateLabel(loan.interestRate, loan.rateUnit))} · ${escapeHtml(formatInterestTypeLabel(loan.interestType))} · ${escapeHtml(formatDayCountLabel(loan.dayCountRule))}<br/>
        <strong>Status:</strong> ${loan.status === 'SETTLED' ? `Settled on ${escapeHtml(formatDisplayDate(loan.settledDate))}` : 'Active'}
      </div>

      <div class="grid">
        <div class="card">
          <div class="k">Principal Remaining</div>
          <div class="v">${escapeHtml(formatINR(summary.currentPrincipalPaise))}</div>
        </div>
        <div class="card">
          <div class="k">Byaj Due</div>
          <div class="v">${escapeHtml(formatINR(summary.interestDuePaise))}</div>
        </div>
        <div class="card">
          <div class="k">Total Balance Due</div>
          <div class="v">${escapeHtml(formatINR(summary.totalPayablePaise))}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Description</th>
            <th class="num">Amount</th>
            <th class="num">Principal After</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="footer">
        ByajBook is a personal record-keeping &amp; calculation diary. Please verify totals mutually before settlement.
      </div>
    </body>
  </html>`;

  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return { supported: true, message: 'Opened print / Save as PDF dialog.' };
  }

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    return { supported: false, message: 'Sharing is not available on this device.' };
  }
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: `Share ByajBook PDF — ${person?.name ?? 'Ledger'}`,
    UTI: 'com.adobe.pdf',
  });
  return { supported: true };
}
