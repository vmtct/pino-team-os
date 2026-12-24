import { TddRegistry } from "@/lib/workspace-schema";
import { missionDefinition } from "../../../shared/learning/missions/schema";
export * from "../../../shared/learning/missions/schema";
const missionRegistry = new TddRegistry();
export const missionSchema = missionRegistry.register({ ...missionDefinition, data: {
  id: "ho-core-global-mission-catalog-readonly",
  list: async () => { throw new Error("Requires authenticated HO mission adapter"); },
  detail: async () => { throw new Error("Requires authenticated HO mission adapter"); },
} });
