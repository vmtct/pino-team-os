"use client";
import { FormEvent, useContext, useEffect, useRef, useState } from "react";
import styles from "./staff-register.module.css";
import { submitStaffRegistration } from "@/lib/staff-registration-submit";
import { VIETNAM_REGISTRATION_BANKS } from "@/lib/vietnam-registration-banks";
import { STAFF_GENDER_OPTIONS } from "@/lib/staff-registration-gender";
import { STAFF_REGISTRATION_REVIEW_FIXTURE,StaffRegistrationReviewContext } from "./staff-registration-review-fixture";

type IntakeState = "LOADING" | "OPEN" | "CLOSED";

export default function StaffRegistrationPage() {
  const localReview=useContext(StaffRegistrationReviewContext);
  const [state, setState] = useState<IntakeState>(localReview?"OPEN":"LOADING");
  const [centers, setCenters] = useState<Array<{id:string;displayName:string}>>(localReview?STAFF_REGISTRATION_REVIEW_FIXTURE.centers:[]);
  const [selectedCenterId,setSelectedCenterId]=useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const terminalAttempt = useRef(false);
  const [uncertain, setUncertain] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if(localReview)return;
    void fetch("/api/staff-registration", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as { data?: { enabled?: boolean;centers?:Array<{id:string;displayName:string}> }; error?: { message?: string } };
        if (!response.ok) throw new Error(body.error?.message ?? "Không thể kiểm tra trạng thái đăng ký.");
        const available=body.data?.centers ?? [];
        setCenters(available);
        setState(body.data?.enabled && available.length ? "OPEN" : "CLOSED");
      })
      .catch(() => setState("CLOSED"));
  }, [localReview]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(localReview)return;
    if (inFlight.current || terminalAttempt.current) return;
    inFlight.current = true;
    try {
      const form = new FormData(event.currentTarget);
      setBusy(true); setError("");
      const result = await submitStaffRegistration(form);
      if (result.kind === "accepted") {
        terminalAttempt.current = true;
        setSubmitted(true);
      }
      else if (result.kind === "rejected") setError(result.message);
      else {
        terminalAttempt.current = true;
        setUncertain(true);
        setError("Chưa xác nhận được kết quả gửi hồ sơ. Thông tin vẫn được giữ trên trang này. Vui lòng liên hệ quản lý PINO để kiểm tra trước khi gửi lại.");
      }
    } catch {
      setError("Không thể chuẩn bị hồ sơ nhân sự. Vui lòng kiểm tra thông tin.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return <main className={styles.page}>
    <div className={styles.shell}>
      <header className={styles.header}>
        <img className={styles.brandSigil} src="https://assets.pinohouse.art/core/Pino%20Sigil.png" alt="PINO House" />
        <div><strong>PINO House</strong><span>EMPLOYEE REGISTRATION</span></div>
      </header>

      <section className={styles.intro}>
        <span className={styles.eyebrow}>HỒ SƠ NHÂN SỰ</span>
        <h1>Đăng ký thông tin nhân viên</h1>
        <p>Vui lòng cung cấp thông tin chính xác theo giấy tờ cá nhân. Hồ sơ chỉ được dùng cho mục đích quản lý nhân sự, xác minh và thanh toán.</p>
        <div className={`${styles.status} ${state === "OPEN" ? styles.statusOpen : ""}`}>
          <i />{state === "LOADING" ? "Đang kiểm tra trạng thái" : state === "OPEN" ? "Đang tiếp nhận hồ sơ" : "Tạm ngưng tiếp nhận hồ sơ"}
        </div>
      </section>

      {state === "CLOSED" ? <section className={styles.notice}>
        <strong>Đăng ký nhân viên hiện đang đóng</strong>
        <p>Vui lòng liên hệ quản lý PINO House để được mở lại đường dẫn đăng ký.</p>
      </section> : null}

      {state === "OPEN" && submitted ? <section className={styles.notice}>
        <div className={styles.successIcon}>✓</div>
        <strong>Hồ sơ đã được gửi</strong>
        <p>Quản lý sẽ kiểm tra thông tin, xác minh hồ sơ và cấp quyền truy cập nếu được duyệt.</p>
      </section> : null}
      {state === "OPEN" && !submitted ? <form className={styles.form} onSubmit={submit}>
        <section className={styles.section}>
          <div className={styles.sectionHead}><span>01</span><div><h2>Thông tin cá nhân</h2><p>Thông tin cơ bản để tạo hồ sơ nhân sự.</p></div></div>
          <div className={styles.grid}>
            <label className={styles.span2}>Cơ sở đăng ký<select name="selectedCenterId" required value={selectedCenterId} onChange={e=>setSelectedCenterId(e.target.value)} disabled={busy}>
              <option value="">Chọn cơ sở</option>
              {centers.map(center=><option key={center.id} value={center.id}>{center.displayName}</option>)}
            </select></label>
            <label className={styles.span2}>Họ và tên theo CCCD<input name="legalName" autoComplete="name" maxLength={160} required /></label>
            <label>Email cá nhân<input name="email" type="email" autoComplete="email" maxLength={320} required /></label>
            <label>Số điện thoại<input name="mobile" type="tel" autoComplete="tel" maxLength={30} required /></label>
            <label>Ngày sinh<input name="dateOfBirth" type="date" required /></label>
            {localReview&&<label>Giới tính<select name="gender" defaultValue=""><option value="">Chưa cung cấp</option>{STAFF_GENDER_OPTIONS.map(v=><option key={v.value} value={v.value}>{v.label}</option>)}</select></label>}
            <label className={styles.span2}>Địa chỉ hiện tại<textarea name="currentAddress" rows={3} maxLength={500} required /></label>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHead}><span>02</span><div><h2>Xác minh CCCD</h2><p>Ảnh rõ nét, đầy đủ bốn góc và không che thông tin.</p></div></div>
          <div className={styles.grid}>
            <label className={styles.span2}>Số CCCD<input name="governmentIdNumber" inputMode="numeric" pattern="[0-9]{9,12}" maxLength={12} required /></label>
            <UploadField name="governmentIdFront" title="CCCD · Mặt trước" disabled={localReview} />
            <UploadField name="governmentIdBack" title="CCCD · Mặt sau" disabled={localReview} />
          </div>
          <p className={styles.privateNote}>Ảnh CCCD được lưu ở vùng tài liệu riêng tư; hệ thống không công khai file hoặc URL tải trực tiếp.</p>
        </section>
        <section className={styles.section}>
          <div className={styles.sectionHead}><span>03</span><div><h2>Thông tin nhận lương</h2><p>Tài khoản ngân hàng chính chủ dùng cho thanh toán.</p></div></div>
          <div className={styles.grid}>
            <label>Ngân hàng<select name="bankName" defaultValue="" required disabled={busy}><option value="">Chọn ngân hàng</option>{VIETNAM_REGISTRATION_BANKS.map(bank => <option key={bank.bin} value={bank.name}>{bank.label}</option>)}</select></label>
            <label>Số tài khoản<input name="bankAccountNumber" inputMode="numeric" maxLength={34} required /></label>
            <label className={styles.span2}>Tên chủ tài khoản<input name="bankAccountHolder" maxLength={160} required /></label>
            <label className={styles.span2}>Chi nhánh <span className={styles.optional}>Không bắt buộc</span><input name="bankBranch" maxLength={160} /></label>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHead}><span>04</span><div><h2>Tài khoản đăng nhập</h2><p>Tự đặt mật khẩu dùng để đăng nhập PINO Team sau khi hồ sơ được duyệt.</p></div></div>
          <div className={styles.grid}>
            <label>Mật khẩu<input disabled={localReview} name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required /></label>
            <label>Xác nhận mật khẩu<input disabled={localReview} name="confirmPassword" type="password" autoComplete="new-password" minLength={10} maxLength={128} required /></label>
          </div>
          <p className={styles.privateNote}>Mật khẩu không được lưu dưới dạng văn bản thuần. Hồ sơ chờ duyệt chỉ giữ thông tin xác thực đã được Core chuẩn bị an toàn.</p>
        </section>

        <label className={styles.consent}>
          <input type="checkbox" name="confirmAccuracy" value="yes" required />
          <span>Tôi xác nhận các thông tin trên là chính xác và đồng ý để PINO House sử dụng cho mục đích quản lý nhân sự, xác minh hồ sơ và thanh toán liên quan đến công việc.</span>
        </label>
        {error ? <div className={styles.error} role="alert">{error}</div> : null}
        {localReview?<><p className={styles.privateNote}>Dữ liệu mẫu M1 · Không gửi hồ sơ thật.</p><button className={styles.submit} type="button" disabled>Gửi hồ sơ nhân sự</button></>:<button className={styles.submit} disabled={busy || uncertain}>{busy ? "Đang gửi hồ sơ…" : uncertain ? "Chưa xác nhận kết quả" : "Gửi hồ sơ nhân sự"}<span>→</span></button>}
        <small className={styles.submitNote}>Việc gửi hồ sơ chưa tạo tài khoản hoặc cấp quyền. Tài khoản chỉ được provision khi Manager duyệt hồ sơ.</small>
      </form> : null}

      <footer className={styles.footer}>Đã có tài khoản? {localReview?<span>Đăng nhập Staff</span>:<a href="/staff-login">Đăng nhập Staff</a>}</footer>
    </div>
  </main>;
}

function UploadField({ name, title, disabled=false }: { name: string; title: string; disabled?: boolean }) {
  const [fileName, setFileName] = useState("");
  return <label className={styles.upload}>
    <span>{title}</span>
    <input disabled={disabled} name={name} type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => setFileName(event.target.files?.[0]?.name ?? "")} />
    <div><strong>{fileName || "Chọn hoặc chụp ảnh"}</strong><small>JPG, PNG hoặc WEBP · tối đa 5 MB</small></div>
  </label>;
}
