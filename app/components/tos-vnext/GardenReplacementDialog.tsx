"use client";

import {useEffect, useId, useRef, useState} from "react";
import styles from "./classroom.module.css";

type Props = {
  learnerName: string;
  slot: string;
  seedName: string;
  onCancel: () => void;
  onConfirm: (consent: {confirmLoss: true}) => Promise<void>;
};

// Mount for one immutable selection. Parent dismisses on success and reloads the garden.
export function GardenReplacementDialog({learnerName,slot,seedName,onCancel,onConfirm}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const locked = useRef(false);
  const [phase,setPhase] = useState<"ready"|"saving"|"uncertain">("ready");
  const title = useId();
  const warning = useId();
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  },[]);
  async function confirm() {
    if (locked.current) return;
    locked.current = true;
    setPhase("saving");
    try {
      await onConfirm({confirmLoss:true});
    } catch {
      setPhase("uncertain");
    }
  }
  return <dialog ref={dialog} aria-labelledby={title} aria-describedby={warning}
    onCancel={event => {event.preventDefault(); if (phase!=="saving") onCancel();}}>
    <h2 id={title}>Thay cây ở ô {slot}?</h2>
    <p>Vườn của {learnerName}</p>
    <p id={warning}>Cây hiện tại sẽ mất và bạn sẽ dùng 1 hạt giống {seedName} để trồng cây mới.</p>
    {phase==="uncertain" && <p role="alert">Chưa xác minh được kết quả. Hãy mở lại vườn để kiểm tra trước khi thử tiếp.</p>}
    <div className={styles.assignFooter}>
      <button type="button" disabled={phase==="saving"} onClick={onCancel}>
        {phase==="uncertain"?"Đóng":"Hủy, giữ cây hiện tại"}
      </button>
      {phase!=="uncertain" && <button type="button" className={styles.primaryButtonWide}
        disabled={phase==="saving"} onClick={confirm}>
        {phase==="saving"?"Đang thay cây…":"Xác nhận thay cây"}
      </button>}
    </div>
  </dialog>;
}
