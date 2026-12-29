import type { ReleaseChangeEnv } from "./types.js";

import { spawn } from "node:child_process";

import * as core from "@actions/core";
import { getPackageManager } from "@release-change/get-packages";

/**
 * Runs release-change.
 *
 * `http.https://github.com/.extraheader` is set to an empty value to discard the header persisted by `actions/checkout` when credentials are persisted.
 */
export const run = async (): Promise<void> => {
  const packageManager = getPackageManager(process.cwd(), process.env);
  const githubToken = core.getInput("github-token");
  const npmToken = core.getInput("npm-token");
  const command =
    packageManager === "pnpm"
      ? "pnpx"
      : packageManager === "yarn"
        ? packageManager
        : packageManager === "npm"
          ? "npx"
          : null;
  const args = ["@release-change/cli"];
  if (packageManager === "yarn") args.unshift("dlx");
  await new Promise<void>((resolve, reject) => {
    if (command) {
      if (githubToken) {
        core.setSecret(githubToken);
        const inheritedEnv = process.env;
        const parsedCount = Number.parseInt(inheritedEnv.GIT_CONFIG_COUNT ?? "", 10);
        const offset = Number.isNaN(parsedCount) || parsedCount < 0 ? 0 : parsedCount;
        const gitConfig: [string, string][] = [
          [
            `url.https://x-access-token:${githubToken}@github.com/.insteadOf`,
            "https://github.com/"
          ],
          ["http.https://github.com/.extraheader", ""]
        ];
        const additionalEnv: ReleaseChangeEnv = {
          RELEASE_TOKEN: githubToken,
          ISSUE_PR_TOKEN: githubToken,
          GIT_CONFIG_COUNT: `${offset + gitConfig.length}`
        };
        for (const [index, [key, value]] of gitConfig.entries()) {
          additionalEnv[`GIT_CONFIG_KEY_${offset + index}`] = key;
          additionalEnv[`GIT_CONFIG_VALUE_${offset + index}`] = value;
        }
        if (npmToken) {
          core.setSecret(npmToken);
          additionalEnv.NPM_TOKEN = npmToken;
        }
        const childProcess = spawn(command, args, {
          cwd: process.cwd(),
          env: {
            ...inheritedEnv,
            ...additionalEnv
          },
          stdio: ["ignore", "inherit", "inherit"]
        });
        childProcess.on("error", reject);
        childProcess.on("close", (code, signal) => {
          if (code === 0) resolve();
          else {
            const reason = signal ? `was killed by signal ${signal}` : `exited with code ${code}`;
            reject(new Error(`release-change ${reason}.`));
          }
        });
      } else reject(new Error("The GitHub token must not be empty."));
    } else {
      reject(
        new Error("No valid package manager found: it must be either `npm`, `pnpm` or `yarn`.")
      );
    }
  });
};
