import type { StaffCurrentProfile } from "./staff-current-profile-read";
import { formatPinoDateOnly } from "./pino-datetime";

type Person = NonNullable<StaffCurrentProfile["person"]>;
const pad = (value: number) => String(value).padStart(2, "0");

/** Preserve canonical birth precision: never manufacture a month or day. */
export function currentStaffBirthLabel(person: Person | null): string | null {
  if (!person || person.birthPrecision === "UNKNOWN" || person.birthYear === null) return null;
  if (person.birthPrecision === "YEAR_ONLY") return String(person.birthYear);
  if (person.birthMonth === null) return null;
  if (person.birthPrecision === "YEAR_MONTH") return pad(person.birthMonth) + "/" + person.birthYear;
  if (person.birthPrecision !== "FULL_DATE" || person.birthDay === null) return null;
  return formatPinoDateOnly(person.birthYear + "-" + pad(person.birthMonth) + "-" + pad(person.birthDay));
}

/** Presentation only; directory and immutable registration evidence remain separate. */
export function currentStaffProperties(profile: StaffCurrentProfile) {
  const person = profile.person;
  return [
    { key: "fullName", label: "Họ và tên hiện tại", value: person?.fullName ?? null },
    { key: "email", label: "Email cá nhân", value: profile.email },
    { key: "mobile", label: "Số điện thoại", value: person?.mobile ?? null },
    { key: "birthDate", label: "Ngày sinh", value: currentStaffBirthLabel(person) },
    { key: "gender", label: "Giới tính", value: person?.gender === "MALE" ? "Nam" : person?.gender === "FEMALE" ? "Nữ" : null },
    { key: "currentAddress", label: "Địa chỉ hiện tại", value: profile.currentAddress },
  ];
}
