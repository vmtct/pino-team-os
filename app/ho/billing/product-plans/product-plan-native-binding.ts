import { TddRegistry } from "@/lib/workspace-schema";
import { definition } from "../../../shared/billing/product-plans/product-plan-native-binding";
export * from "../../../shared/billing/product-plans/product-plan-native-binding";
export const nativePlanRegistry=new TddRegistry();
export const nativePlanSchema=nativePlanRegistry.register(definition);
