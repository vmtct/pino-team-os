import Image from "next/image";
import { BoProperties } from "@/app/bo/components/BoProperties";
import { formatPinoDateTime } from "@/lib/pino-datetime";
import type { StaffDossierReviewRow, StaffDossierSubmission } from "../workforce/staffs/staff-dossier-review";
import styles from "../bo.module.css";

type Props = { row: StaffDossierReviewRow; submission: StaffDossierSubmission; centerName: string };

export function StaffDossierSubmissionDetail({ row, submission, centerName }: Props) {
  const [year, month, day] = submission.dateOfBirth.split("-");
  const dateOfBirth = year && month && day ? [day, month, year].join("/") : "—";
  const photos = [
    { label: "CCCD · Mặt trước", photo: submission.governmentIdFront },
    { label: "CCCD · Mặt sau", photo: submission.governmentIdBack },
  ];
  return <>
    <section className={styles.panel} aria-label="Thông tin cá nhân">
      <h2>Thông tin cá nhân</h2>
      <BoProperties authority items={[
        { key: "center", label: "Cơ sở đăng ký", value: centerName },
        { key: "legalName", label: "Họ và tên theo CCCD", value: submission.legalName },
        { key: "email", label: "Email cá nhân", value: row.email },
        { key: "mobile", label: "Số điện thoại", value: row.mobile ?? "—" },
        { key: "dateOfBirth", label: "Ngày sinh", value: dateOfBirth },
        { key: "currentAddress", label: "Địa chỉ hiện tại", value: submission.currentAddress },
        { key: "confirmAccuracy", label: "Xác nhận thông tin và đồng ý sử dụng", value: submission.confirmAccuracy ? "Đã xác nhận" : "Chưa xác nhận" },
        { key: "submittedAt", label: "Ngày gửi", value: formatPinoDateTime(row.submittedAt) },
      ]} />
    </section>
    <section className={styles.panel} aria-label="Xác minh CCCD">
      <h2>Xác minh CCCD</h2>
      <BoProperties authority items={[{ key: "governmentId", label: "Số CCCD", value: submission.governmentIdNumber }]} />
      <div className="dsa-detail-group-container">\n        <div className="dsa-detail-group-grid">\n          {photos.map(({ label, photo }) => <div key={label}>\n            <h3>{label}</h3>\n            {photo ? <>\n              <Image unoptimized src={photo.src} alt={label} width={240} height={150} />\n              <p><small>{photo.fileName}</small></p>\n            </> : <p>Chưa có ảnh tải lên.</p>}\n          </div>)}\n        </div>\n      </div>\n    </section>
    <section className={styles.panel} aria-label="Thông tin nhận lương">
      <h2>Thông tin nhận lương</h2>
      <BoProperties authority items={[
        { key: "bankName", label: "Ngân hàng", value: submission.bankName },
        { key: "bankAccount", label: "Số tài khoản", value: submission.bankAccountNumber },
        { key: "holder", label: "Tên chủ tài khoản", value: submission.bankAccountHolder },
        { key: "branch", label: "Chi nhánh", value: submission.bankBranch ?? "—" },
      ]} />
    </section>
  </>;
}
