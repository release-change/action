export type ReleaseChangeEnv = {
  RELEASE_TOKEN: string;
  ISSUE_PR_TOKEN: string;
  GIT_CONFIG_COUNT: `${number}`;
  NPM_TOKEN?: string;
  [key: `GIT_CONFIG_${"KEY" | "VALUE"}_${number}`]: string;
};
