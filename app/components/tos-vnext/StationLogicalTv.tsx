"use client";
/** PAP-1753 / PAP-1758 · Epic PAP-650 PNR-TV.
 * Only a logical TV listing; no display lookup, pairing, device command or Viewer ACL.
 * Current backend has no shared logical-TV projection: callers pass [] and stay fail-closed.
 */
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faShieldHalved, faTv } from "@fortawesome/free-solid-svg-icons";
import {
  visibleLogicalTvs, type LogicalTvListItem,
} from "@/lib/pnr-tv-logical-visibility";
import { formatTvPolicyViewerPath } from "@/lib/pinoria-tv-viewer-link";
import styles from "./StationLogicalTv.module.css";

export function StationLogicalTv({tvs=[],centerId,centerName,authorizedCenterIds,readStatus="unverified",viewerEnabled=true}:{
  tvs?: readonly LogicalTvListItem[];
  centerId: string | null;
  centerName: string;
  authorizedCenterIds: readonly string[];
  readStatus?:"unverified"|"loading"|"ready"|"error";viewerEnabled?:boolean;
}){
  const authorized=Boolean(centerId && authorizedCenterIds.includes(centerId));
  const rows=visibleLogicalTvs(tvs,centerId,authorizedCenterIds);
  return <div data-pnr-tv-model="logical" data-pnr-tv-source={readStatus==="ready"?"core-authorized":readStatus==="loading"?"loading":"awaiting-core"} className={styles.layout}>
    <section className={styles.panel}>
      <div className={styles.heading}><h3>TV tại Center</h3><span>Danh sách TV logic</span></div>
      {!authorized?<div className={styles.empty} role="status">
        Chưa xác minh Center được cấp quyền. Không hiển thị TV.
      </div>:readStatus==="loading"?<div className={styles.empty} role="status">
        Đang tải danh sách TV được Core xác thực cho Center…
      </div>:readStatus==="error"?<div className={styles.empty} role="alert">
        Không thể xác minh danh sách TV tại Center này. Vui lòng kiểm tra quyền truy cập.
      </div>:rows.length===0?<div className={styles.empty} role="status">
        <strong>Chưa có TV khả dụng tại Center này</strong>
        <span>Core chưa trả về TV được cấp quyền tại Center này.</span>
      </div>:<div className={styles.list}>{rows.map(row=><article key={row.tvId}
        className={styles.card} data-pnr-tv-logical-id={row.tvId}>
        <span className={styles.icon} aria-hidden="true"><FontAwesomeIcon icon={faTv}/></span>
        <div className={styles.copy}><strong>{row.name}</strong><span>{centerName} · TV dùng chung nhiều Center</span></div>
        {viewerEnabled&&readStatus==="ready" && row.visibilityScope==="CENTER" && (row.tvId==="tvp1-center-"+centerId||row.tvId==="tvp2-house-ambient-"+centerId) && formatTvPolicyViewerPath(row.tvId)
          ?<a className={styles.viewer} href={formatTvPolicyViewerPath(row.tvId)!} target="_blank" rel="noopener noreferrer" aria-label={"Mở TV "+row.name}>Mở TV</a>
          :<button type="button" className={styles.viewer} disabled aria-label={"Mở TV "+row.name}>Mở TV</button>}
      </article>)}</div>}
    </section>
    <aside className={styles.note} role="status"><strong><FontAwesomeIcon icon={faShieldHalved}/> Quyền xem</strong>
      {!viewerEnabled&&<p role="status">{"Danh s\u00e1ch TV \u0111\u00e3 k\u1ebft n\u1ed1i; Viewer ch\u01b0a \u0111\u01b0\u1ee3c m\u1edf trong b\u1ea3n n\u00e0y."}</p>}
      <p>Core xác thực tài khoản TOS, Center và quyền xem Policy khi mở TV.</p>
    </aside>
  </div>;
}
