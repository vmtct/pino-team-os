import { TddRegistry } from "@/lib/workspace-schema";
import { specialtyDefinition, verifySpecialtyExtension } from "../../../shared/learning/specialties/schema";
export * from "../../../shared/learning/specialties/schema";
const specialtyRegistry = new TddRegistry(verifySpecialtyExtension);
export const specialtySchema = specialtyRegistry.register({ ...specialtyDefinition, data: {
  id: "ho-v2-specialty-reader-unavailable",
  list: async () => { throw new Error("SPECIALTY_V2_READER_UNAVAILABLE"); },
  detail: async () => { throw new Error("SPECIALTY_V2_READER_UNAVAILABLE"); },
}});
