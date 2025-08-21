import type { Enforcer } from "casbin";
import { newEnforcer } from "casbin";
import path from "node:path";

export async function buildEnforcer(): Promise<Enforcer> {
  let modelPath: string;
  let policyPath: string;

  const modelEnv = process.env.ENFORCER_MODEL_PATH;
  const policyEnv = process.env.ENFORCER_POLICY_PATH;

  if (typeof modelEnv === 'string' && modelEnv.trim() !== '') {
    modelPath = path.isAbsolute(modelEnv)
      ? modelEnv
      : path.resolve(process.cwd(), modelEnv);
  } else {
    modelPath = path.resolve(__dirname, "../model/model.conf");
  }

  if (typeof policyEnv === 'string' && policyEnv.trim() !== '') {
    policyPath = path.isAbsolute(policyEnv)
      ? policyEnv
      : path.resolve(process.cwd(), policyEnv);
  } else {
    policyPath = path.resolve(__dirname, "../policy/policy.csv");
  }

  return await newEnforcer(modelPath, policyPath);
}
