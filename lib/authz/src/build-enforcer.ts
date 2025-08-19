import type { Enforcer } from "casbin";
import { newEnforcer } from "casbin";
import path from "node:path";

export async function buildEnforcer(): Promise<Enforcer> {
  const modelPath = path.resolve(__dirname, "../model/model.conf");
  const policyPath = path.resolve(__dirname, "../policy/policy.csv");
  const enforcer = await newEnforcer(modelPath, policyPath);
  return enforcer;
}
