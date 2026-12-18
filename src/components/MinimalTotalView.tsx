import { useState } from 'react';
import {
  buildFinancialTransactionsLedger,
  calculateFileAmountSummary,
  formatPGK,
  type BillingFile,
  type FinancialTransactionCategory,
  type InvoiceRecord,
} from '../utils/billing';

interface MinimalTotalViewProps {
  title: 'Amount' | 'Transactions';
  combinedTotal: number;
  files: BillingFile[];
  invoices: InvoiceRecord[];
  selectedFileId: number | null;
  onSelectFile: (fileId: number | null) => void;
}

type TransactionFilter = 'all' | FinancialTransactionCategory;

export function MinimalTotalView({
  title,
  combinedTotal,
  files,
  invoices,
  selectedFileId,
  onSelectFile,
}: MinimalTotalViewProps) {
  const [txFilter, setTxFilter] = useState<TransactionFilter>('all');

  if (title === 'Amount') {
    const activeFile =
      (selectedFileId !== null ? files.find((f) => f.id === selectedFileId) : undefined) ??
      files[0] ??
      null;
    const fileInvoices = activeFile ? invoices.filter((inv) => inv.fileId === activeFile.id) : [];
    const summary = activeFile ? calculateFileAmountSummary(activeFile, fileInvoices) : null;

    return (
      <section aria-labelledby="minimal-view-heading" className="fade-view space-y-5">
        <div className="border border-border bg-surface p-6 space-y-4 cursor-card">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-border">
            <div>
              <h2 id="minimal-view-heading" className="text-xl font-bold text-ink">
                Amount — Fee & Charge Breakdown
              </h2>
              <p className="text-xs text-muted mt-1">
                Fee and charge calculation breakdown for the active/selected billing file in PGK.
              </p>
            </div>

            <div className="w-full sm:w-72">
              <label
                htmlFor="amount-file-select"
                className="block text-xs font-medium text-muted mb-1"
              >
                Active / Selected Billing File
              </label>
              <select
                id="amount-file-select"
                value={activeFile ? String(activeFile.id) : ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  onSelectFile(Number.isFinite(id) && id > 0 ? id : null);
                }}
                disabled={files.length === 0}
                className="w-full border border-border bg-input text-ink px-2.5 py-1.5 text-xs"
              >
                {files.length === 0 ? (
                  <option value="">No billing files available</option>
                ) : (
                  files.map((file) => (
                    <option key={file.id} value={String(file.id)}>
                      {file.title}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {!activeFile || !summary ? (
            <div className="py-4 space-y-2">
              <p className="text-sm text-muted">
                No billing files found. Create a billing file under Billing to view fee and charge
                calculations.
              </p>
              <p className="text-2xl font-bold text-ink tabular-nums" data-testid="amount-total">
                {formatPGK(0)}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border border-border bg-row-alt px-4 py-3 text-xs">
                <div>
                  <span className="block text-muted">Matter / File</span>
                  <span className="font-semibold text-ink">{activeFile.title}</span>
                </div>
                <div>
                  <span className="block text-muted">Client & Court Ref</span>
                  <span className="font-medium text-ink">
                    {activeFile.clientName?.trim() || 'Not linked'}
                    {activeFile.courtReference ? ` • ${activeFile.courtReference}` : ''}
                  </span>
                </div>
                <div>
                  <span className="block text-muted">Agreed Unit Rate</span>
                  <span className="font-medium text-ink tabular-nums">
                    {formatPGK(activeFile.fixedUnitRate)} / unit
                  </span>
                </div>
                <div>
                  <span className="block text-muted">Tax & Fee Arrangement</span>
                  <span className="font-medium text-ink">
                    {summary.gstApplicable
                      ? `${Math.round(summary.gstRate * 100)}% GST`
                      : 'GST Exempt'}{' '}
                    • {activeFile.feeArrangement || 'Hourly (6-min units)'}
                  </span>
                </div>
              </div>

              <div className="border border-border divide-y divide-border text-sm">
                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium text-ink">Professional Fees (Time Entries)</div>
                    <div className="text-xs text-muted">
                      {summary.timeUnitsTotal} unit{summary.timeUnitsTotal === 1 ? '' : 's'} (
                      {summary.timeHoursTotal.toFixed(2)} hrs) across {summary.timeEntryCount}{' '}
                      entr{summary.timeEntryCount === 1 ? 'y' : 'ies'}
                    </div>
                  </div>
                  <div
                    className="font-semibold text-ink tabular-nums"
                    data-testid="amount-professional-fees"
                  >
                    {formatPGK(summary.professionalFees)}
                  </div>
                </div>

                {summary.discountAmount > 0 && (
                  <div className="px-4 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-ink">Fee Discount Applied</div>
                      <div className="text-xs text-muted">Applied on issued billing invoices</div>
                    </div>
                    <div className="font-medium text-ink tabular-nums">
                      - {formatPGK(summary.discountAmount)}
                    </div>
                  </div>
                )}

                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium text-ink">
                      {summary.gstApplicable
                        ? `${Math.round(summary.gstRate * 100)}% GST (on Professional Fees)`
                        : '10% GST (Exempt)'}
                    </div>
                    <div className="text-xs text-muted">
                      {summary.gstApplicable
                        ? 'PNG Goods & Services Tax applied to taxable fees'
                        : 'Matter marked GST exempt'}
                    </div>
                  </div>
                  <div className="font-semibold text-ink tabular-nums" data-testid="amount-gst">
                    {formatPGK(summary.gstAmount)}
                  </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium text-ink">Disbursements</div>
                    <div className="text-xs text-muted">
                      {summary.disbursementEntryCount} disbursement entr
                      {summary.disbursementEntryCount === 1 ? 'y' : 'ies'}
                    </div>
                  </div>
                  <div
                    className="font-semibold text-ink tabular-nums"
                    data-testid="amount-disbursements"
                  >
                    {formatPGK(summary.disbursements)}
                  </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-4 bg-row-alt/50">
                  <div className="font-medium text-ink">
                    Gross Charges (Fees + GST + Disbursements)
                  </div>
                  <div
                    className="font-semibold text-ink tabular-nums"
                    data-testid="amount-gross-total"
                  >
                    {formatPGK(summary.grossChargeTotal)}
                  </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium text-ink">Retainer Applied</div>
                    <div className="text-xs text-muted">
                      Trust balance held: {formatPGK(summary.retainerBalanceAvailable)} • Remaining
                      after unbilled drawdown: {formatPGK(summary.remainingRetainer)}
                    </div>
                  </div>
                  <div
                    className="font-semibold text-ink tabular-nums"
                    data-testid="amount-retainer-applied"
                  >
                    - {formatPGK(summary.retainerApplied)}
                  </div>
                </div>

                <div className="px-4 py-4 flex items-center justify-between gap-4 bg-row-alt">
                  <div>
                    <div className="font-bold text-ink">Net Balance (PGK)</div>
                    <div className="text-xs text-muted">
                      Balance payable after GST, disbursements, and retainer offset
                    </div>
                  </div>
                  <div
                    className="text-2xl font-bold text-ink tabular-nums"
                    data-testid="amount-total"
                  >
                    {formatPGK(summary.netBalance)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  const allLedgerItems = buildFinancialTransactionsLedger(files, invoices);
  const filteredItems =
    txFilter === 'all'
      ? allLedgerItems
      : allLedgerItems.filter((item) => item.category === txFilter);

  const timeEntriesCount = allLedgerItems.filter((i) => i.category === 'timesheet').length;
  const disbursementsCount = allLedgerItems.filter((i) => i.category === 'disbursement').length;
  const retainerCount = allLedgerItems.filter((i) => i.category === 'retainer').length;
  const invoiceCount = allLedgerItems.filter((i) => i.category === 'invoice').length;

  const filterButtons: Array<{ key: TransactionFilter; label: string; count: number }> = [
    { key: 'all', label: 'All Entries', count: allLedgerItems.length },
    { key: 'timesheet', label: 'Time Entries', count: timeEntriesCount },
    { key: 'disbursement', label: 'Disbursements', count: disbursementsCount },
    { key: 'retainer', label: 'Retainer Movements', count: retainerCount },
    { key: 'invoice', label: 'Billed Amounts', count: invoiceCount },
  ];

  return (
    <section aria-labelledby="minimal-view-heading" className="fade-view space-y-5">
      <div className="border border-border bg-surface p-6 cursor-card">
        <h2 id="minimal-view-heading" className="text-xl font-bold text-ink mb-2">
          Transactions
        </h2>
        <p className="text-sm text-muted mb-1">Combined Total Across All Billed Files</p>
        <p className="text-2xl font-bold text-ink tabular-nums" data-testid="transactions-total">
          {formatPGK(combinedTotal)}
        </p>
      </div>

      <div className="border border-border bg-surface p-6 space-y-4 cursor-card">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
          <div>
            <h3 className="text-sm font-bold text-ink">
              Individual Financial Entries Across Billed Files
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Time entries, disbursements, retainer movements, and billed invoice totals.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter transactions">
            {filterButtons.map((btn) => {
              const active = txFilter === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setTxFilter(btn.key)}
                  aria-pressed={active}
                  className={`border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    active
                      ? 'border-accent bg-accent text-accent-ink hover:bg-accent-hover'
                      : 'border-border bg-input text-ink hover:bg-row-alt'
                  }`}
                >
                  {btn.label} ({btn.count})
                </button>
              );
            })}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <p className="text-xs text-muted py-4">
            No financial transactions recorded for this filter yet.
          </p>
        ) : (
          <div className="max-h-96 overflow-y-auto overflow-x-auto border border-border">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-row-alt border-b border-border sticky top-0">
                <tr>
                  <th className="px-3 py-2 font-semibold text-ink whitespace-nowrap">Date</th>
                  <th className="px-3 py-2 font-semibold text-ink">Billing File / Matter</th>
                  <th className="px-3 py-2 font-semibold text-ink whitespace-nowrap">Type</th>
                  <th className="px-3 py-2 font-semibold text-ink">Description & Ref</th>
                  <th className="px-3 py-2 font-semibold text-ink whitespace-nowrap">Status</th>
                  <th className="px-3 py-2 font-semibold text-ink text-right whitespace-nowrap">
                    Amount (PGK)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    data-testid="transaction-ledger-row"
                    className="even:bg-row-alt"
                  >
                    <td className="px-3 py-2 text-ink whitespace-nowrap tabular-nums">
                      {item.date}
                    </td>
                    <td className="px-3 py-2 text-ink">
                      <div className="font-medium">{item.fileTitle}</div>
                      <div className="text-[11px] text-muted">{item.clientName}</div>
                    </td>
                    <td className="px-3 py-2 text-ink whitespace-nowrap">{item.categoryLabel}</td>
                    <td className="px-3 py-2 text-ink">
                      <div>{item.description}</div>
                      {item.reference && (
                        <div className="text-[11px] text-muted">{item.reference}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-muted whitespace-nowrap">{item.status}</td>
                    <td className="px-3 py-2 text-right font-semibold text-ink whitespace-nowrap tabular-nums">
                      {item.amount < 0
                        ? `- ${formatPGK(Math.abs(item.amount))}`
                        : formatPGK(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

