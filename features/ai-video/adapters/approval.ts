export type EnvMap = NodeJS.ProcessEnv | Record<string, string | undefined>;

export function isApproved(flag: string, environment: EnvMap = process.env) {
  return environment[flag] === "true";
}

export function requireApproval(flag: string, label: string, environment: EnvMap = process.env) {
  if (!isApproved(flag, environment)) {
    throw new Error(`${label} is implemented but blocked: set ${flag}=true only after explicit spend/weight approval. No provider call was made.`);
  }
}
