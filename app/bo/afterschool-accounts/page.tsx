import {AfterschoolAccounts} from "./AfterschoolAccounts";
/** PAP-2750: shared staff pilot uses the existing Center-scoped native directory.
 * Synthetic PII review remains isolated local tooling. */
export const dynamic="force-dynamic";
export default async function AfterschoolAccountsPage(){
 return <AfterschoolAccounts />;
}
