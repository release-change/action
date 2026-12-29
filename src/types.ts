export type ReleaseChangeEnv = {
  RELEASE_TOKEN: string;
  ISSUE_PR_TOKEN: string;
  GIT_CONFIG_COUNT: "2";
  GIT_CONFIG_KEY_0: `url.https://x-access-token:${string}@github.com/.insteadOf`;
  GIT_CONFIG_VALUE_0: "https://github.com/";
  GIT_CONFIG_KEY_1: "http.https://github.com/.extraheader";
  GIT_CONFIG_VALUE_1: "";
  NPM_TOKEN?: string;
};
