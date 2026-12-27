/** Non-interactive placeholder. No record cells or counts before a verified read. */
export function BoTablePending() {
  return <div data-bo-table-pending="" role="status" aria-label="Đang tải danh sách" aria-busy="true">
    {Array.from({length: 6}, (_, index) => <div key={index} aria-hidden="true">
      <span /><span /><span />
    </div>)}
  </div>;
}
