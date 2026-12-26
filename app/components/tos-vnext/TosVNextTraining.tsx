"use client";

import {StaffAcademy} from "./StaffAcademy";
import css from "./training.module.css";

export function TosVNextTraining({centerId = ""}: {centerId?: string} = {}) {
  return (
    <div className={css.bodyScroll}>
      {centerId ? (
        <StaffAcademy key={centerId} centerId={centerId} />
      ) : (
        <p role="status">Chọn trung tâm để mở Học viện PINO.</p>
      )}
    </div>
  );
}

export default TosVNextTraining;
