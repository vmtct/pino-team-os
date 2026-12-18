"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { boApi, BoApiError } from "@/lib/bo-api";
import type { BoBillSummary, BoLearnerLifecycle, BoPathProgram, BoPaymentMethod, BoPaymentTransactionKind, BoProductPlan, BoRunningClass } from "@/lib/bo-model";
import {productPlanLookupLabel} from "@/lib/bo-product-plan-lookup";
import styles from "./bo-subscriptions.module.css";

export type BillingReplayAttempt = { key: string; idempotencyKey: string; action: (key: string) => Promise<unknown>; success: string };
export type BillingReplayState = { pending: BillingReplayAttempt | null; busy: string | null; notice: string | null; error: string | null };
type Props = {
  lifecycle: BoLearnerLifecycle;
  paths: BoPathProgram[];
  classes: BoRunningClass[];
  onChanged: () => Promise<void>;
  replayState: BillingReplayState;
  setReplayState: React.Dispatch<React.SetStateAction<BillingReplayState>>;
};

// PAP-2795: Sale authority lives only in SubscriptionCreateDrawer. This
// compatibility workspace retains existing Plan/Bill presentation and exact
// Payment/Refund replay until the independent Bills replacement is admitted.
export function BillingWorkspace({ lifecycle, onChanged, replayState, setReplayState }: Props) {
  const [plans, setPlans] = useState<BoProductPlan[]>([]);
  const commandFence = useRef(false);
  const { pending, busy, notice, error } = replayState;
  const setPending = (pending: BillingReplayAttempt | null) => setReplayState((state) => ({ ...state, pending }));
  const setBusy = (busy: string | null) => setReplayState((state) => ({ ...state, busy }));
  const setNotice = (notice: string | null) => setReplayState((state) => ({ ...state, notice }));
  const setError = (error: string | null) => setReplayState((state) => ({ ...state, error }));
  const [billRevision, setBillRevision] = useState(0);

  async function loadPlans() { setPlans(await boApi.billingProductPlans()); }
  useEffect(() => { void loadPlans().catch((value) => setError(message(value))); }, []);

  const billIds = useMemo(() => [...new Set(lifecycle.subscriptions
    .map((entry) => /^bill:([0-9a-f-]{36})$/.exec(entry.subscription.commercialReference ?? "")?.[1] ?? null)
    .filter((value): value is string => Boolean(value)))], [lifecycle.subscriptions]);

  async function execute(attempt: BillingReplayAttempt) {
    if (busy) return;
    setBusy(attempt.key); setNotice(null); setError(null);
    try {
      await attempt.action(attempt.idempotencyKey);
      setPending(null); setBillRevision((value) => value + 1);
      await Promise.all([loadPlans(), onChanged()]);
      setNotice(attempt.success);
    } catch (value) {
      const rejected = value instanceof BoApiError && value.structuredResponse && value.status >= 400 && value.status < 500;
      if (rejected) setPending(null);
      setError(message(value));
    } finally { setBusy(null); }
  }

  async function runReplay(key: string, action: (idempotencyKey: string) => Promise<unknown>, success: string) {
    // Guard before React re-renders: simultaneous submissions must share the pending financial command.
    if (commandFence.current || busy) return;
    commandFence.current = true;
    try {
      if (pending) { if (pending.key === key) await execute(pending); return; }
      const attempt = { key, idempotencyKey: crypto.randomUUID(), action, success };
      setPending(attempt); await execute(attempt);
    } finally { commandFence.current = false; }
  }

  async function transact(billId: string, kind: BoPaymentTransactionKind) {
    const raw = window.prompt(kind === "PAYMENT" ? "Số tiền thu (VND)" : "Số tiền hoàn (VND)");
    if (!raw) return;
    const methodRaw = window.prompt("Phương thức: CASH / BANK_TRANSFER / CARD / OTHER", "BANK_TRANSFER")?.trim().toUpperCase();
    if (!isMethod(methodRaw)) { setError("Phương thức thanh toán không hợp lệ."); return; }
    const transactionBody = {
      transactionKind: kind, amountMinor: money(raw), occurredAt: new Date().toISOString(), method: methodRaw,
    };
    await runReplay(`${kind}:${billId}`, (idempotencyKey) => boApi.recordBillingTransaction(billId, transactionBody, idempotencyKey),
      kind === "PAYMENT" ? "Đã ghi nhận thanh toán." : "Đã ghi nhận hoàn tiền.");
  }

  return <section className={styles.billingStack}>
    {notice ? <div className={styles.notice}>{notice}</div> : null}
    {error ? <div className={styles.error}>{error}{pending ? <><br/><button type="button" onClick={() => void execute(pending)}>Retry exact command</button></> : null}</div> : null}

    <section className={styles.createCard}>
      <div className={styles.sectionHead}><div><span>Danh mục</span><h3>Gói học</h3></div><small>Chỉ xem · cập nhật tại Head Office</small></div>
      <div className={styles.billGrid}>
        {plans.map(plan => <article key={plan.id} className={styles.billCard}>
          <strong>{productPlanLookupLabel(plan, plans)}</strong>
          <small>{plan.cadence} buổi/tuần · {plan.termWeeks} tuần · {plan.badge} · {plan.enabled ? "Đang bán" : "Ngừng bán"}</small>
        </article>)}
      </div>
    </section>

    {billIds.length ? <section className={styles.section}>
      <div className={styles.sectionHead}><div><span>Financial ledger</span><h3>Bills</h3></div><small>Payment/Refund là transaction riêng; Subscription không phụ thuộc trạng thái PAID</small></div>
      <div className={styles.billGrid}>{billIds.map((billId) => <BillCard key={billId} billId={billId} revision={billRevision} disabled={Boolean(busy || pending)} onTransaction={transact} />)}</div>
    </section> : null}
  </section>;
}

function BillCard({ billId, revision, disabled, onTransaction }: { billId: string; revision: number; disabled: boolean; onTransaction: (id: string, kind: BoPaymentTransactionKind) => Promise<void> }) {
  const [summary, setSummary] = useState<BoBillSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { let active = true; void boApi.billingBill(billId).then((value) => { if (active) { setSummary(value); setError(null); } }).catch((value) => { if (active) setError(message(value)); }); return () => { active = false; }; }, [billId, revision]);
  if (error) return <article className={styles.billCard}><span>{error}</span></article>;
  if (!summary) return <article className={styles.billCard}><span>Đang tải Bill…</span></article>;
  return <article className={styles.billCard}>
    <div><strong>{summary.paymentState}{summary.isOverdue ? " · OVERDUE" : ""}</strong><small>{summary.bill.dueOn ? `Due ${summary.bill.dueOn}` : "Không có due date"}</small></div>
    <div className={styles.billAmounts}><span>Net <b>{formatVnd(summary.netAmountMinor)}</b></span><span>Đã thu <b>{formatVnd(summary.collectedAmountMinor)}</b></span><span>Còn <b>{formatVnd(summary.balanceMinor)}</b></span></div>
    <div className={styles.actions}><button type="button" disabled={disabled || summary.paymentState === "VOID"} onClick={() => void onTransaction(billId, "PAYMENT")}>Thu tiền</button><button type="button" disabled={disabled || summary.collectedAmountMinor <= 0 || summary.paymentState === "VOID"} onClick={() => void onTransaction(billId, "REFUND")}>Hoàn tiền</button></div>
  </article>;
}

function isMethod(value: string | undefined): value is BoPaymentMethod { return value === "CASH" || value === "BANK_TRANSFER" || value === "CARD" || value === "OTHER"; }
function money(value: string): number { const parsed = Number(value); if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error("Số tiền phải là số nguyên VND không âm."); return parsed; }
function formatVnd(value: number) { return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value); }
function message(value: unknown) { return value instanceof Error ? value.message : "Billing operation failed."; }
