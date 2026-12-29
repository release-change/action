import { spawn } from "node:child_process";

import * as core from "@actions/core";
import { getPackageManager } from "@release-change/get-packages";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { run } from "../src/run.js";
import { mockedGithubToken } from "./fixtures/mocked-github-token.js";
import { mockedNpmToken } from "./fixtures/mocked-npm-token.js";
import { mockedReleaseChangeCommands } from "./fixtures/mocked-release-change-commands.js";

const mockedChildProcess = {
  stdout: { on: vi.fn() },
  stderr: { on: vi.fn() },
  on: vi.fn(),
  exitCode: 0
};
const mockedSpawn = spawn as ReturnType<typeof vi.fn>;

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));
vi.mock("@actions/core");
vi.mock("@release-change/get-packages", () => ({
  getPackageManager: vi.fn()
}));

beforeEach(() => {
  vi.stubEnv("GIT_CONFIG_COUNT", "");
  mockedSpawn.mockImplementation(() => {
    setTimeout(() => {
      const closeCallback = mockedChildProcess.on.mock.calls.find(call => call[0] === "close")?.[1];
      if (closeCallback) closeCallback(0);
    }, 0);
    return mockedChildProcess;
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
});

it("should throw an error if no valid package manager is found", async () => {
  vi.mocked(getPackageManager).mockReturnValue(null);
  await expect(run()).rejects.toThrow(
    "No valid package manager found: it must be either `npm`, `pnpm` or `yarn`."
  );
});
describe.each(mockedReleaseChangeCommands)(
  "when the package manager is `$packageManager`",
  ({ packageManager, expectedCommand, expectedArgs }) => {
    beforeEach(() => {
      vi.mocked(getPackageManager).mockReturnValue(packageManager);
    });
    it("should throw an error if the process is killed by a signal", async () => {
      vi.mocked(core.getInput).mockReturnValueOnce(mockedGithubToken).mockReturnValueOnce("");
      mockedSpawn.mockImplementation(() => {
        setTimeout(() => {
          const closeCallback = mockedChildProcess.on.mock.calls.find(
            call => call[0] === "close"
          )?.[1];
          if (closeCallback) closeCallback(null, "SIGKILL");
        }, 0);
        return mockedChildProcess;
      });
      await expect(run()).rejects.toThrow("release-change was killed by signal SIGKILL.");
    });
    it("should throw an error in case of non-zero exit code", async () => {
      const mockedErrorChildProcess = { ...mockedChildProcess, exitCode: 1 };
      vi.mocked(core.getInput).mockReturnValueOnce(mockedGithubToken).mockReturnValueOnce("");
      mockedSpawn.mockImplementation(() => {
        setTimeout(() => {
          const closeCallback = mockedErrorChildProcess.on.mock.calls.find(
            call => call[0] === "close"
          )?.[1];
          if (closeCallback) closeCallback(1);
        }, 0);
        return mockedErrorChildProcess;
      });
      await expect(run()).rejects.toThrow("release-change exited with code 1.");
    });
    it("should throw an error if `spawn` triggers an `error` event", async () => {
      const mockedErrorChildProcess = { ...mockedChildProcess, exitCode: 1 };
      vi.mocked(core.getInput).mockReturnValueOnce(mockedGithubToken).mockReturnValueOnce("");
      mockedSpawn.mockImplementation(() => {
        setTimeout(() => {
          const errorCallback = mockedErrorChildProcess.on.mock.calls.find(
            call => call[0] === "error"
          )?.[1];
          if (errorCallback) errorCallback(new Error("Invalid command used."));
        }, 0);
        return mockedErrorChildProcess;
      });
      await expect(run()).rejects.toThrow("Invalid command used.");
    });
    it("should throw an error if the GitHub token is empty", async () => {
      vi.mocked(core.getInput).mockReturnValueOnce("").mockReturnValueOnce("");
      await expect(run()).rejects.toThrow("The GitHub token must not be empty.");
    });
    it("should run the `$expectedCommand` command injecting the GitHub token", async () => {
      vi.mocked(core.getInput).mockReturnValueOnce(mockedGithubToken).mockReturnValueOnce("");
      await run();
      expect(spawn).toHaveBeenCalledWith(
        expectedCommand,
        expectedArgs,
        expect.objectContaining({
          env: expect.objectContaining({
            RELEASE_TOKEN: mockedGithubToken,
            ISSUE_PR_TOKEN: mockedGithubToken,
            GIT_CONFIG_COUNT: "2",
            GIT_CONFIG_KEY_0: `url.https://x-access-token:${mockedGithubToken}@github.com/.insteadOf`,
            GIT_CONFIG_VALUE_0: "https://github.com/",
            GIT_CONFIG_KEY_1: "http.https://github.com/.extraheader",
            GIT_CONFIG_VALUE_1: ""
          })
        })
      );
      expect(core.setSecret).toHaveBeenCalledWith(mockedGithubToken);
      expect(core.setSecret).not.toHaveBeenCalledWith(mockedNpmToken);
    });
    it("should not override existing `GIT_CONFIG_*` environment variables", async () => {
      vi.stubEnv("GIT_CONFIG_COUNT", "1");
      vi.stubEnv("GIT_CONFIG_KEY_0", "core.autocrlf");
      vi.stubEnv("GIT_CONFIG_VALUE_0", "false");
      vi.mocked(core.getInput).mockReturnValueOnce(mockedGithubToken).mockReturnValueOnce("");
      await run();
      expect(spawn).toHaveBeenCalledWith(
        expectedCommand,
        expectedArgs,
        expect.objectContaining({
          env: expect.objectContaining({
            RELEASE_TOKEN: mockedGithubToken,
            ISSUE_PR_TOKEN: mockedGithubToken,
            GIT_CONFIG_COUNT: "3",
            GIT_CONFIG_KEY_0: "core.autocrlf",
            GIT_CONFIG_VALUE_0: "false",
            GIT_CONFIG_KEY_1: `url.https://x-access-token:${mockedGithubToken}@github.com/.insteadOf`,
            GIT_CONFIG_VALUE_1: "https://github.com/",
            GIT_CONFIG_KEY_2: "http.https://github.com/.extraheader",
            GIT_CONFIG_VALUE_2: ""
          })
        })
      );
    });
    it("should run the `$expectedCommand` command without injecting the NPM token when it is not provided", async () => {
      vi.mocked(core.getInput).mockReturnValueOnce(mockedGithubToken).mockReturnValueOnce("");
      await run();
      expect(spawn).toHaveBeenCalledWith(
        expectedCommand,
        expectedArgs,
        expect.objectContaining({
          env: expect.not.objectContaining({
            NPM_TOKEN: mockedNpmToken
          })
        })
      );
      expect(core.setSecret).toHaveBeenCalledWith(mockedGithubToken);
      expect(core.setSecret).not.toHaveBeenCalledWith(mockedNpmToken);
    });
    it("should run the `$expectedCommand` command injecting the NPM token when it is provided", async () => {
      vi.mocked(core.getInput)
        .mockReturnValueOnce(mockedGithubToken)
        .mockReturnValueOnce(mockedNpmToken);
      await run();
      expect(spawn).toHaveBeenCalledWith(
        expectedCommand,
        expectedArgs,
        expect.objectContaining({
          env: expect.objectContaining({
            NPM_TOKEN: mockedNpmToken
          })
        })
      );
      expect(core.setSecret).toHaveBeenCalledWith(mockedGithubToken);
      expect(core.setSecret).toHaveBeenCalledWith(mockedNpmToken);
    });
  }
);
